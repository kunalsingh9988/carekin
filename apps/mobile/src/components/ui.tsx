import React from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export const colors = {
  accent: "#087A47",
  accentSoft: "#E6F7EE",
  danger: "#b3413c",
  warn: "#a05a00",
  text: "#123C2B",
  textSecondary: "#4A6859",
  border: "#D9E8DF",
  surface: "#ffffff",
  surfaceAlt: "#FAFCFA",
};

export function Screen({ children, scroll = true, edges = ["bottom"] }: { children: React.ReactNode; scroll?: boolean; edges?: ("top" | "bottom" | "left" | "right")[] }) {
  const inner = scroll ? (
    <ScrollView style={styles.flex} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, styles.content]}>{children}</View>
  );
  return (
    <SafeAreaView style={styles.flex} edges={edges}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {inner}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function ListItem({ title, subtitle, right, onPress }: { title: string; subtitle?: string; right?: React.ReactNode; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
      <View style={styles.itemText}>
        <Text style={styles.itemTitle}>{title}</Text>
        {!!subtitle && <Text style={styles.itemSub}>{subtitle}</Text>}
      </View>
      {right}
    </Pressable>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, selected && styles.chipSelected]}>
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

export function StatusChip({ label, tone }: { label: string; tone: "ok" | "warn" | "danger" | "muted" }) {
  const toneStyle = { ok: styles.toneOk, warn: styles.toneWarn, danger: styles.toneDanger, muted: styles.toneMuted }[tone];
  const toneText = { ok: styles.toneOkText, warn: styles.toneWarnText, danger: styles.toneDangerText, muted: styles.toneMutedText }[tone];
  return (
    <View style={[styles.status, toneStyle]}>
      <Text style={[styles.statusText, toneText]}>{label}</Text>
    </View>
  );
}

export function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <Text style={styles.section}>{children}</Text>;
}

export function ErrorText({ children }: { children?: React.ReactNode }) {
  if (!children) return null;
  return <Text style={styles.error}>{children}</Text>;
}

export function Notice({ children }: { children?: React.ReactNode }) {
  if (!children) return null;
  return <Text style={styles.notice}>{children}</Text>;
}

export function EmptyState({ title, body }: { title: string; body?: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>{title}</Text>
      {!!body && <Text style={styles.emptyBody}>{body}</Text>}
    </View>
  );
}

export function Loading() {
  return (
    <View style={styles.empty}>
      <ActivityIndicator color={colors.accent} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.surface },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  item: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  pressed: { backgroundColor: colors.surfaceAlt },
  itemText: { flex: 1, gap: 3 },
  itemTitle: { fontSize: 16, fontWeight: "600", color: colors.text },
  itemSub: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { fontSize: 14, color: colors.text, fontWeight: "500" },
  chipTextSelected: { color: "#fff" },
  status: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: "flex-start" },
  statusText: { fontSize: 12, fontWeight: "700" },
  toneOk: { backgroundColor: "#E6F7EE" },
  toneOkText: { color: "#087A47" },
  toneWarn: { backgroundColor: "#fdf0dd" },
  toneWarnText: { color: "#8a5200" },
  toneDanger: { backgroundColor: "#fbe7e6" },
  toneDangerText: { color: "#9c322d" },
  toneMuted: { backgroundColor: "#efefef" },
  toneMutedText: { color: "#666" },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  rowLabel: { fontSize: 14, color: colors.textSecondary, flexShrink: 0 },
  rowValue: { fontSize: 14, color: colors.text, fontWeight: "500", textAlign: "right", flex: 1 },
  section: { fontSize: 15, fontWeight: "700", color: colors.text, marginTop: 6 },
  error: { color: colors.danger, fontSize: 14 },
  notice: { color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
  empty: { alignItems: "center", paddingVertical: 48, gap: 8, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 17, fontWeight: "600", color: colors.text, textAlign: "center" },
  emptyBody: { fontSize: 14, color: colors.textSecondary, textAlign: "center", lineHeight: 20 },
});
