import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { AppText, Button, EmptyState, Notice, Screen } from "@/components/ui";
import { useAuth } from "@/features/auth/AuthProvider";
import { activeMembership, canCreateListings, isRealEstateAdminRole } from "@/features/auth/roles";
import {
  createListing,
  publishVerifiedListing,
  submitListingForReview,
} from "@/features/listings/api";
import { ListingForm, type ListingSubmitIntent } from "@/features/listings/ListingForm";
import { saveTeamListing } from "@/features/team/api";
import { uploadPropertyImage, uploadPropertyImageOnly } from "@/features/uploads/upload";
import { ENV } from "@/lib/env";
import { humanError } from "@/lib/format";
import { colors, spacing } from "@/lib/theme";
import type { ListingFormValues } from "@/lib/validation";

export default function NewListingScreen() {
  const router = useRouter();
  const { session, profile, memberships, agentProfile, refresh } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const team = isRealEstateAdminRole(profile?.role);
  const landlord = activeMembership(memberships, "landlord");
  const canList = team || canCreateListings(profile?.role, memberships, agentProfile);
  const kind: "landlord" | "agent" = landlord ? "landlord" : "agent";

  async function submit(
    values: ListingFormValues,
    images: Awaited<ReturnType<typeof import("@/features/uploads/upload").pickPropertyImages>>,
    intent: ListingSubmitIntent,
  ) {
    if (!session?.user.id || !profile) throw new Error("Sign in again to continue.");
    setSubmitting(true);
    setError(null);
    try {
      let listingId = "";
      if (team) {
        const created = await saveTeamListing({ action: "create", values });
        if (!created.listingId) throw new Error("The listing was not created.");
        listingId = created.listingId;
        for (let index = 0; index < images.length; index += 1) {
          const uploaded = await uploadPropertyImageOnly({ listingId, image: images[index]! });
          await saveTeamListing({
            action: "attach_media",
            listingId,
            media: {
              storagePath: uploaded.storagePath,
              altText: values.title,
              position: index,
              isPrimary: index === 0,
              width: uploaded.width,
              height: uploaded.height,
            },
          });
        }
        if (intent === "publish") {
          await saveTeamListing({ action: "set_status", listingId, status: "published" });
        }
        await refresh();
        router.replace("/(tabs)/team");
        return;
      }

      if (kind === "agent" && !agentProfile) {
        throw new Error("Create your agent profile before posting property.");
      }
      listingId = await createListing({
        values,
        userId: session.user.id,
        agentProfileId: agentProfile?.id ?? null,
        kind,
      });
      for (let index = 0; index < images.length; index += 1) {
        await uploadPropertyImage({
          listingId,
          image: images[index]!,
          altText: values.title,
          position: index,
          isPrimary: index === 0,
        });
      }
      if (intent === "review" || intent === "publish") {
        const verified = memberships.some(
          (membership) => membership.status === "approved" && membership.verified_at,
        );
        if (intent === "publish" && verified && ENV.verifiedDirectPublish) {
          await publishVerifiedListing(listingId);
        } else {
          await submitListingForReview({
            listingId,
            userId: session.user.id,
            fullName: profile.full_name ?? session.user.email ?? "Applicant",
            email: profile.email ?? session.user.email ?? null,
            phone: profile.phone,
          });
        }
      }
      await refresh();
      router.replace("/(tabs)/my-listings");
    } catch (cause) {
      setError(humanError(cause instanceof Error ? cause.message : null));
    } finally {
      setSubmitting(false);
    }
  }

  if (!session) {
    return (
      <Screen>
        <EmptyState
          title="Sign in required"
          message="Sign in to create a listing."
          action={
            <Button
              label="Sign in"
              onPress={() => router.replace("/(auth)/login")}
              fullWidth={false}
            />
          }
        />
      </Screen>
    );
  }

  if (!canList) {
    return (
      <Screen>
        <EmptyState
          title="A capability is required"
          message="Landlords and agents complete identity verification before posting. Buyers can still browse and save property."
          icon="shield-outline"
          action={
            <Button
              label="Start verification"
              onPress={() => router.push("/agent/onboarding")}
              fullWidth={false}
            />
          }
        />
      </Screen>
    );
  }

  if (kind === "agent" && !agentProfile && !team) {
    return (
      <Screen>
        <EmptyState
          title="Agent profile required"
          message="Your agent capability is approved, but the public agent record is missing. Create it before posting."
          icon="person-circle-outline"
          action={
            <Button
              label="Open agent profile"
              onPress={() => router.push("/agent/profile")}
              fullWidth={false}
            />
          }
        />
      </Screen>
    );
  }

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
      </View>
      <AppText variant="mono" color={colors.teal700}>
        {team ? "TEAM AUTHORING" : kind === "landlord" ? "LANDLORD WORKSPACE" : "AGENT WORKSPACE"}
      </AppText>
      <AppText variant="h1" style={{ marginTop: 2 }}>
        Create a listing
      </AppText>
      <AppText variant="body" color={colors.ink500} style={{ marginTop: 4 }}>
        {team
          ? "Team listings can be published immediately. All changes are recorded against your staff account."
          : "A new listing starts as a draft. Submit it for review when it is complete; the reviewer decides publication."}
      </AppText>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <ListingForm mode={team ? "team" : "agent"} submitting={submitting} onSubmit={submit} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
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
});
