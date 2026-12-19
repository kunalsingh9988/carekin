import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useAuth } from "../../auth/AuthContext";
import { PrimaryButton } from "../../components/PrimaryButton";
import { Card, Chip, ErrorText, Screen, colors } from "../../components/ui";

// Authenticated via Supabase but no carekin account row yet — pick a role,
// which enrolls and flows straight into that role's onboarding.
export function EnrollScreen() {
  const { enroll, signOut } = useAuth();
  const [role, setRole] = useState<"family" | "provider">("family");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await enroll(role);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to finish setup.");
      setBusy(false);
    }
  }

  return (
    <Screen edges={["top", "bottom"]}>
      <View style={styles.hero}>
        <Text style={styles.brand}>EverKin</Text>
        <Text style={styles.tagline}>One last step — how will you use EverKin?</Text>
      </View>
      <Card>
        <View style={styles.chips}>
          <Chip label="Find care for my family" selected={role === "family"} onPress={() => setRole("family")} />
          <Chip label="Provide care" selected={role === "provider"} onPress={() => setRole("provider")} />
        </View>
      </Card>
      <ErrorText>{error}</ErrorText>
      <PrimaryButton label={busy ? "Please wait…" : "Continue"} onPress={submit} loading={busy} />
      <Text style={styles.link} onPress={() => void signOut()}>
        Sign out and use a different account
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: "center", gap: 6, paddingVertical: 24 },
  brand: { fontSize: 34, fontWeight: "800", color: colors.accent },
  tagline: { fontSize: 16, color: colors.textSecondary, textAlign: "center" },
  chips: { gap: 8 },
  link: { color: colors.accent, fontSize: 14, fontWeight: "600", textAlign: "center", paddingVertical: 8 },
});
