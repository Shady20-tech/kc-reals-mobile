import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect } from "react";
import { Alert } from "react-native";

import { supabase } from "@/lib/supabase";

export default function AuthCallback() {
  const params = useLocalSearchParams<{ code?: string; type?: string }>();
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const code = typeof params.code === "string" ? params.code : "";
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          Alert.alert("Sign-in link expired", "Open the email link again, or request a new one.");
          router.replace("/(auth)/login");
          return;
        }
      }
      if (cancelled) return;
      if (params.type === "recovery") router.replace("/(auth)/reset-password?recovery=1");
      else router.replace("/(tabs)");
    })();
    return () => {
      cancelled = true;
    };
  }, [params.code, params.type, router]);

  return null;
}
