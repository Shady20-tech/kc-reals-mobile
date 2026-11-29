import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";

import { Button, Notice, TextField } from "@/components/ui";
import { AuthShell } from "@/features/auth/AuthShell";
import { useAuth } from "@/features/auth/AuthProvider";
import { humanError } from "@/lib/format";
import { newPasswordSchema, resetPasswordSchema } from "@/lib/validation";

export default function ResetPasswordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; recovery?: string }>();
  const recovery = params.recovery === "1";
  const { resetPassword, updatePassword } = useAuth();
  const [email, setEmail] = useState(typeof params.email === "string" ? params.email : "");
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function submit() {
    if (recovery) {
      const parsed = newPasswordSchema.safeParse({ password, confirmPassword });
      if (!parsed.success) {
        setFieldErrors(
          Object.fromEntries(
            parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
          ),
        );
        return;
      }
      setFieldErrors({});
      setError(null);
      setSubmitting(true);
      try {
        await updatePassword(parsed.data.password);
        router.replace("/(tabs)");
      } catch (cause) {
        setError(humanError(cause instanceof Error ? cause.message : null));
      } finally {
        setSubmitting(false);
      }
      return;
    }
    const parsed = resetPasswordSchema.safeParse({ email, token, password, confirmPassword });
    if (!parsed.success) {
      setFieldErrors(
        Object.fromEntries(
          parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
        ),
      );
      return;
    }
    setFieldErrors({});
    setError(null);
    setSubmitting(true);
    try {
      await resetPassword({
        email: parsed.data.email,
        token: parsed.data.token,
        password: parsed.data.password,
      });
      router.replace("/(tabs)");
    } catch (cause) {
      setError(humanError(cause instanceof Error ? cause.message : null));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Choose a new password."
      subtitle={
        recovery
          ? "You opened a secure recovery link. Set a new password to finish."
          : "Enter the six-digit code from the recovery email."
      }
    >
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {!recovery ? (
        <>
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            error={fieldErrors.email}
          />
          <TextField
            label="Recovery code"
            value={token}
            onChangeText={setToken}
            keyboardType="number-pad"
            maxLength={6}
            error={fieldErrors.token}
          />
        </>
      ) : null}
      <TextField
        label="New password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        error={fieldErrors.password}
      />
      <TextField
        label="Confirm new password"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        secureTextEntry
        error={fieldErrors.confirmPassword}
      />
      <Button label="Set new password" onPress={submit} loading={submitting} />
    </AuthShell>
  );
}
