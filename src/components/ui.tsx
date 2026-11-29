import { Ionicons } from "@expo/vector-icons";
import { useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { colors, radius, shadow, spacing } from "@/lib/theme";

export type IconName = keyof typeof Ionicons.glyphMap;

export function AppText({
  children,
  variant = "body",
  color,
  style,
  numberOfLines,
}: {
  children: ReactNode;
  variant?: "display" | "h1" | "h2" | "h3" | "body" | "small" | "tiny" | "mono";
  color?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[
        styles.text,
        variant === "display" && styles.display,
        variant === "h1" && styles.h1,
        variant === "h2" && styles.h2,
        variant === "h3" && styles.h3,
        variant === "body" && styles.body,
        variant === "small" && styles.small,
        variant === "tiny" && styles.tiny,
        variant === "mono" && styles.mono,
        color ? { color } : null,
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function Screen({
  children,
  scroll = true,
  refreshing,
  onRefresh,
  contentStyle,
  edges = ["top", "left", "right"],
}: {
  children: ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: StyleProp<ViewStyle>;
  edges?: ("top" | "right" | "bottom" | "left")[];
}) {
  const content = <View style={[styles.screenContent, contentStyle]}>{children}</View>;
  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {scroll ? (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollContent}
            refreshControl={
              onRefresh ? (
                <RefreshControl
                  refreshing={Boolean(refreshing)}
                  onRefresh={onRefresh}
                  tintColor={colors.teal700}
                />
              ) : undefined
            }
          >
            {content}
          </ScrollView>
        ) : (
          content
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Card({
  children,
  style,
  onPress,
  accessibilityLabel,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        style={({ pressed }) => [
          styles.card,
          shadow.card,
          pressed && { opacity: 0.92, transform: [{ scale: 0.995 }] },
          style,
        ]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, shadow.card, style]}>{children}</View>;
}

export function Button({
  label,
  onPress,
  variant = "primary",
  size = "md",
  icon,
  loading,
  disabled,
  fullWidth = true,
  style,
}: {
  label: string;
  onPress?: () => void;
  variant?: "primary" | "accent" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const inactive = disabled || loading;
  const foreground =
    variant === "primary"
      ? colors.white
      : variant === "accent"
        ? colors.ink950
        : variant === "danger"
          ? colors.white
          : variant === "outline"
            ? colors.ink900
            : colors.teal700;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(inactive), busy: Boolean(loading) }}
      onPress={inactive ? undefined : onPress}
      style={({ pressed }) => [
        styles.button,
        size === "sm" && styles.buttonSm,
        size === "lg" && styles.buttonLg,
        variant === "primary" && { backgroundColor: colors.ink950 },
        variant === "accent" && { backgroundColor: colors.teal300 },
        variant === "outline" && {
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.ink200,
        },
        variant === "ghost" && { backgroundColor: "transparent" },
        variant === "danger" && { backgroundColor: colors.danger },
        fullWidth ? styles.fullWidth : null,
        inactive && { opacity: 0.55 },
        pressed && !inactive && { opacity: 0.86 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={foreground} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={18} color={foreground} /> : null}
          <Text
            style={[
              styles.buttonLabel,
              { color: foreground },
              size === "sm" && { fontSize: 13 },
              size === "lg" && { fontSize: 16 },
            ]}
          >
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export function TextField({
  label,
  error,
  hint,
  style,
  right,
  ...props
}: TextInputProps & {
  label?: string;
  error?: string;
  hint?: string;
  right?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.field, style]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.inputWrap, error ? styles.inputError : null]}>
        <TextInput
          placeholderTextColor={colors.ink400}
          style={[styles.input, props.multiline && styles.inputMultiline]}
          {...props}
        />
        {right}
      </View>
      {hint && !error ? <Text style={styles.hint}>{hint}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

export type SelectOption<T extends string = string> = {
  value: T;
  label: string;
};

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder = "Choose an option",
  error,
  disabled,
}: {
  label: string;
  value: T | "";
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  error?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: Boolean(disabled), expanded: open }}
        onPress={() => {
          if (!disabled) setOpen(true);
        }}
        style={[
          styles.inputWrap,
          styles.selectWrap,
          error ? styles.inputError : null,
          disabled && { opacity: 0.55 },
        ]}
      >
        <Text style={[styles.selectText, !selected && { color: colors.ink400 }]}>
          {selected?.label ?? placeholder}
        </Text>
        <Ionicons name="chevron-down" size={18} color={colors.ink500} />
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setOpen(false)}>
          <Pressable style={[styles.modalCard, shadow.floating]} onPress={() => undefined}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{label}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close"
                onPress={() => setOpen(false)}
              >
                <Ionicons name="close" size={22} color={colors.ink700} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 420 }}>
              {options.map((option) => {
                const active = option.value === value;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      onChange(option.value);
                      setOpen(false);
                    }}
                    style={[styles.option, active && styles.optionActive]}
                  >
                    <Text
                      style={[
                        styles.optionLabel,
                        active && { color: colors.teal700, fontWeight: "700" },
                      ]}
                    >
                      {option.label}
                    </Text>
                    {active ? <Ionicons name="checkmark" size={18} color={colors.teal700} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

export function Badge({
  label,
  tone = "neutral",
  icon,
}: {
  label: string;
  tone?: "neutral" | "success" | "warning" | "danger" | "info" | "gold";
  icon?: IconName;
}) {
  const palette = {
    neutral: { bg: colors.ink50, fg: colors.ink600 },
    success: { bg: colors.successSoft, fg: colors.success },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    info: { bg: colors.teal100, fg: colors.teal700 },
    gold: { bg: colors.goldSoft, fg: colors.gold },
  }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      {icon ? <Ionicons name={icon} size={12} color={palette.fg} /> : null}
      <Text style={[styles.badgeLabel, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

export function SectionHeader({
  title,
  action,
  subtitle,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
      {action}
    </View>
  );
}

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <View style={styles.centre}>
      <ActivityIndicator size="large" color={colors.teal700} />
      <Text style={styles.centreLabel}>{label}</Text>
    </View>
  );
}

export function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <Card style={styles.stateCard}>
      <Ionicons name="alert-circle-outline" size={30} color={colors.danger} />
      <Text style={styles.stateTitle}>{title}</Text>
      <Text style={styles.stateBody}>{message}</Text>
      {onRetry ? (
        <Button label="Try again" variant="outline" onPress={onRetry} fullWidth={false} />
      ) : null}
    </Card>
  );
}

export function EmptyState({
  title,
  message,
  icon = "home-outline",
  action,
}: {
  title: string;
  message: string;
  icon?: IconName;
  action?: ReactNode;
}) {
  return (
    <Card style={styles.stateCard}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={28} color={colors.teal700} />
      </View>
      <Text style={styles.stateTitle}>{title}</Text>
      <Text style={styles.stateBody}>{message}</Text>
      {action}
    </Card>
  );
}

export function Notice({
  tone = "info",
  title,
  children,
}: {
  tone?: "info" | "success" | "warning" | "danger";
  title?: string;
  children: ReactNode;
}) {
  const palette = {
    info: { bg: colors.teal100, fg: colors.teal700 },
    success: { bg: colors.successSoft, fg: colors.success },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
  }[tone];
  return (
    <View style={[styles.notice, { backgroundColor: palette.bg }]}>
      <Ionicons
        name={
          tone === "success"
            ? "checkmark-circle-outline"
            : tone === "danger"
              ? "alert-circle-outline"
              : "information-circle-outline"
        }
        size={18}
        color={palette.fg}
      />
      <View style={{ flex: 1 }}>
        {title ? <Text style={[styles.noticeTitle, { color: palette.fg }]}>{title}</Text> : null}
        <Text style={[styles.noticeBody, { color: palette.fg }]}>{children}</Text>
      </View>
    </View>
  );
}

export function Row({ label, value, icon }: { label: string; value: string; icon?: IconName }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowLabelWrap}>
        {icon ? <Ionicons name={icon} size={16} color={colors.ink400} /> : null}
        <Text style={styles.rowLabel}>{label}</Text>
      </View>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

export function Divider() {
  return <View style={styles.divider} />;
}

export function Avatar({ name, size = 42 }: { name: string; size?: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={{ color: colors.teal300, fontWeight: "800", fontSize: size * 0.34 }}>
        {initials || "KC"}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  screenContent: { flex: 1, paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl },
  text: { color: colors.ink900 },
  display: { fontSize: 34, lineHeight: 40, fontWeight: "800", letterSpacing: -1.1 },
  h1: { fontSize: 26, lineHeight: 32, fontWeight: "800", letterSpacing: -0.7 },
  h2: { fontSize: 20, lineHeight: 26, fontWeight: "700", letterSpacing: -0.3 },
  h3: { fontSize: 16, lineHeight: 22, fontWeight: "700" },
  body: { fontSize: 15, lineHeight: 22 },
  small: { fontSize: 13, lineHeight: 18 },
  tiny: { fontSize: 11, lineHeight: 15, letterSpacing: 0.3 },
  mono: {
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 1.4,
    textTransform: "uppercase",
    fontWeight: "700",
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.ink100,
  },
  button: {
    minHeight: 48,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  buttonSm: { minHeight: 38, paddingHorizontal: spacing.md, borderRadius: radius.sm },
  buttonLg: { minHeight: 54, borderRadius: radius.lg },
  fullWidth: { alignSelf: "stretch" },
  buttonLabel: { fontSize: 14, fontWeight: "700", letterSpacing: 0.1 },
  field: { gap: 7 },
  label: { fontSize: 13, fontWeight: "700", color: colors.ink700 },
  inputWrap: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.ink200,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  inputError: { borderColor: colors.danger },
  input: { flex: 1, paddingVertical: 12, fontSize: 15, color: colors.ink900 },
  inputMultiline: { minHeight: 110, textAlignVertical: "top" },
  hint: { fontSize: 12, color: colors.ink500 },
  error: { fontSize: 12, color: colors.danger, fontWeight: "600" },
  selectWrap: { justifyContent: "space-between" },
  selectText: { fontSize: 15, color: colors.ink900, flex: 1 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(6,9,11,0.55)",
    justifyContent: "center",
    padding: spacing.lg,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.lg,
    maxHeight: "80%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.md,
  },
  modalTitle: { fontSize: 17, fontWeight: "800", color: colors.ink900 },
  option: {
    paddingVertical: 13,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  optionActive: { backgroundColor: colors.teal100 },
  optionLabel: { fontSize: 15, color: colors.ink800 },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
    alignSelf: "flex-start",
  },
  badgeLabel: { fontSize: 10, fontWeight: "800", letterSpacing: 0.3, textTransform: "uppercase" },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.md,
    marginTop: spacing.xl,
    marginBottom: spacing.md,
  },
  sectionTitle: { fontSize: 20, fontWeight: "800", color: colors.ink900, letterSpacing: -0.4 },
  sectionSubtitle: { fontSize: 13, color: colors.ink500, marginTop: 2 },
  centre: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    paddingVertical: spacing.xxxl,
  },
  centreLabel: { fontSize: 13, color: colors.ink500 },
  stateCard: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xl },
  stateTitle: { fontSize: 17, fontWeight: "800", color: colors.ink900, textAlign: "center" },
  stateBody: { fontSize: 14, lineHeight: 20, color: colors.ink500, textAlign: "center" },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.teal100,
    alignItems: "center",
    justifyContent: "center",
  },
  notice: {
    flexDirection: "row",
    gap: spacing.sm,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: "flex-start",
  },
  noticeTitle: { fontSize: 13, fontWeight: "800", marginBottom: 2 },
  noticeBody: { fontSize: 13, lineHeight: 18 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    gap: spacing.md,
  },
  rowLabelWrap: { flexDirection: "row", alignItems: "center", gap: 7, flexShrink: 1 },
  rowLabel: { fontSize: 13, color: colors.ink500 },
  rowValue: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.ink900,
    textAlign: "right",
    flexShrink: 1,
  },
  divider: { height: 1, backgroundColor: colors.ink100 },
  avatar: { backgroundColor: colors.ink900, alignItems: "center", justifyContent: "center" },
});
