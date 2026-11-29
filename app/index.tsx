import { Redirect } from "expo-router";
import { View } from "react-native";

import { LoadingState } from "@/components/ui";
import { useAuth } from "@/features/auth/AuthProvider";

export default function Index() {
  const { session, loading } = useAuth();
  if (loading) {
    return (
      <View style={{ flex: 1 }}>
        <LoadingState label="Opening KC Reals…" />
      </View>
    );
  }
  return <Redirect href={session ? "/(tabs)" : "/(auth)/login"} />;
}
