import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { AppText, Button, Notice, TextField } from "@/components/ui";
import { AuthShell } from "@/features/auth/AuthShell";
import { useAuth } from "@/features/auth/AuthProvider";
import { humanError } from "@/lib/format";
import { colors } from "@/lib/theme";
import { forgotPasswordSchema } from "@/lib/validation";

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { sendPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit() {
    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid email.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await sendPasswordReset(parsed.data.email);
      setSent(true);
      router.push({ pathname: "/(auth)/reset-password", params: { email: parsed.data.email } });
    } catch (cause) {
      setError(humanError(cause instanceof Error ? cause.message : null));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Reset your password."
      subtitle="We will send a six-digit recovery code to your email."
    >
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {sent ? (
        <Notice tone="success">
          Code sent. Enter it on the next screen with your new password.
        </Notice>
      ) : null}
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
      />
      <Button label="Send recovery code" onPress={submit} loading={submitting} />
      <View style={{ alignItems: "center" }}>
        <Link href="/(auth)/login" asChild>
          <Pressable>
            <AppText variant="small" color={colors.teal700} style={{ fontWeight: "700" }}>
              Back to sign in
            </AppText>
          </Pressable>
        </Link>
      </View>
    </AuthShell>
  );
}
