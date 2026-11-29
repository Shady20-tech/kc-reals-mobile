import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { AppText, Button, Notice, TextField } from "@/components/ui";
import { AuthShell } from "@/features/auth/AuthShell";
import { useAuth } from "@/features/auth/AuthProvider";
import { ENV, isSupabaseConfigured } from "@/lib/env";
import { humanError } from "@/lib/format";
import { colors, spacing } from "@/lib/theme";
import { signInSchema } from "@/lib/validation";

export default function LoginScreen() {
  const router = useRouter();
  const { signIn, signInWithProvider } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function submit() {
    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) {
      setFieldErrors(
        Object.fromEntries(
          parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
        ),
      );
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    setError(null);
    try {
      await signIn(parsed.data.email, parsed.data.password);
      router.replace("/(tabs)");
    } catch (cause) {
      setError(humanError(cause instanceof Error ? cause.message : null));
    } finally {
      setSubmitting(false);
    }
  }

  async function social(provider: "google" | "facebook") {
    setSubmitting(true);
    setError(null);
    try {
      await signInWithProvider(provider);
      router.replace("/(tabs)");
    } catch (cause) {
      setError(humanError(cause instanceof Error ? cause.message : null));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Welcome back."
      subtitle="Sign in to browse, save and manage property across Cameroon."
    >
      {!isSupabaseConfigured ? (
        <Notice tone="warning" title="Backend not configured">
          Copy .env.example to .env and add the website’s Supabase URL and anon key.
        </Notice>
      ) : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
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
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="password"
        error={fieldErrors.password}
      />
      <View style={styles.forgotRow}>
        <Link href="/(auth)/forgot-password" asChild>
          <Pressable>
            <AppText variant="small" color={colors.teal700} style={{ fontWeight: "700" }}>
              Forgot password?
            </AppText>
          </Pressable>
        </Link>
      </View>
      <Button label="Sign in" onPress={submit} loading={submitting} />
      {ENV.oauthProviders.length > 0 ? (
        <>
          <View style={styles.dividerRow}>
            <View style={styles.line} />
            <AppText variant="tiny" color={colors.ink400}>
              OR CONTINUE WITH
            </AppText>
            <View style={styles.line} />
          </View>
          {ENV.oauthProviders.map((provider) => (
            <Button
              key={provider}
              label={`Continue with ${provider === "google" ? "Google" : "Facebook"}`}
              icon={provider === "google" ? "logo-google" : "logo-facebook"}
              variant="outline"
              onPress={() => social(provider)}
              disabled={submitting}
            />
          ))}
        </>
      ) : null}
      <View style={styles.footerRow}>
        <AppText variant="small" color={colors.ink500}>
          New to KC Reals?
        </AppText>
        <Link href="/(auth)/sign-up" asChild>
          <Pressable>
            <AppText variant="small" color={colors.teal700} style={{ fontWeight: "700" }}>
              Create an account
            </AppText>
          </Pressable>
        </Link>
      </View>
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  forgotRow: { alignItems: "flex-end" },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginVertical: spacing.xs,
  },
  line: { flex: 1, height: 1, backgroundColor: colors.ink100 },
  footerRow: { flexDirection: "row", justifyContent: "center", gap: 6, marginTop: spacing.sm },
});
