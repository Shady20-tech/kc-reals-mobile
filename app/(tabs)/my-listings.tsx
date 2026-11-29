import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";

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
  SectionHeader,
} from "@/components/ui";
import { useAuth } from "@/features/auth/AuthProvider";
import {
  canCreateListings,
  isCompanyStaffRole,
  isRealEstateAdminRole,
  isTeamRole,
  isVerifiedPublisher,
  membershipFor,
} from "@/features/auth/roles";
import { loadKycState } from "@/features/agent/api";
import {
  archiveListing,
  loadMyListings,
  publishVerifiedListing,
  restoreListingToDraft,
  submitListingForReview,
} from "@/features/listings/api";
import { ListingStatusBadge } from "@/features/listings/components";
import { ENV } from "@/lib/env";
import { formatDate, formatMoney, humanError } from "@/lib/format";
import { colors, spacing } from "@/lib/theme";

export default function MyListingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { session, profile, memberships, agentProfile, refresh, refreshing } = useAuth();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const companyStaff = isCompanyStaffRole(profile?.role);
  const canList =
    isRealEstateAdminRole(profile?.role) ||
    canCreateListings(profile?.role, memberships, agentProfile);
  const landlord = membershipFor(memberships, "landlord");
  const agent = membershipFor(memberships, "agent");
  const verified = isVerifiedPublisher(memberships);

  const listings = useQuery({
    queryKey: ["my-listings", session?.user.id],
    queryFn: () => loadMyListings(session?.user.id ?? ""),
    enabled: Boolean(session?.user.id),
  });
  const kyc = useQuery({
    queryKey: ["kyc-state", session?.user.id],
    queryFn: () => loadKycState(session?.user.id ?? ""),
    enabled: Boolean(session?.user.id) && !companyStaff,
  });

  const submit = useMutation({
    mutationFn: async (listingId: string) => {
      if (!session?.user.id || !profile) throw new Error("Sign in again to continue.");
      if (verified && ENV.verifiedDirectPublish) {
        await publishVerifiedListing(listingId);
        return "published";
      }
      await submitListingForReview({
        listingId,
        userId: session.user.id,
        fullName: profile.full_name ?? session.user.email ?? "Applicant",
        email: profile.email ?? session.user.email ?? null,
        phone: profile.phone,
      });
      return "submitted";
    },
    onSuccess: async (result) => {
      setMessage(
        result === "published"
          ? "Listing published. It is now visible in the marketplace."
          : "Listing submitted for review.",
      );
      await queryClient.invalidateQueries({ queryKey: ["my-listings"] });
    },
    onError: (cause) => setError(humanError(cause instanceof Error ? cause.message : null)),
  });
  const status = useMutation({
    mutationFn: async (input: { listingId: string; action: "archive" | "restore" }) => {
      if (input.action === "archive") await archiveListing(input.listingId);
      else await restoreListingToDraft(input.listingId);
    },
    onSuccess: async () => {
      setMessage("Listing updated.");
      await queryClient.invalidateQueries({ queryKey: ["my-listings"] });
    },
    onError: (cause) => setError(humanError(cause instanceof Error ? cause.message : null)),
  });

  function confirmArchive(listingId: string) {
    Alert.alert(
      "Withdraw this listing?",
      "It will leave the marketplace. You can restore it to a draft later.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Withdraw",
          style: "destructive",
          onPress: () => status.mutate({ listingId, action: "archive" }),
        },
      ],
    );
  }

  const kycApplication = kyc.data?.applications[0] ?? null;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <View style={styles.headingRow}>
        <View style={{ flex: 1 }}>
          <AppText variant="mono" color={colors.teal700}>
            PROPERTY WORKSPACE
          </AppText>
          <AppText variant="h1" style={{ marginTop: 2 }}>
            My listings
          </AppText>
        </View>
        {canList ? (
          <Button
            label="New"
            icon="add"
            fullWidth={false}
            onPress={() => router.push("/listing/new")}
          />
        ) : null}
      </View>

      {message ? <Notice tone="success">{message}</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}

      {!canList ? (
        <Card style={{ marginTop: spacing.md, gap: spacing.md }}>
          <View style={styles.gateIcon}>
            <Ionicons name="shield-checkmark-outline" size={26} color={colors.teal700} />
          </View>
          {companyStaff ? (
            <>
              <AppText variant="h2">Company staff account</AppText>
              <AppText variant="body" color={colors.ink500}>
                KYC is for landlords and agents outside KC Technology. Your staff account does not
                need identity verification. Use the team console to manage company listings.
              </AppText>
              {isTeamRole(profile?.role) ? (
                <Button label="Open team console" onPress={() => router.push("/(tabs)/team")} />
              ) : null}
              {profile?.role === "real_estate_agent" ? (
                <Button
                  label="Open agent profile"
                  variant="outline"
                  onPress={() => router.push("/agent/profile")}
                />
              ) : null}
            </>
          ) : (
            <>
              <AppText variant="h2">Posting property needs a verified capability</AppText>
              <AppText variant="body" color={colors.ink500}>
                Buyers and tenants can browse and save property. Landlords and agents complete
                identity verification (KYC) before posting.
              </AppText>
              <View style={{ gap: spacing.sm }}>
                <RowStatus label="Landlord application" status={landlord?.status ?? null} />
                <RowStatus label="Agent application" status={agent?.status ?? null} />
              </View>
              {kycApplication?.status === "changes_requested" ||
              kycApplication?.status === "rejected" ? (
                <Notice tone="warning" title="Action needed">
                  {kycApplication.decision_reason ?? "Review the decision on your KYC application."}
                </Notice>
              ) : null}
              <Button
                label={landlord || agent ? "Open KYC application" : "Apply as a landlord or agent"}
                onPress={() => router.push("/agent/onboarding")}
              />
            </>
          )}
        </Card>
      ) : null}

      {canList &&
      !agentProfile &&
      (agent?.status === "approved" || profile?.role === "real_estate_agent") ? (
        <Notice tone="warning" title="Agent profile required">
          Your agent capability is approved, but the public agent record is missing. Open your agent
          profile to create it before posting.
        </Notice>
      ) : null}

      {canList && verified ? (
        <Notice tone="success" title="Verified publisher">
          {ENV.verifiedDirectPublish
            ? "You can publish new listings directly. The website marks them with the verified badge."
            : "Your verified badge is active. Listings still go through review until direct publishing is enabled."}
        </Notice>
      ) : null}

      <SectionHeader title="Your portfolio" subtitle="Drafts, submissions and live property." />

      {listings.isLoading ? (
        <LoadingState label="Loading your listings…" />
      ) : listings.isError ? (
        <ErrorState
          message={humanError(listings.error instanceof Error ? listings.error.message : null)}
          onRetry={() => void listings.refetch()}
        />
      ) : (listings.data ?? []).length === 0 ? (
        <EmptyState
          title={canList ? "No listing yet" : "No portfolio yet"}
          message={
            canList
              ? "Create your first property. It starts as a draft and can be submitted for review."
              : "Once your capability is approved, your property will appear here."
          }
          icon="business-outline"
          action={
            canList ? (
              <Button
                label="Create a listing"
                onPress={() => router.push("/listing/new")}
                fullWidth={false}
              />
            ) : undefined
          }
        />
      ) : (
        <View style={{ gap: spacing.md }}>
          {(listings.data ?? []).map((listing) => (
            <Card key={listing.id} style={{ gap: spacing.sm }}>
              <View style={styles.listingTop}>
                <View style={{ flex: 1 }}>
                  <AppText variant="h3" numberOfLines={2}>
                    {listing.title}
                  </AppText>
                  <AppText variant="small" color={colors.ink500}>
                    {formatMoney(listing.priceMinor, listing.currency, {
                      onRequest: listing.priceOnRequest,
                      period: listing.pricePeriod,
                    })}
                  </AppText>
                </View>
                <ListingStatusBadge status={listing.status} />
              </View>
              <AppText variant="tiny" color={colors.ink400}>
                {listing.reference} · Updated {formatDate(listing.createdAt)}
              </AppText>
              {listing.submissionStatus ? (
                <Badge
                  label={`Submission: ${listing.submissionStatus.replace(/_/g, " ")}`}
                  tone={
                    listing.submissionStatus === "approved"
                      ? "success"
                      : listing.submissionStatus === "rejected"
                        ? "danger"
                        : "warning"
                  }
                />
              ) : null}
              <View style={styles.actionRow}>
                <Button
                  label="Open"
                  variant="outline"
                  size="sm"
                  fullWidth={false}
                  onPress={() => router.push(`/listing/${listing.id}`)}
                />
                <Button
                  label="Edit"
                  variant="outline"
                  size="sm"
                  fullWidth={false}
                  onPress={() => router.push(`/listing/${listing.id}/edit`)}
                />
                {listing.status === "draft" || listing.status === "rejected" ? (
                  <Button
                    label="Submit"
                    size="sm"
                    fullWidth={false}
                    loading={submit.isPending}
                    onPress={() => submit.mutate(listing.id)}
                  />
                ) : null}
                {listing.status === "published" || listing.status === "under_offer" ? (
                  <Button
                    label="Withdraw"
                    variant="danger"
                    size="sm"
                    fullWidth={false}
                    onPress={() => confirmArchive(listing.id)}
                  />
                ) : null}
                {listing.status === "archived" ? (
                  <Button
                    label="Restore"
                    variant="outline"
                    size="sm"
                    fullWidth={false}
                    onPress={() => status.mutate({ listingId: listing.id, action: "restore" })}
                  />
                ) : null}
              </View>
            </Card>
          ))}
        </View>
      )}

      {!companyStaff ? (
        <Pressable onPress={() => router.push("/agent/onboarding")} style={styles.kycLink}>
          <Ionicons name="shield-checkmark-outline" size={18} color={colors.teal700} />
          <AppText variant="small" color={colors.teal700} style={{ fontWeight: "700", flex: 1 }}>
            Identity verification and membership
          </AppText>
          <Ionicons name="chevron-forward" size={18} color={colors.teal700} />
        </Pressable>
      ) : null}
    </Screen>
  );
}

function RowStatus({ label, status }: { label: string; status: string | null }) {
  return (
    <View style={styles.rowStatus}>
      <AppText variant="small" color={colors.ink600}>
        {label}
      </AppText>
      <Badge
        label={status ? status.replace(/_/g, " ") : "not started"}
        tone={
          status === "approved"
            ? "success"
            : status === "rejected"
              ? "danger"
              : status
                ? "warning"
                : "neutral"
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  headingRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    paddingTop: spacing.md,
    marginBottom: spacing.md,
  },
  gateIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.teal100,
    alignItems: "center",
    justifyContent: "center",
  },
  rowStatus: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  listingTop: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.xs },
  kycLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.xl,
    paddingVertical: spacing.md,
  },
});
