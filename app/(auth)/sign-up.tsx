import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { AppText, Button, Notice, SelectField, TextField } from "@/components/ui";
import { AuthShell } from "@/features/auth/AuthShell";
import { useAuth } from "@/features/auth/AuthProvider";
import { humanError } from "@/lib/format";
import { colors, spacing } from "@/lib/theme";
import { signUpSchema } from "@/lib/validation";

type AccountType = "buyer" | "landlord" | "agent";

const ACCOUNT_TYPES = [
  { value: "buyer", label: "Buyer or tenant — browse and save property" },
  { value: "landlord", label: "Landlord — list property you own" },
  { value: "agent", label: "Agent or agency — list property for clients" },
] as const;

const RESIDENCY = [
  { value: "true", label: "I live permanently in Cameroon" },
  { value: "false", label: "I live outside Cameroon" },
] as const;

export default function SignUpScreen() {
  const router = useRouter();
  const { signUp } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [accountType, setAccountType] = useState<AccountType>("buyer");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [residency, setResidency] = useState<"true" | "false" | "">("");
  const [privacy, setPrivacy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [needsConfirmation, setNeedsConfirmation] = useState(false);

  async function submit() {
    const parsed = signUpSchema.safeParse({
      fullName,
      email,
      phone,
      password,
      confirmPassword,
      accountType,
      dateOfBirth,
      permanentResidency: residency || undefined,
    });
    if (!parsed.success) {
      setFieldErrors(
        Object.fromEntries(
          parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
        ),
      );
      return;
    }
    if (!privacy) {
      setError("Accept the privacy terms to continue.");
      return;
    }
    if (accountType !== "buyer") {
      const birth = new Date(parsed.data.dateOfBirth);
      const adult = new Date();
      adult.setFullYear(adult.getFullYear() - 18);
      if (Number.isNaN(birth.getTime()) || birth > adult) {
        setFieldErrors({ dateOfBirth: "You must be 18 or older to apply as a landlord or agent." });
        return;
      }
    }
    setFieldErrors({});
    setError(null);
    setSubmitting(true);
    try {
      const result = await signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        fullName: parsed.data.fullName,
        phone: parsed.data.phone,
        accountType: parsed.data.accountType,
        dateOfBirth: parsed.data.dateOfBirth,
        permanentResidency: parsed.data.permanentResidency,
      });
      if (result.needsEmailConfirmation) {
        setNeedsConfirmation(true);
      } else {
        router.replace("/(tabs)");
      }
    } catch (cause) {
      setError(humanError(cause instanceof Error ? cause.message : null));
    } finally {
      setSubmitting(false);
    }
  }

  if (needsConfirmation) {
    return (
      <AuthShell title="Check your email." subtitle="One more step before you can sign in.">
        <Notice tone="success" title="Confirmation sent">
          Open the link in the email we sent to {email}. Then return here and sign in.
        </Notice>
        <Button label="Back to sign in" onPress={() => router.replace("/(auth)/login")} />
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create your account."
      subtitle="Buyers, landlords and agents use one account. A capability such as posting property is reviewed separately."
    >
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <TextField
        label="Full name"
        value={fullName}
        onChangeText={setFullName}
        autoComplete="name"
        error={fieldErrors.fullName}
      />
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
        error={fieldErrors.email}
      />
      <TextField
        label="Phone"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        autoComplete="tel"
        error={fieldErrors.phone}
      />
      <SelectField
        label="I am signing up as"
        value={accountType}
        options={ACCOUNT_TYPES}
        onChange={(value) => setAccountType(value as AccountType)}
      />
      <TextField
        label="Date of birth"
        value={dateOfBirth}
        onChangeText={setDateOfBirth}
        placeholder="YYYY-MM-DD"
        keyboardType="numbers-and-punctuation"
        error={fieldErrors.dateOfBirth}
        hint={
          accountType === "buyer"
            ? "Optional for a buyer account."
            : "Required: landlords and agents must be 18 or older."
        }
      />
      <SelectField
        label="Residency"
        value={residency}
        options={RESIDENCY}
        onChange={setResidency}
        placeholder="Prefer not to say"
      />
      <TextField
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        error={fieldErrors.password}
      />
      <TextField
        label="Confirm password"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        secureTextEntry
        error={fieldErrors.confirmPassword}
      />
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: privacy }}
        onPress={() => setPrivacy((value) => !value)}
        style={styles.checkRow}
      >
        <View style={[styles.checkbox, privacy && styles.checkboxOn]}>
          {privacy ? (
            <AppText variant="tiny" color={colors.white}>
              ✓
            </AppText>
          ) : null}
        </View>
        <AppText variant="small" color={colors.ink600} style={{ flex: 1 }}>
          I accept the privacy policy and terms of use.
        </AppText>
      </Pressable>
      <Button label="Create account" onPress={submit} loading={submitting} />
      <View style={styles.footerRow}>
        <AppText variant="small" color={colors.ink500}>
          Already have an account?
        </AppText>
        <Link href="/(auth)/login" asChild>
          <Pressable>
            <AppText variant="small" color={colors.teal700} style={{ fontWeight: "700" }}>
              Sign in
            </AppText>
          </Pressable>
        </Link>
      </View>
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  checkRow: {
    flexDirection: "row",
    gap: spacing.sm,
    alignItems: "flex-start",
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
    backgroundColor: colors.surface,
  },
  checkboxOn: { backgroundColor: colors.teal700, borderColor: colors.teal700 },
  footerRow: { flexDirection: "row", justifyContent: "center", gap: 6, marginTop: spacing.sm },
});
