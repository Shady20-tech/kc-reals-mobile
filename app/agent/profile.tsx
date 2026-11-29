import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import {
  AppText,
  Avatar,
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
import { ensureAgentProfile, loadAgentProfile, updateAgentProfile } from "@/features/agent/api";
import { humanError } from "@/lib/format";
import { colors, spacing } from "@/lib/theme";

export default function AgentProfileScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { session, profile, refresh, refreshing } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.full_name ?? "");
  const [agencyName, setAgencyName] = useState("");
  const [title, setTitle] = useState("Real estate agent");
  const [bio, setBio] = useState("");
  const [publicPhone, setPublicPhone] = useState(profile?.phone ?? "");
  const [license, setLicense] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const agent = useQuery({
    queryKey: ["agent-profile", session?.user.id],
    queryFn: () => loadAgentProfile(session?.user.id ?? ""),
    enabled: Boolean(session?.user.id),
  });

  useEffect(() => {
    const record = agent.data;
    if (record) {
      // Hydrate the controlled form once the saved profile arrives.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDisplayName(record.display_name);
      setAgencyName(record.agency_name ?? "");
      setTitle(record.title ?? "Real estate agent");
      setBio(record.bio ?? "");
      setPublicPhone(record.public_phone ?? "");
      setLicense(record.license_number ?? "");
    }
  }, [agent.data]);

  const create = useMutation({
    mutationFn: ensureAgentProfile,
    onSuccess: async () => {
      setMessage("Agent profile created.");
      await agent.refetch();
      await refresh();
      await queryClient.invalidateQueries({ queryKey: ["agent-profile"] });
    },
    onError: (cause) => setError(humanError(cause instanceof Error ? cause.message : null)),
  });

  const save = useMutation({
    mutationFn: async () => {
      if (!session?.user.id) throw new Error("Sign in again to continue.");
      if (displayName.trim().length < 2) throw new Error("Enter a display name.");
      await updateAgentProfile({
        userId: session.user.id,
        displayName,
        agencyName,
        title,
        bio,
        publicPhone,
        licenseNumber: license,
      });
    },
    onSuccess: async () => {
      setMessage("Agent profile updated.");
      await agent.refetch();
      await refresh();
    },
    onError: (cause) => setError(humanError(cause instanceof Error ? cause.message : null)),
  });

  if (!session) {
    return (
      <Screen>
        <EmptyState
          title="Sign in required"
          message="Sign in to manage your public agent profile."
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
  if (agent.isLoading)
    return (
      <Screen>
        <LoadingState label="Loading agent profile…" />
      </Screen>
    );
  if (agent.isError)
    return (
      <Screen>
        <ErrorState
          message={humanError(agent.error instanceof Error ? agent.error.message : null)}
          onRetry={() => void agent.refetch()}
        />
      </Screen>
    );

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => router.back()}
          style={styles.iconButton}
        >
          <Ionicons name="arrow-back" size={21} color={colors.ink900} />
        </Pressable>
      </View>
      <AppText variant="mono" color={colors.teal700}>
        PUBLIC PROFILE
      </AppText>
      <AppText variant="h1" style={{ marginTop: 2 }}>
        Agent profile
      </AppText>
      <AppText variant="body" color={colors.ink500} style={{ marginTop: 4 }}>
        Buyers see this name, agency and contact on every listing you manage.
      </AppText>

      {message ? <Notice tone="success">{message}</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}

      {!agent.data ? (
        <EmptyState
          title="No agent profile yet"
          message="An approved agent capability needs a public agent record before posting property."
          icon="person-circle-outline"
          action={
            <Button
              label="Create agent profile"
              onPress={() => create.mutate()}
              loading={create.isPending}
              fullWidth={false}
            />
          }
        />
      ) : (
        <>
          <Card style={{ marginTop: spacing.md, alignItems: "center", gap: spacing.sm }}>
            <Avatar name={displayName || "Agent"} size={66} />
            <AppText variant="h2">{displayName || "Agent"}</AppText>
            <AppText variant="small" color={colors.ink500}>
              {agencyName || "Independent agent"}
            </AppText>
            <Badge
              label={agent.data.is_active ? "Active" : "Inactive"}
              tone={agent.data.is_active ? "success" : "neutral"}
            />
          </Card>
          <Card style={{ gap: spacing.md, marginTop: spacing.md }}>
            <TextField label="Display name" value={displayName} onChangeText={setDisplayName} />
            <TextField label="Company or agency" value={agencyName} onChangeText={setAgencyName} />
            <TextField label="Professional title" value={title} onChangeText={setTitle} />
            <TextField
              label="Public phone"
              value={publicPhone}
              onChangeText={setPublicPhone}
              keyboardType="phone-pad"
            />
            <TextField
              label="Licence number"
              value={license}
              onChangeText={setLicense}
              hint="Optional. Shown only when supplied."
            />
            <TextField
              label="About you"
              value={bio}
              onChangeText={setBio}
              multiline
              numberOfLines={5}
            />
            <Button
              label="Save agent profile"
              onPress={() => save.mutate()}
              loading={save.isPending}
            />
          </Card>
          <Notice tone="info">
            The public profile is a presentation record. Posting permission comes only from the
            approved KYC membership.
          </Notice>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: "row", paddingTop: spacing.sm, marginBottom: spacing.md },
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
