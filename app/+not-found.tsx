import { Link, Stack } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { colors, spacing } from "@/lib/theme";

export default function NotFound() {
  return (
    <>
      <Stack.Screen options={{ title: "Not found", headerShown: true }} />
      <View style={styles.container}>
        <Text style={styles.code}>404</Text>
        <Text style={styles.title}>This page does not exist.</Text>
        <Text style={styles.body}>
          The property may have been removed or the link may be out of date.
        </Text>
        <Link href="/(tabs)" style={styles.link}>
          Return to KC Reals
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.paper,
    padding: spacing.xl,
    justifyContent: "center",
    gap: spacing.md,
  },
  code: { fontSize: 52, fontWeight: "800", color: colors.teal700 },
  title: { fontSize: 24, fontWeight: "800", color: colors.ink900 },
  body: { fontSize: 15, lineHeight: 22, color: colors.ink500 },
  link: { marginTop: spacing.lg, color: colors.teal700, fontWeight: "700", fontSize: 16 },
});
