import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";

import {
  AppText,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Notice,
  Row,
  Screen,
  TextField,
} from "@/components/ui";
import { useAuth } from "@/features/auth/AuthProvider";
import { isKycReviewerRole } from "@/features/auth/roles";
import { getKycDocumentUrl, loadTeamQueue, reviewKyc } from "@/features/team/api";
import { formatDate, humanError, titleCase } from "@/lib/format";
import { colors, spacing } from "@/lib/theme";

export default function TeamKycDetailScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const router = useRouter();
  const queryClient = useQueryClient();
  const { profile } = useAuth();
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const queue = useQuery({
    queryKey: ["team-queue"],
    queryFn: loadTeamQueue,
    enabled: isKycReviewerRole(profile?.role),
  });
  const application = queue.data?.kycApplications.find((item) => item.id === id) ?? null;

  const decision = useMutation({
    mutationFn: reviewKyc,
    onSuccess: async () => {
      setMessage("KYC decision recorded.");
      await queryClient.invalidateQueries({ queryKey: ["team-queue"] });
      await queue.refetch();
    },
    onError: (cause) => setError(humanError(cause instanceof Error ? cause.message : null)),
  });

  async function openDocument(documentId: string) {
    try {
      const url = await getKycDocumentUrl(documentId);
      await Linking.openURL(url);
    } catch (cause) {
      setError(humanError(cause instanceof Error ? cause.message : null));
    }
  }

  if (!isKycReviewerRole(profile?.role)) {
    return (
      <Screen>
        <EmptyState
          title="KYC review is restricted"
          message="Only a super administrator can review identity documents."
          icon="lock-closed-outline"
        />
      </Screen>
    );
  }
  if (queue.isLoading)
    return (
      <Screen>
        <LoadingState label="Loading application…" />
      </Screen>
    );
  if (queue.isError)
    return (
      <Screen>
        <ErrorState
          message={humanError(queue.error instanceof Error ? queue.error.message : null)}
          onRetry={() => void queue.refetch()}
        />
      </Screen>
    );
  if (!application)
    return (
      <Screen>
        <EmptyState
          title="Application not found"
          message="The application may have been removed."
          action={<Button label="Back to team" onPress={() => router.back()} fullWidth={false} />}
        />
      </Screen>
    );

  const canDecide = application.status === "submitted" || application.status === "under_review";

  return (
    <Screen>
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => router.back()}
          style={styles.iconButton}
        >
          <Ionicons name="arrow-back" size={21} color={colors.ink900} />
        </Pressable>
        <View style={{ flex: 1 }} />
        <Badge
          label={application.status.replace(/_/g, " ")}
          tone={
            application.status === "approved"
              ? "success"
              : application.status === "rejected"
                ? "danger"
                : "warning"
          }
        />
      </View>
      <AppText variant="mono" color={colors.teal700}>
        KYC REVIEW
      </AppText>
      <AppText variant="h1" style={{ marginTop: 2 }}>
        {application.full_legal_name}
      </AppText>
      <AppText variant="small" color={colors.ink500}>
        {application.email} · {application.phone}
      </AppText>

      {message ? <Notice tone="success">{message}</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}

      <Card style={{ marginTop: spacing.md }}>
        <Row label="Capability" value={titleCase(application.membership_type)} />
        {application.company_name ? <Row label="Agency" value={application.company_name} /> : null}
        <Row label="Country" value={application.country_of_residence} />
        <Row label="Location" value={application.current_location ?? "—"} />
        <Row label="Residency" value={titleCase(application.residency_status)} />
        <Row label="Date of birth" value={formatDate(application.date_of_birth)} />
        <Row label="ID type" value={titleCase(application.id_type)} />
        <Row label="Issuing country" value={application.id_issuing_country} />
        <Row label="ID last 4" value={application.id_number_last4 ?? "—"} />
        <Row label="Submitted" value={formatDate(application.submitted_at)} />
      </Card>

      {application.decision_reason ? (
        <Notice tone="warning" title="Decision reason">
          {application.decision_reason}
        </Notice>
      ) : null}

      <Card style={{ marginTop: spacing.md, gap: spacing.sm }}>
        <AppText variant="h2">Documents</AppText>
        {application.documents.length === 0 ? (
          <AppText variant="small" color={colors.ink500}>
            No document was attached.
          </AppText>
        ) : (
          application.documents.map((document) => (
            <View key={document.id} style={styles.documentRow}>
              <View style={{ flex: 1 }}>
                <AppText variant="h3">{titleCase(document.kind)}</AppText>
                <AppText variant="tiny" color={colors.ink400}>
                  {document.original_filename ?? "Document"} ·{" "}
                  {Math.round((document.byte_size ?? 0) / 1024)} KB
                </AppText>
              </View>
              <Button
                label="Open"
                size="sm"
                variant="outline"
                fullWidth={false}
                onPress={() => void openDocument(document.id)}
              />
            </View>
          ))
        )}
      </Card>

      {canDecide ? (
        <Card style={{ marginTop: spacing.md, gap: spacing.md }}>
          <AppText variant="h2">Decision</AppText>
          <TextField
            label="Reason or internal note"
            value={reason}
            onChangeText={setReason}
            multiline
            numberOfLines={4}
            hint="Required to reject or request changes. An approval note is internal."
          />
          <View style={styles.actions}>
            <Button
              label="Approve"
              onPress={() =>
                decision.mutate({ applicationId: application.id, decision: "approve", reason })
              }
              loading={decision.isPending}
              fullWidth={false}
            />
            <Button
              label="Request changes"
              variant="outline"
              onPress={() =>
                decision.mutate({
                  applicationId: application.id,
                  decision: "request_changes",
                  reason,
                })
              }
              loading={decision.isPending}
              fullWidth={false}
            />
            <Button
              label="Reject"
              variant="danger"
              onPress={() =>
                decision.mutate({ applicationId: application.id, decision: "reject", reason })
              }
              loading={decision.isPending}
              fullWidth={false}
            />
          </View>
        </Card>
      ) : null}

      <Notice tone="info">
        Opening a document is recorded as a review event. The signed link expires after five
        minutes. Approval is written through the database function that creates the capability.
      </Notice>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingTop: spacing.sm,
    marginBottom: spacing.md,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.ink100,
    alignItems: "center",
    justifyContent: "center",
  },
  documentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.ink100,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
});
