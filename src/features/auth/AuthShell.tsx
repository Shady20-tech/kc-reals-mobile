import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { AppText, Card, Screen } from "@/components/ui";
import { colors, radius, spacing } from "@/lib/theme";

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <Screen contentStyle={styles.screen}>
      <View style={styles.brandRow}>
        <View style={styles.mark}>
          <Ionicons name="business" size={22} color={colors.teal300} />
        </View>
        <View>
          <AppText variant="mono" color={colors.teal700}>
            KC REALS
          </AppText>
          <AppText variant="small" color={colors.ink500}>
            Real estate, connected.
          </AppText>
        </View>
      </View>
      <View style={styles.heading}>
        <AppText variant="display">{title}</AppText>
        <AppText variant="body" color={colors.ink500} style={{ marginTop: 8 }}>
          {subtitle}
        </AppText>
      </View>
      <Card style={styles.card}>{children}</Card>
      <AppText variant="tiny" color={colors.ink400} style={styles.legal}>
        By continuing you agree to the KC Technology terms and privacy policy.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { justifyContent: "center", paddingTop: spacing.xl },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginBottom: spacing.xxl,
  },
  mark: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.ink950,
    alignItems: "center",
    justifyContent: "center",
  },
  heading: { marginBottom: spacing.xl },
  card: { padding: spacing.lg, gap: spacing.md },
  legal: { textAlign: "center", marginTop: spacing.lg },
});
