import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Linking, Pressable, StyleSheet, View } from "react-native";

import {
  AppText,
  Avatar,
  Badge,
  Button,
  Card,
  Divider,
  Notice,
  Row,
  Screen,
  SectionHeader,
  TextField,
} from "@/components/ui";
import { useAuth } from "@/features/auth/AuthProvider";
import {
  loadAccountDashboard,
  removeAvatarPhoto,
  setAvatarPath,
  updateProfile,
} from "@/features/account/api";
import {
  canCreateListings,
  isCompanyStaffRole,
  isKycReviewerRole,
  isRealEstateAdminRole,
  isTeamRole,
  isVerifiedPublisher,
  membershipLabel,
  roleLabel,
} from "@/features/auth/roles";
import { pickPropertyImages, uploadAvatar } from "@/features/uploads/upload";
import { ENV } from "@/lib/env";
import { humanError } from "@/lib/format";
import { colors, radius, spacing } from "@/lib/theme";
import { publicStorageUrl } from "@/lib/supabase";

export default function AccountScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { session, profile, memberships, agentProfile, signOut, refresh, refreshing } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [city, setCity] = useState(profile?.city ?? "");
  const [message, setMessage] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [confirmRemoveAvatar, setConfirmRemoveAvatar] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 10_000);
    return () => clearTimeout(timer);
  }, [message]);

  const dashboard = useQuery({
    queryKey: ["account-dashboard", session?.user.id],
    queryFn: () => loadAccountDashboard(session?.user.id ?? ""),
    enabled: Boolean(session?.user.id),
  });

  const save = useMutation({
    mutationFn: async () => {
      if (!session?.user.id) throw new Error("Sign in again to continue.");
      await updateProfile({ userId: session.user.id, fullName, phone, city });
    },
    onSuccess: async () => {
      setMessage("Profile updated.");
      await refresh();
      await queryClient.invalidateQueries({ queryKey: ["account-dashboard"] });
    },
    onError: (cause) => setError(humanError(cause instanceof Error ? cause.message : null)),
  });

  const avatar = useMutation({
    mutationFn: async () => {
      if (!session?.user.id) throw new Error("Sign in again to continue.");
      const [image] = await pickPropertyImages(1);
      if (!image) return null;
      const path = await uploadAvatar({ userId: session.user.id, image });
      await setAvatarPath(session.user.id, path);
      return path;
    },
    onSuccess: async (path) => {
      if (path) {
        setAvatarFailed(false);
        setMessage("Profile picture updated.");
      }
      await refresh();
    },
    onError: (cause) => setError(humanError(cause instanceof Error ? cause.message : null)),
  });

  const removeAvatar = useMutation({
    mutationFn: async () => {
      if (!session?.user.id) throw new Error("Sign in again to continue.");
      await removeAvatarPhoto(session.user.id);
    },
    onSuccess: async () => {
      setAvatarFailed(false);
      setConfirmRemoveAvatar(false);
      setMessage("Profile picture removed.");
      await refresh();
    },
    onError: (cause) => setError(humanError(cause instanceof Error ? cause.message : null)),
  });

  const avatarUrl = profile?.avatar_path ? publicStorageUrl("avatars", profile.avatar_path) : null;
  const companyStaff = isCompanyStaffRole(profile?.role);
  const canList =
    isRealEstateAdminRole(profile?.role) ||
    canCreateListings(profile?.role, memberships, agentProfile);
  const counts = dashboard.data?.listingCounts;

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={async () => {
        await refresh();
        await dashboard.refetch();
      }}
    >
      <AppText variant="mono" color={colors.teal700}>
        YOUR ACCOUNT
      </AppText>
      <AppText variant="h1" style={{ marginTop: 2 }}>
        Account
      </AppText>

      {message ? <Notice tone="success">{message}</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}

      <Card style={{ marginTop: spacing.md, alignItems: "center", gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change profile picture"
          onPress={() => avatar.mutate()}
          disabled={avatar.isPending}
        >
          {avatarUrl && !avatarFailed ? (
            <Image
              key={avatarUrl}
              source={{ uri: avatarUrl }}
              style={styles.avatar}
              resizeMode="cover"
              onError={() => setAvatarFailed(true)}
            />
          ) : (
            <Avatar name={profile?.full_name ?? session?.user.email ?? "KC"} size={78} />
          )}
          <View style={styles.cameraBadge}>
            <Ionicons name="camera" size={14} color={colors.white} />
          </View>
        </Pressable>
        <AppText variant="h2">{profile?.full_name ?? "KC Reals account"}</AppText>
        <AppText variant="small" color={colors.ink500}>
          {profile?.email ?? session?.user.email}
        </AppText>
        <View style={styles.badges}>
          <Badge label={profile?.role ? roleLabel(profile.role) : "Customer"} tone="info" />
          {isVerifiedPublisher(memberships) ? (
            <Badge label="Verified publisher" tone="success" icon="shield-checkmark-outline" />
          ) : null}
        </View>
        {profile?.avatar_path ? (
          confirmRemoveAvatar ? (
            <View style={styles.removeAvatarConfirm}>
              <AppText variant="small" color={colors.ink600} style={{ textAlign: "center" }}>
                Remove your profile picture?
              </AppText>
              <View style={styles.removeAvatarActions}>
                <Button
                  label="Cancel"
                  variant="ghost"
                  size="sm"
                  fullWidth={false}
                  onPress={() => setConfirmRemoveAvatar(false)}
                />
                <Button
                  label="Remove"
                  variant="danger"
                  size="sm"
                  fullWidth={false}
                  loading={removeAvatar.isPending}
                  onPress={() => removeAvatar.mutate()}
                />
              </View>
            </View>
          ) : (
            <Button
              label="Remove photo"
              variant="outline"
              size="sm"
              fullWidth={false}
              icon="trash-outline"
              onPress={() => setConfirmRemoveAvatar(true)}
            />
          )
        ) : null}
      </Card>

      <View style={styles.statRow}>
        <Stat label="Listings" value={counts?.total ?? 0} />
        <Stat label="Published" value={counts?.published ?? 0} />
        <Stat label="Pending" value={counts?.pending ?? 0} />
      </View>

      <SectionHeader title="Your workspace" />
      <View style={{ gap: spacing.sm }}>
        <ActionRow
          icon="business-outline"
          title="My listings"
          subtitle={
            companyStaff
              ? "Manage company property"
              : canList
                ? "Create and manage property"
                : "Apply for a posting capability"
          }
          onPress={() => router.push("/(tabs)/my-listings")}
        />
        {!companyStaff ? (
          <ActionRow
            icon="shield-checkmark-outline"
            title="Identity verification"
            subtitle={
              dashboard.data?.kycApplications[0]?.status.replace(/_/g, " ") ?? "Not started"
            }
            onPress={() => router.push("/agent/onboarding")}
          />
        ) : null}
        {agentProfile ? (
          <ActionRow
            icon="person-circle-outline"
            title="Agent profile"
            subtitle={agentProfile.agency_name ?? agentProfile.display_name}
            onPress={() => router.push("/agent/profile")}
          />
        ) : null}
        {isTeamRole(profile?.role) ? (
          <ActionRow
            icon="shield-checkmark"
            title="Team console"
            subtitle={
              isKycReviewerRole(profile?.role)
                ? "Submissions, KYC, publishers and enquiries"
                : "Submissions, team posts, publishers and enquiries"
            }
            onPress={() => router.push("/(tabs)/team")}
          />
        ) : null}
      </View>

      <SectionHeader title="Profile" />
      <Card style={{ gap: spacing.md }}>
        <TextField
          label="Full name"
          value={fullName}
          onChangeText={setFullName}
          autoComplete="name"
        />
        <TextField
          label="Phone"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          autoComplete="tel"
        />
        <TextField label="City" value={city} onChangeText={setCity} />
        <Button label="Save profile" onPress={() => save.mutate()} loading={save.isPending} />
      </Card>

      <SectionHeader title="Memberships" />
      <Card style={{ gap: spacing.sm }}>
        {memberships.length === 0 ? (
          <AppText variant="small" color={colors.ink500}>
            No landlord or agent capability yet. A buyer account can still save property and send
            enquiries.
          </AppText>
        ) : (
          memberships.map((membership) => (
            <View key={membership.id} style={styles.membershipRow}>
              <View style={{ flex: 1 }}>
                <AppText variant="h3">{membershipLabel(membership.membership_type)}</AppText>
                <AppText variant="tiny" color={colors.ink400}>
                  {membership.verified_at ? "Verified publisher" : "Identity reviewed separately"}
                </AppText>
              </View>
              <Badge
                label={membership.status.replace(/_/g, " ")}
                tone={
                  membership.status === "approved"
                    ? "success"
                    : membership.status === "rejected"
                      ? "danger"
                      : "warning"
                }
              />
            </View>
          ))
        )}
      </Card>

      <SectionHeader title="Support and legal" />
      <Card style={{ paddingVertical: spacing.xs }}>
        <Pressable onPress={() => void Linking.openURL(`mailto:${ENV.supportEmail}`)}>
          <Row label="Email support" value={ENV.supportEmail} icon="mail-outline" />
        </Pressable>
        <Divider />
        <Pressable onPress={() => void Linking.openURL(ENV.privacyUrl)}>
          <Row label="Privacy policy" value="Open" icon="document-text-outline" />
        </Pressable>
        <Divider />
        <Pressable onPress={() => void Linking.openURL(ENV.termsUrl)}>
          <Row label="Terms of use" value="Open" icon="reader-outline" />
        </Pressable>
      </Card>

      <Button
        label="Sign out"
        variant="outline"
        icon="log-out-outline"
        onPress={async () => {
          await signOut();
          router.replace("/(auth)/login");
        }}
        style={{ marginTop: spacing.xl }}
      />
      <AppText
        variant="tiny"
        color={colors.ink400}
        style={{ textAlign: "center", marginTop: spacing.lg }}
      >
        KC Reals is a mobile client for the KC Technology real estate marketplace. Version 1.0.0.
      </AppText>
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.stat}>
      <AppText variant="h2">{value}</AppText>
      <AppText variant="tiny" color={colors.ink500}>
        {label.toUpperCase()}
      </AppText>
    </View>
  );
}

function ActionRow({
  icon,
  title,
  subtitle,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.actionRow}>
      <View style={styles.actionIcon}>
        <Ionicons name={icon} size={20} color={colors.teal700} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="h3">{title}</AppText>
        <AppText variant="small" color={colors.ink500}>
          {subtitle}
        </AppText>
      </View>
      <Ionicons name="chevron-forward" size={19} color={colors.ink400} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  avatar: { width: 78, height: 78, borderRadius: 39, backgroundColor: colors.ink100 },
  removeAvatarConfirm: { alignItems: "center", gap: spacing.xs },
  removeAvatarActions: { flexDirection: "row", gap: spacing.sm },
  cameraBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.teal700,
    borderWidth: 3,
    borderColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  badges: { flexDirection: "row", gap: 6, flexWrap: "wrap", justifyContent: "center" },
  statRow: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md },
  stat: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.ink100,
    padding: spacing.md,
    gap: 2,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.ink100,
    padding: spacing.md,
  },
  actionIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.teal100,
    alignItems: "center",
    justifyContent: "center",
  },
  membershipRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
});
