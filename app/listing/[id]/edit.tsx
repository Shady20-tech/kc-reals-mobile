import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Image, Pressable, StyleSheet, View } from "react-native";

import { AppText, Button, Card, ErrorState, LoadingState, Notice, Screen } from "@/components/ui";
import { useAuth } from "@/features/auth/AuthProvider";
import { canCreateListings, isRealEstateAdminRole } from "@/features/auth/roles";
import {
  loadDashboardListing,
  loadListingMedia,
  loadListingPrivateDetails,
  publishVerifiedListing,
  removeListingImage,
  setPrimaryImage,
  submitListingForReview,
  updateListing,
} from "@/features/listings/api";
import { ListingForm, type ListingSubmitIntent } from "@/features/listings/ListingForm";
import { saveTeamListing } from "@/features/team/api";
import {
  uploadPropertyImage,
  uploadPropertyImageOnly,
  type PickedImage,
} from "@/features/uploads/upload";
import { ENV } from "@/lib/env";
import { humanError } from "@/lib/format";
import { colors, radius, spacing } from "@/lib/theme";
import type { ListingFormValues } from "@/lib/validation";

export default function EditListingScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const router = useRouter();
  const queryClient = useQueryClient();
  const { session, profile, memberships, agentProfile, refresh } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const team = isRealEstateAdminRole(profile?.role);
  const canEdit = team || canCreateListings(profile?.role, memberships, agentProfile);

  const listing = useQuery({
    queryKey: ["dashboard-listing", id],
    queryFn: () => loadDashboardListing(id),
    enabled: Boolean(id),
  });
  const privateDetails = useQuery({
    queryKey: ["listing-private", id],
    queryFn: () => loadListingPrivateDetails(id),
    enabled: Boolean(id),
  });
  const media = useQuery({
    queryKey: ["listing-media", id],
    queryFn: () => loadListingMedia(id),
    enabled: Boolean(id),
  });

  const remove = useMutation({
    mutationFn: async (mediaId: string) => {
      if (team) {
        await saveTeamListing({ action: "remove_media", listingId: id, mediaId });
      } else {
        await removeListingImage(mediaId);
      }
    },
    onSuccess: async () => {
      setMessage("Photograph removed.");
      await media.refetch();
      await queryClient.invalidateQueries({ queryKey: ["listing-media", id] });
    },
    onError: (cause) => setError(humanError(cause instanceof Error ? cause.message : null)),
  });
  const primary = useMutation({
    mutationFn: async (mediaId: string) => {
      if (team) {
        await saveTeamListing({ action: "set_primary", listingId: id, mediaId });
      } else {
        await setPrimaryImage(id, mediaId);
      }
    },
    onSuccess: async () => {
      setMessage("Card image updated.");
      await media.refetch();
    },
    onError: (cause) => setError(humanError(cause instanceof Error ? cause.message : null)),
  });

  async function submit(
    values: ListingFormValues,
    images: PickedImage[],
    intent: ListingSubmitIntent,
  ) {
    if (!session?.user.id || !profile) throw new Error("Sign in again to continue.");
    setSubmitting(true);
    setError(null);
    try {
      if (team) {
        await saveTeamListing({ action: "update", listingId: id, values });
        for (let index = 0; index < images.length; index += 1) {
          const uploaded = await uploadPropertyImageOnly({ listingId: id, image: images[index]! });
          await saveTeamListing({
            action: "attach_media",
            listingId: id,
            media: {
              storagePath: uploaded.storagePath,
              altText: values.title,
              position: (media.data?.length ?? 0) + index,
              isPrimary: (media.data?.length ?? 0) === 0 && index === 0,
              width: uploaded.width,
              height: uploaded.height,
            },
          });
        }
        if (intent === "publish") {
          await saveTeamListing({ action: "set_status", listingId: id, status: "published" });
        }
      } else {
        await updateListing({ listingId: id, values });
        for (let index = 0; index < images.length; index += 1) {
          await uploadPropertyImage({
            listingId: id,
            image: images[index]!,
            altText: values.title,
            position: (media.data?.length ?? 0) + index,
            isPrimary: (media.data?.length ?? 0) === 0 && index === 0,
          });
        }
        if (intent === "review" || intent === "publish") {
          const verified = memberships.some(
            (membership) => membership.status === "approved" && membership.verified_at,
          );
          if (intent === "publish" && verified && ENV.verifiedDirectPublish) {
            await publishVerifiedListing(id);
          } else {
            await submitListingForReview({
              listingId: id,
              userId: session.user.id,
              fullName: profile.full_name ?? session.user.email ?? "Applicant",
              email: profile.email ?? session.user.email ?? null,
              phone: profile.phone,
            });
          }
        }
      }
      await refresh();
      setMessage("Listing saved.");
      await listing.refetch();
      await media.refetch();
    } catch (cause) {
      setError(humanError(cause instanceof Error ? cause.message : null));
    } finally {
      setSubmitting(false);
    }
  }

  function archive() {
    Alert.alert(
      "Withdraw this listing?",
      "It will leave the marketplace and can be restored to a draft later.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Withdraw",
          style: "destructive",
          onPress: async () => {
            try {
              await saveTeamListing({ action: "set_status", listingId: id, status: "archived" });
              setMessage("Listing withdrawn.");
              await listing.refetch();
            } catch (cause) {
              setError(humanError(cause instanceof Error ? cause.message : null));
            }
          },
        },
      ],
    );
  }

  if (listing.isLoading)
    return (
      <Screen>
        <LoadingState label="Loading the listing…" />
      </Screen>
    );
  if (listing.isError)
    return (
      <Screen>
        <ErrorState
          message={humanError(listing.error instanceof Error ? listing.error.message : null)}
          onRetry={() => void listing.refetch()}
        />
      </Screen>
    );
  if (!listing.data || !canEdit)
    return (
      <Screen>
        <ErrorState message="This listing does not exist or you cannot edit it." />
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
        {team ? (
          <Button label="Withdraw" variant="danger" size="sm" fullWidth={false} onPress={archive} />
        ) : null}
      </View>
      <AppText variant="mono" color={colors.teal700}>
        EDIT LISTING
      </AppText>
      <AppText variant="h1" style={{ marginTop: 2 }}>
        {listing.data.title}
      </AppText>
      <AppText variant="small" color={colors.ink500} style={{ marginTop: 4 }}>
        {listing.data.reference} · {listing.data.status.replace(/_/g, " ")}
      </AppText>
      {message ? <Notice tone="success">{message}</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}

      <Card style={{ gap: spacing.md, marginTop: spacing.md }}>
        <AppText variant="h2">Photographs</AppText>
        {(media.data ?? []).length === 0 ? (
          <AppText variant="small" color={colors.ink500}>
            No photograph yet. Add one below.
          </AppText>
        ) : (
          <View style={styles.mediaGrid}>
            {(media.data ?? []).map((image) => (
              <View key={image.id} style={styles.mediaItem}>
                <Image source={{ uri: image.url }} style={styles.mediaImage} />
                {image.isPrimary ? (
                  <View style={styles.primaryBadge}>
                    <AppText variant="tiny" color={colors.white}>
                      CARD
                    </AppText>
                  </View>
                ) : null}
                <View style={styles.mediaActions}>
                  {!image.isPrimary ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Use as card image"
                      onPress={() => primary.mutate(image.id)}
                      style={styles.mediaAction}
                    >
                      <Ionicons name="star-outline" size={15} color={colors.teal700} />
                    </Pressable>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Remove photograph"
                    onPress={() => remove.mutate(image.id)}
                    style={styles.mediaAction}
                  >
                    <Ionicons name="trash-outline" size={15} color={colors.danger} />
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}
      </Card>

      <View style={{ marginTop: spacing.md }}>
        <ListingForm
          initial={listing.data}
          privateDetails={privateDetails.data}
          mode={team ? "team" : "agent"}
          submitting={submitting}
          onSubmit={submit}
        />
      </View>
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
  mediaGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  mediaItem: {
    position: "relative",
    width: 104,
    height: 84,
    borderRadius: radius.sm,
    overflow: "hidden",
    backgroundColor: colors.ink100,
  },
  mediaImage: { width: "100%", height: "100%" },
  primaryBadge: {
    position: "absolute",
    top: 4,
    left: 4,
    backgroundColor: colors.teal700,
    borderRadius: radius.pill,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  mediaActions: { position: "absolute", right: 3, bottom: 3, flexDirection: "row", gap: 4 },
  mediaAction: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "rgba(255,255,255,0.95)",
    alignItems: "center",
    justifyContent: "center",
  },
});
