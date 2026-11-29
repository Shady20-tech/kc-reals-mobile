import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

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
  SelectField,
  TextField,
} from "@/components/ui";
import { useAuth } from "@/features/auth/AuthProvider";
import { isCompanyStaffRole, isTeamRole } from "@/features/auth/roles";
import {
  applyForMembership,
  ensureAgentProfile,
  loadKycState,
  saveKycApplication,
} from "@/features/agent/api";
import { KYC_ID_TYPES, RESIDENCY_STATUSES } from "@/lib/constants";
import { humanError, titleCase } from "@/lib/format";
import { colors, spacing } from "@/lib/theme";
import {
  pickKycFile,
  uploadKycFile,
  type PickedDocument,
  type PickedImage,
} from "@/features/uploads/upload";
import { kycFormSchema } from "@/lib/validation";
import type { MembershipType } from "@/lib/types";

type LocalFile = PickedImage | PickedDocument;

const DOCUMENTS = [
  { key: "id_front", label: "Identity document — front", kind: "image" as const },
  { key: "id_back", label: "Identity document — back", kind: "image" as const },
  { key: "proof_of_address", label: "Proof of address", kind: "document" as const },
  { key: "face_video", label: "Short face video", kind: "video" as const },
] as const;

export default function AgentOnboardingScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { session, profile, memberships, refresh, refreshing } = useAuth();
  const [membershipType, setMembershipType] = useState<MembershipType>("landlord");
  const [companyName, setCompanyName] = useState("");
  const [fullLegalName, setFullLegalName] = useState(profile?.full_name ?? "");
  const [email, setEmail] = useState(profile?.email ?? session?.user.email ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [country, setCountry] = useState("Cameroon");
  const [location, setLocation] = useState(profile?.city ?? "");
  const [residency, setResidency] = useState<"permanent" | "temporary">("permanent");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [idType, setIdType] = useState<(typeof KYC_ID_TYPES)[number]>("national_id_card");
  const [issuingCountry, setIssuingCountry] = useState("Cameroon");
  const [last4, setLast4] = useState("");
  const [videoConsent, setVideoConsent] = useState(false);
  const [declaration, setDeclaration] = useState(false);
  const [files, setFiles] = useState<Record<string, LocalFile>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [forceForm, setForceForm] = useState(false);

  const state = useQuery({
    queryKey: ["kyc-state", session?.user.id],
    queryFn: () => loadKycState(session?.user.id ?? ""),
    enabled: Boolean(session?.user.id),
  });
  const application = state.data?.applications[0] ?? null;
  const documents = state.data?.documents ?? [];
  const landlord = memberships.find((item) => item.membership_type === "landlord");
  const agent = memberships.find((item) => item.membership_type === "agent");
  const approved = application
    ? (memberships.find(
        (item) =>
          item.status === "approved" && item.membership_type === application.membership_type,
      ) ?? null)
    : null;

  useEffect(() => {
    if (application) {
      // Hydrate the controlled form once the saved application arrives.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMembershipType(application.membership_type);
      setCompanyName(application.company_name ?? "");
      setFullLegalName(application.full_legal_name);
      setEmail(application.email);
      setPhone(application.phone);
      setCountry(application.country_of_residence);
      setLocation(application.current_location ?? "");
      setResidency(application.residency_status === "temporary" ? "temporary" : "permanent");
      setDateOfBirth(application.date_of_birth);
      setIdType(application.id_type);
      setIssuingCountry(application.id_issuing_country);
      setLast4(application.id_number_last4 ?? "");
      setVideoConsent(Boolean(application.video_consent_at));
      setDeclaration(Boolean(application.declaration_accepted_at));
    }
  }, [application]);

  const save = useMutation({
    mutationFn: async (submit: boolean) => {
      if (!session?.user.id) throw new Error("Sign in again to continue.");
      const parsed = kycFormSchema.safeParse({
        membershipType,
        companyName,
        fullLegalName,
        email,
        phone,
        countryOfResidence: country,
        currentLocation: location,
        residencyStatus: residency,
        dateOfBirth,
        idType,
        idIssuingCountry: issuingCountry,
        idNumberLast4: last4,
        videoConsent,
        declaration,
      });
      if (!parsed.success) {
        setFieldErrors(
          Object.fromEntries(
            parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
          ),
        );
        throw new Error("Review the highlighted fields.");
      }
      setFieldErrors({});
      if (!videoConsent || !declaration) {
        throw new Error("Confirm the video consent and declaration before continuing.");
      }
      if (submit && Object.keys(files).length === 0 && documents.length === 0) {
        throw new Error("Attach at least one identity document before submitting.");
      }
      const saved = await saveKycApplication({
        userId: session.user.id,
        values: parsed.data,
        submit,
      });
      for (const [kind, file] of Object.entries(files)) {
        const extension = file.fileName.split(".").pop()?.toLowerCase() || "bin";
        await uploadKycFile({
          applicationId: saved.id,
          file,
          kind,
          contentType: file.mimeType,
          extension,
          issuingCountry,
        });
      }
      setFiles({});
      if (submit) {
        await applyForMembership({ userId: session.user.id, type: parsed.data.membershipType });
      }
      return saved;
    },
    onSuccess: async () => {
      setMessage("KYC application saved. The team will review it.");
      await queryClient.invalidateQueries({ queryKey: ["kyc-state"] });
      await refresh();
    },
    onError: (cause) => setError(humanError(cause instanceof Error ? cause.message : null)),
  });

  const profileMutation = useMutation({
    mutationFn: ensureAgentProfile,
    onSuccess: async () => {
      setMessage("Agent profile created. You can now post property.");
      await refresh();
      await queryClient.invalidateQueries({ queryKey: ["kyc-state"] });
    },
    onError: (cause) => setError(humanError(cause instanceof Error ? cause.message : null)),
  });

  async function chooseFile(kind: string, source: "image" | "video" | "document") {
    setError(null);
    try {
      const picked = await pickKycFile({ kind: source });
      if (picked) setFiles((current) => ({ ...current, [kind]: picked }));
    } catch (cause) {
      setError(humanError(cause instanceof Error ? cause.message : null));
    }
  }

  if (!session) {
    return (
      <Screen>
        <EmptyState
          title="Sign in required"
          message="Sign in to apply for a landlord or agent capability."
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

  if (isCompanyStaffRole(profile?.role)) {
    return (
      <Screen refreshing={refreshing} onRefresh={refresh}>
        <AppText variant="mono" color={colors.teal700}>
          IDENTITY VERIFICATION
        </AppText>
        <AppText variant="h1" style={{ marginTop: 2 }}>
          Not required for company staff
        </AppText>
        <Notice tone="info" title="KYC is for external users">
          Identity verification is for landlords and agents outside KC Technology. Company staff
          accounts can manage listings without submitting KYC.
        </Notice>
        {isTeamRole(profile?.role) ? (
          <Button
            label="Open team console"
            onPress={() => router.push("/(tabs)/team")}
            style={{ marginTop: spacing.lg }}
          />
        ) : null}
        {profile?.role === "real_estate_agent" ? (
          <Button
            label="Open agent profile"
            onPress={() => router.push("/agent/profile")}
            style={{ marginTop: spacing.lg }}
          />
        ) : null}
        <Button
          label="Go to my listings"
          variant="outline"
          onPress={() => router.push("/(tabs)/my-listings")}
          style={{ marginTop: spacing.sm }}
        />
      </Screen>
    );
  }

  if (state.isLoading) {
    return (
      <Screen>
        <LoadingState label="Loading your verification state…" />
      </Screen>
    );
  }
  if (state.isError) {
    return (
      <Screen>
        <ErrorState
          message={humanError(state.error instanceof Error ? state.error.message : null)}
          onRetry={() => void state.refetch()}
        />
      </Screen>
    );
  }

  if (approved && !forceForm) {
    return (
      <Screen refreshing={refreshing} onRefresh={refresh}>
        <AppText variant="mono" color={colors.teal700}>
          VERIFICATION
        </AppText>
        <AppText variant="h1" style={{ marginTop: 2 }}>
          You are approved.
        </AppText>
        <Notice tone="success" title={`${titleCase(approved.membership_type)} capability active`}>
          You can create and manage property from My listings. Publishing follows the review or
          verified-publisher rules.
        </Notice>
        {approved.membership_type === "agent" ? (
          <Card style={{ gap: spacing.md }}>
            <AppText variant="h2">Agent profile</AppText>
            <AppText variant="body" color={colors.ink500}>
              A public agent record is required before an agent can post. It shows your display name
              and agency to buyers.
            </AppText>
            <Button
              label="Create or refresh agent profile"
              onPress={() => profileMutation.mutate()}
              loading={profileMutation.isPending}
            />
            <Button
              label="Edit agent profile"
              variant="outline"
              onPress={() => router.push("/agent/profile")}
            />
          </Card>
        ) : null}
        <Button
          label="Go to my listings"
          onPress={() => router.push("/(tabs)/my-listings")}
          style={{ marginTop: spacing.lg }}
        />
        <Button
          label={`Apply for ${approved.membership_type === "landlord" ? "an agent" : "a landlord"} capability`}
          variant="outline"
          onPress={() => {
            setMembershipType(approved.membership_type === "landlord" ? "agent" : "landlord");
            setForceForm(true);
          }}
          style={{ marginTop: spacing.sm }}
        />
      </Screen>
    );
  }

  const pending =
    !forceForm && (application?.status === "submitted" || application?.status === "under_review");
  const locked =
    !forceForm &&
    (application?.status === "submitted" ||
      application?.status === "under_review" ||
      application?.status === "approved");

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
        <View style={{ flex: 1 }} />
        <Badge
          label={application?.status.replace(/_/g, " ") ?? "not started"}
          tone={
            application?.status === "rejected"
              ? "danger"
              : application?.status === "changes_requested"
                ? "warning"
                : "info"
          }
        />
      </View>

      <AppText variant="mono" color={colors.teal700}>
        IDENTITY AND CAPABILITY
      </AppText>
      <AppText variant="h1" style={{ marginTop: 2 }}>
        Landlord or agent verification
      </AppText>
      <AppText variant="body" color={colors.ink500} style={{ marginTop: 6 }}>
        A buyer account can browse and save property. Posting property needs a reviewed capability,
        so we collect identity, contact and document evidence.
      </AppText>

      {message ? <Notice tone="success">{message}</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {application?.decision_reason &&
      (application.status === "rejected" || application.status === "changes_requested") ? (
        <Notice tone="warning" title="Decision from the team">
          {application.decision_reason}
        </Notice>
      ) : null}
      {pending ? (
        <Notice tone="info" title="Application under review">
          Your documents are with the KC Technology team. The decision is made by a reviewer; the
          form is locked while it is pending.
        </Notice>
      ) : null}

      <Card style={{ gap: spacing.md, marginTop: spacing.md }}>
        <AppText variant="h2">1. Capability</AppText>
        <SelectField
          label="I am applying as"
          value={membershipType}
          options={[
            { value: "landlord", label: "Landlord / property owner" },
            { value: "agent", label: "Agent or agency" },
          ]}
          onChange={(value) => setMembershipType(value as MembershipType)}
          disabled={locked}
        />
        {membershipType === "agent" ? (
          <TextField
            label="Company or agency name"
            value={companyName}
            onChangeText={setCompanyName}
            hint="Shown to buyers on your public agent profile."
            editable={!locked}
          />
        ) : null}
        <View style={styles.applicationRow}>
          <AppText variant="small" color={colors.ink500}>
            Landlord application
          </AppText>
          <Badge
            label={landlord?.status.replace(/_/g, " ") ?? "not started"}
            tone={
              landlord?.status === "approved"
                ? "success"
                : landlord?.status === "rejected"
                  ? "danger"
                  : "neutral"
            }
          />
        </View>
        <View style={styles.applicationRow}>
          <AppText variant="small" color={colors.ink500}>
            Agent application
          </AppText>
          <Badge
            label={agent?.status.replace(/_/g, " ") ?? "not started"}
            tone={
              agent?.status === "approved"
                ? "success"
                : agent?.status === "rejected"
                  ? "danger"
                  : "neutral"
            }
          />
        </View>
      </Card>

      <Card style={{ gap: spacing.md, marginTop: spacing.md }}>
        <AppText variant="h2">2. Identity</AppText>
        <TextField
          label="Full legal name"
          value={fullLegalName}
          onChangeText={setFullLegalName}
          error={fieldErrors.fullLegalName}
          editable={!locked}
        />
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          error={fieldErrors.email}
          editable={!locked}
        />
        <TextField
          label="Phone"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          error={fieldErrors.phone}
          editable={!locked}
        />
        <TextField
          label="Country of residence"
          value={country}
          onChangeText={setCountry}
          error={fieldErrors.countryOfResidence}
          editable={!locked}
        />
        <TextField
          label="Current location"
          value={location}
          onChangeText={setLocation}
          placeholder="Town or quarter"
          error={fieldErrors.currentLocation}
          editable={!locked}
        />
        <SelectField
          label="Residency status"
          value={residency}
          options={RESIDENCY_STATUSES.map((value) => ({ value, label: titleCase(value) }))}
          onChange={(value) => setResidency(value as "permanent" | "temporary")}
          disabled={locked}
        />
        <TextField
          label="Date of birth"
          value={dateOfBirth}
          onChangeText={setDateOfBirth}
          placeholder="YYYY-MM-DD"
          error={fieldErrors.dateOfBirth}
          editable={!locked}
        />
        <SelectField
          label="Identity document"
          value={idType}
          options={KYC_ID_TYPES.map((value) => ({ value, label: titleCase(value) }))}
          onChange={(value) => setIdType(value as (typeof KYC_ID_TYPES)[number])}
          disabled={locked}
        />
        <TextField
          label="Issuing country"
          value={issuingCountry}
          onChangeText={setIssuingCountry}
          error={fieldErrors.idIssuingCountry}
          editable={!locked}
        />
        <TextField
          label="Last 4 characters of the ID number"
          value={last4}
          onChangeText={setLast4}
          autoCapitalize="characters"
          maxLength={4}
          error={fieldErrors.idNumberLast4}
          editable={!locked}
        />
      </Card>

      <Card style={{ gap: spacing.md, marginTop: spacing.md }}>
        <AppText variant="h2">3. Documents</AppText>
        <AppText variant="small" color={colors.ink500}>
          Files are uploaded to a private bucket. Only a KYC reviewer can open them, through a
          short-lived signed link.
        </AppText>
        {DOCUMENTS.map((document) => {
          const existing = documents.filter((item) => item.kind === document.key).length;
          const selected = files[document.key];
          return (
            <View key={document.key} style={styles.documentRow}>
              <View style={{ flex: 1 }}>
                <AppText variant="h3">{document.label}</AppText>
                <AppText variant="tiny" color={selected ? colors.success : colors.ink400}>
                  {selected
                    ? selected.fileName
                    : existing > 0
                      ? `${existing} file(s) on record`
                      : "Not attached"}
                </AppText>
              </View>
              <Button
                label={selected || existing > 0 ? "Replace" : "Attach"}
                variant="outline"
                size="sm"
                fullWidth={false}
                disabled={locked}
                onPress={() => void chooseFile(document.key, document.kind)}
              />
            </View>
          );
        })}
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: videoConsent }}
          onPress={() => setVideoConsent((value) => !value)}
          style={styles.checkRow}
        >
          <View style={[styles.checkbox, videoConsent && styles.checkboxOn]}>
            {videoConsent ? <Ionicons name="checkmark" size={15} color={colors.white} /> : null}
          </View>
          <AppText variant="small" color={colors.ink600} style={{ flex: 1 }}>
            I consent to a short face video being reviewed for identity verification.
          </AppText>
        </Pressable>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: declaration }}
          onPress={() => setDeclaration((value) => !value)}
          style={styles.checkRow}
        >
          <View style={[styles.checkbox, declaration && styles.checkboxOn]}>
            {declaration ? <Ionicons name="checkmark" size={15} color={colors.white} /> : null}
          </View>
          <AppText variant="small" color={colors.ink600} style={{ flex: 1 }}>
            I declare that the information and documents are mine, accurate and complete. I
            understand a false declaration can lead to refusal or suspension.
          </AppText>
        </Pressable>
      </Card>

      <View style={styles.footerActions}>
        <Button
          label="Save draft"
          variant="outline"
          onPress={() => save.mutate(false)}
          loading={save.isPending}
          disabled={locked}
        />
        <Button
          label="Submit for review"
          onPress={() => save.mutate(true)}
          loading={save.isPending}
          disabled={locked}
        />
      </View>
      {locked ? (
        <AppText
          variant="tiny"
          color={colors.ink400}
          style={{ textAlign: "center", marginTop: spacing.sm }}
        >
          The application is locked while a decision is pending.
        </AppText>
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
  applicationRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
  },
  documentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.ink100,
  },
  checkRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    minHeight: 44,
    paddingVertical: spacing.xs,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.ink300,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  checkboxOn: { backgroundColor: colors.teal700, borderColor: colors.teal700 },
  footerActions: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.lg },
});
