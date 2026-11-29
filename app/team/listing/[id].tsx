import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, View } from "react-native";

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
import { isRealEstateAdminRole, isTeamRole } from "@/features/auth/roles";
import { loadTeamQueue, reviewSubmission } from "@/features/team/api";
import { formatMoney, humanError, titleCase } from "@/lib/format";
import { colors, radius, spacing } from "@/lib/theme";

export default function TeamListingScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const router = useRouter();
  const queryClient = useQueryClient();
  const { profile } = useAuth();
  const [notes, setNotes] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const queue = useQuery({
    queryKey: ["team-queue"],
    queryFn: loadTeamQueue,
    enabled: isTeamRole(profile?.role),
  });
  const submission = queue.data?.submissions.find((item) => item.listing.id === id) ?? null;
  const listing = submission?.listing ?? null;

  const review = useMutation({
    mutationFn: reviewSubmission,
    onSuccess: async () => {
      setMessage("Review recorded.");
      await queryClient.invalidateQueries({ queryKey: ["team-queue"] });
      await queue.refetch();
    },
    onError: (cause) => setError(humanError(cause instanceof Error ? cause.message : null)),
  });

  if (!isTeamRole(profile?.role)) {
    return (
      <Screen>
        <EmptyState
          title="Team access only"
          message="This listing is available to KC Technology real estate staff."
          icon="shield-outline"
        />
      </Screen>
    );
  }
  if (queue.isLoading)
    return (
      <Screen>
        <LoadingState label="Loading submission…" />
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
  if (!submission || !listing)
    return (
      <Screen>
        <EmptyState
          title="Submission not found"
          message="The listing may have been decided already."
          action={<Button label="Back to team" onPress={() => router.back()} fullWidth={false} />}
        />
      </Screen>
    );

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
          label={submission.status.replace(/_/g, " ")}
          tone={submission.status === "pending_review" ? "warning" : "success"}
        />
      </View>

      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        style={{ marginBottom: spacing.md }}
      >
        {listing.images.length > 0 ? (
          listing.images.map((url) => (
            <Image key={url} source={{ uri: url }} style={styles.hero} resizeMode="cover" />
          ))
        ) : (
          <View style={[styles.hero, styles.heroEmpty]}>
            <Ionicons name="image-outline" size={30} color={colors.ink400} />
          </View>
        )}
      </ScrollView>

      <AppText variant="mono" color={colors.teal700}>
        {submission.listing.reference}
      </AppText>
      <AppText variant="h1" style={{ marginTop: 2 }}>
        {listing.title}
      </AppText>
      <AppText variant="h2" color={colors.teal700} style={{ marginTop: 4 }}>
        {formatMoney(listing.priceMinor, listing.currency)}
      </AppText>
      <AppText variant="small" color={colors.ink500}>
        {listing.regionName}
      </AppText>

      {message ? <Notice tone="success">{message}</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}

      <Card style={{ marginTop: spacing.md }}>
        <AppText variant="h2">Description</AppText>
        <AppText variant="body" color={colors.ink600} style={{ marginTop: spacing.sm }}>
          {listing.description || "No description supplied."}
        </AppText>
      </Card>

      <Card style={{ marginTop: spacing.md }}>
        <Row label="Listing status" value={titleCase(listing.status)} />
        <Row label="Submitted by" value={submission.submitterName} />
        <Row label="Submitter email" value={submission.submitterEmail ?? "—"} />
        <Row label="Submitter phone" value={submission.submitterPhone ?? "—"} />
        <Row label="Submission notes" value={submission.notes ?? "—"} />
      </Card>

      {submission.status === "pending_review" && isRealEstateAdminRole(profile?.role) ? (
        <Card style={{ marginTop: spacing.md, gap: spacing.md }}>
          <AppText variant="h2">Decision</AppText>
          <TextField
            label="Review notes"
            value={notes}
            onChangeText={setNotes}
            multiline
            numberOfLines={4}
            hint="Required for a rejection or a request for changes."
          />
          <View style={styles.actions}>
            <Button
              label="Approve & publish"
              onPress={() =>
                review.mutate({
                  submissionId: submission.id,
                  decision: "approved",
                  notes,
                  publish: true,
                })
              }
              loading={review.isPending}
              fullWidth={false}
            />
            <Button
              label="Request changes"
              variant="outline"
              onPress={() =>
                review.mutate({
                  submissionId: submission.id,
                  decision: "changes_requested",
                  notes,
                  publish: false,
                })
              }
              loading={review.isPending}
              fullWidth={false}
            />
            <Button
              label="Reject"
              variant="danger"
              onPress={() =>
                review.mutate({
                  submissionId: submission.id,
                  decision: "rejected",
                  notes,
                  publish: false,
                })
              }
              loading={review.isPending}
              fullWidth={false}
            />
          </View>
        </Card>
      ) : null}

      {isRealEstateAdminRole(profile?.role) ? (
        <Card style={{ marginTop: spacing.md, gap: spacing.sm }}>
          <AppText variant="h2">Administrative actions</AppText>
          <View style={styles.actions}>
            <Button
              label="Edit listing"
              variant="outline"
              size="sm"
              fullWidth={false}
              onPress={() => router.push(`/listing/${id}/edit`)}
            />
          </View>
        </Card>
      ) : null}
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
  hero: {
    width: 300,
    height: 210,
    borderRadius: radius.lg,
    marginRight: spacing.sm,
    backgroundColor: colors.ink100,
  },
  heroEmpty: { alignItems: "center", justifyContent: "center" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
});
