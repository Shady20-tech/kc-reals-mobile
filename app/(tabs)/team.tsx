import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";

import {
  AppText,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Notice,
  Screen,
  TextField,
} from "@/components/ui";
import { useAuth } from "@/features/auth/AuthProvider";
import { isKycReviewerRole, isRealEstateAdminRole, isTeamRole } from "@/features/auth/roles";
import { loadTeamQueue, reviewSubmission, setPublisherVerification } from "@/features/team/api";
import { humanError, titleCase } from "@/lib/format";
import { colors, radius, spacing } from "@/lib/theme";
import type { TeamSubmission } from "@/lib/types";

type Tab = "submissions" | "kyc" | "publishers" | "inquiries";

export default function TeamScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { profile, refresh, refreshing } = useAuth();
  const [tab, setTab] = useState<Tab>("submissions");
  const [review, setReview] = useState<TeamSubmission | null>(null);
  const [notes, setNotes] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const queue = useQuery({
    queryKey: ["team-queue"],
    queryFn: loadTeamQueue,
    enabled: isTeamRole(profile?.role),
  });
  const reviewMutation = useMutation({
    mutationFn: reviewSubmission,
    onSuccess: async () => {
      setReview(null);
      setNotes("");
      setMessage("Submission reviewed.");
      await queryClient.invalidateQueries({ queryKey: ["team-queue"] });
    },
    onError: (cause) => setError(humanError(cause instanceof Error ? cause.message : null)),
  });
  const verificationMutation = useMutation({
    mutationFn: setPublisherVerification,
    onSuccess: async () => {
      setMessage("Publisher verification updated.");
      await queryClient.invalidateQueries({ queryKey: ["team-queue"] });
    },
    onError: (cause) => setError(humanError(cause instanceof Error ? cause.message : null)),
  });

  if (!isTeamRole(profile?.role)) {
    return (
      <Screen>
        <EmptyState
          title="Team access only"
          message="This console is available to KC Technology real estate staff and administrators."
          icon="shield-outline"
        />
      </Screen>
    );
  }

  const data = queue.data;
  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "submissions", label: "Submissions", count: data?.counts.pendingSubmissions ?? 0 },
    ...(isKycReviewerRole(profile?.role)
      ? [{ key: "kyc" as const, label: "KYC", count: data?.counts.pendingKyc ?? 0 }]
      : []),
    { key: "publishers", label: "Publishers", count: data?.counts.unverifiedApproved ?? 0 },
    { key: "inquiries", label: "Enquiries", count: data?.counts.newInquiries ?? 0 },
  ];

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={async () => {
        await refresh();
        await queue.refetch();
      }}
    >
      <AppText variant="mono" color={colors.teal700}>
        TEAM CONSOLE
      </AppText>
      <AppText variant="h1" style={{ marginTop: 2 }}>
        Real estate operations
      </AppText>
      <AppText variant="small" color={colors.ink500} style={{ marginTop: 4 }}>
        Signed in as {profile?.full_name ?? profile?.email ?? "team member"} ·{" "}
        {profile?.role?.replace(/_/g, " ")}
      </AppText>

      {message ? <Notice tone="success">{message}</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabs}
      >
        {tabs.map((item) => (
          <Pressable
            key={item.key}
            onPress={() => setTab(item.key)}
            style={[styles.tab, tab === item.key && styles.tabActive]}
          >
            <AppText
              variant="small"
              color={tab === item.key ? colors.white : colors.ink600}
              style={{ fontWeight: "700" }}
            >
              {item.label}
            </AppText>
            {item.count > 0 ? (
              <Badge label={String(item.count)} tone={tab === item.key ? "info" : "warning"} />
            ) : null}
          </Pressable>
        ))}
      </ScrollView>

      {queue.isLoading ? (
        <LoadingState label="Loading the team queue…" />
      ) : queue.isError ? (
        <ErrorState
          message={humanError(queue.error instanceof Error ? queue.error.message : null)}
          onRetry={() => void queue.refetch()}
        />
      ) : tab === "submissions" ? (
        (data?.submissions ?? []).length === 0 ? (
          <EmptyState
            title="No submissions waiting"
            message="New and re-submitted listings appear here for a decision."
            icon="checkmark-done-outline"
          />
        ) : (
          <View style={{ gap: spacing.md }}>
            {(data?.submissions ?? []).map((submission) => (
              <Card key={submission.id} style={{ gap: spacing.sm }}>
                <View style={styles.rowBetween}>
                  <Badge
                    label={submission.status.replace(/_/g, " ")}
                    tone={submission.status === "pending_review" ? "warning" : "success"}
                  />
                  <AppText variant="tiny" color={colors.ink400}>
                    {submission.listing.reference}
                  </AppText>
                </View>
                <AppText variant="h3">{submission.listing.title}</AppText>
                <AppText variant="small" color={colors.ink500}>
                  {submission.listing.regionName} · {submission.listing.currency}{" "}
                  {submission.listing.priceMinor ?? "—"}
                </AppText>
                <AppText variant="small" color={colors.ink600}>
                  Submitted by {submission.submitterName}
                </AppText>
                {submission.notes ? (
                  <AppText variant="small" color={colors.ink500}>
                    “{submission.notes}”
                  </AppText>
                ) : null}
                <View style={styles.actions}>
                  {isRealEstateAdminRole(profile?.role) ? (
                    <Button
                      label="Review"
                      size="sm"
                      fullWidth={false}
                      onPress={() => {
                        setReview(submission);
                        setNotes("");
                      }}
                    />
                  ) : null}
                  <Button
                    label="Open listing"
                    size="sm"
                    variant="outline"
                    fullWidth={false}
                    onPress={() => router.push(`/team/listing/${submission.listing.id}`)}
                  />
                </View>
              </Card>
            ))}
          </View>
        )
      ) : tab === "kyc" ? (
        !isKycReviewerRole(profile?.role) ? (
          <EmptyState
            title="KYC review is restricted"
            message="Only a super administrator can review identity applications."
            icon="lock-closed-outline"
          />
        ) : (data?.kycApplications ?? []).length === 0 ? (
          <EmptyState
            title="No KYC applications"
            message="Applicant identity checks appear here."
            icon="id-card-outline"
          />
        ) : (
          <View style={{ gap: spacing.md }}>
            {(data?.kycApplications ?? []).map((application) => (
              <Card
                key={application.id}
                style={{ gap: spacing.sm }}
                onPress={() => router.push(`/team/kyc/${application.id}`)}
              >
                <View style={styles.rowBetween}>
                  <Badge
                    label={application.status.replace(/_/g, " ")}
                    tone={
                      application.status === "submitted"
                        ? "warning"
                        : application.status === "approved"
                          ? "success"
                          : application.status === "rejected"
                            ? "danger"
                            : "neutral"
                    }
                  />
                  <AppText variant="tiny" color={colors.ink400}>
                    {titleCase(application.membership_type)}
                  </AppText>
                </View>
                <AppText variant="h3">{application.full_legal_name}</AppText>
                <AppText variant="small" color={colors.ink500}>
                  {application.email} · {application.phone}
                </AppText>
                {application.company_name ? (
                  <AppText variant="small" color={colors.ink600}>
                    Agency: {application.company_name}
                  </AppText>
                ) : null}
                <AppText variant="tiny" color={colors.ink400}>
                  {application.documents.length} document(s) on file
                </AppText>
              </Card>
            ))}
          </View>
        )
      ) : tab === "publishers" ? (
        <View style={{ gap: spacing.md }}>
          {(data?.memberships ?? []).length === 0 ? (
            <EmptyState
              title="No memberships"
              message="Approved landlords and agents appear here for publisher verification."
              icon="people-outline"
            />
          ) : (
            (data?.memberships ?? []).map((membership) => (
              <Card key={membership.id} style={{ gap: spacing.sm }}>
                <View style={styles.rowBetween}>
                  <AppText variant="h3">
                    {membership.profileName ?? membership.profileEmail ?? "Member"}
                  </AppText>
                  <Badge
                    label={membership.status.replace(/_/g, " ")}
                    tone={
                      membership.status === "approved"
                        ? "success"
                        : membership.status === "suspended"
                          ? "danger"
                          : "warning"
                    }
                  />
                </View>
                <AppText variant="small" color={colors.ink500}>
                  {membership.profileEmail ?? "No email"} · {titleCase(membership.membership_type)}
                </AppText>
                <View style={styles.rowBetween}>
                  <Badge
                    label={membership.verified_at ? "Verified publisher" : "Not verified"}
                    tone={membership.verified_at ? "success" : "neutral"}
                    icon={membership.verified_at ? "shield-checkmark-outline" : "shield-outline"}
                  />
                  {membership.status === "approved" && isKycReviewerRole(profile?.role) ? (
                    <Button
                      label={membership.verified_at ? "Remove badge" : "Verify publisher"}
                      size="sm"
                      variant={membership.verified_at ? "danger" : "accent"}
                      fullWidth={false}
                      loading={verificationMutation.isPending}
                      onPress={() => {
                        Alert.alert(
                          membership.verified_at
                            ? "Remove verification?"
                            : "Verify this publisher?",
                          membership.verified_at
                            ? "The public badge will be removed from their listings."
                            : "The badge means KC Technology reviewed the publisher's identity. It is not a government guarantee of land title.",
                          [
                            { text: "Cancel", style: "cancel" },
                            {
                              text: membership.verified_at ? "Remove" : "Verify",
                              style: membership.verified_at ? "destructive" : "default",
                              onPress: () =>
                                verificationMutation.mutate({
                                  membershipId: membership.id,
                                  verified: !membership.verified_at,
                                }),
                            },
                          ],
                        );
                      }}
                    />
                  ) : null}
                </View>
              </Card>
            ))
          )}
        </View>
      ) : (data?.inquiries ?? []).length === 0 ? (
        <EmptyState
          title="No enquiries"
          message="Customer enquiries about listings appear here."
          icon="chatbubbles-outline"
        />
      ) : (
        <View style={{ gap: spacing.md }}>
          {(data?.inquiries ?? []).map((inquiry) => (
            <Card key={inquiry.id} style={{ gap: spacing.sm }}>
              <View style={styles.rowBetween}>
                <Badge label={inquiry.status ?? "new"} tone="warning" />
                <AppText variant="tiny" color={colors.ink400}>
                  {inquiry.reference}
                </AppText>
              </View>
              <AppText variant="h3">{inquiry.full_name}</AppText>
              <AppText variant="small" color={colors.ink500}>
                {inquiry.email} {inquiry.phone ? `· ${inquiry.phone}` : ""}
              </AppText>
              {inquiry.listingTitle ? (
                <AppText variant="small" color={colors.ink600}>
                  About {inquiry.listingTitle}
                </AppText>
              ) : null}
              <AppText variant="body" color={colors.ink700}>
                {inquiry.message}
              </AppText>
              {inquiry.acquisition_purpose ? (
                <Badge label={`Purpose: ${inquiry.acquisition_purpose}`} tone="info" />
              ) : null}
            </Card>
          ))}
        </View>
      )}

      <Modal
        visible={Boolean(review)}
        transparent
        animationType="slide"
        onRequestClose={() => setReview(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.rowBetween}>
              <AppText variant="h2">Review submission</AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close review"
                onPress={() => setReview(null)}
              >
                <Ionicons name="close" size={24} color={colors.ink700} />
              </Pressable>
            </View>
            {review ? (
              <>
                <AppText variant="h3" style={{ marginTop: spacing.md }}>
                  {review.listing.title}
                </AppText>
                <AppText variant="small" color={colors.ink500}>
                  {review.submitterName} · {review.listing.reference}
                </AppText>
                <TextField
                  label="Review notes"
                  value={notes}
                  onChangeText={setNotes}
                  multiline
                  numberOfLines={4}
                  hint="Required when rejecting or requesting changes. Recorded on the decision."
                  style={{ marginTop: spacing.md }}
                />
                <View style={styles.actions}>
                  <Button
                    label="Approve & publish"
                    size="sm"
                    fullWidth={false}
                    loading={reviewMutation.isPending}
                    onPress={() =>
                      reviewMutation.mutate({
                        submissionId: review.id,
                        decision: "approved",
                        notes,
                        publish: true,
                      })
                    }
                  />
                  <Button
                    label="Request changes"
                    size="sm"
                    variant="outline"
                    fullWidth={false}
                    loading={reviewMutation.isPending}
                    onPress={() =>
                      reviewMutation.mutate({
                        submissionId: review.id,
                        decision: "changes_requested",
                        notes,
                        publish: false,
                      })
                    }
                  />
                  <Button
                    label="Reject"
                    size="sm"
                    variant="danger"
                    fullWidth={false}
                    loading={reviewMutation.isPending}
                    onPress={() =>
                      reviewMutation.mutate({
                        submissionId: review.id,
                        decision: "rejected",
                        notes,
                        publish: false,
                      })
                    }
                  />
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabs: { gap: spacing.sm, paddingVertical: spacing.md },
  tab: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
    minHeight: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.ink100,
  },
  tabActive: { backgroundColor: colors.ink950, borderColor: colors.ink950 },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.sm },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(6,9,11,0.45)", justifyContent: "flex-end" },
  modalSheet: {
    backgroundColor: colors.paper,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.lg,
    maxHeight: "88%",
  },
});
