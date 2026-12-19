import React, { useState } from "react";
import { Alert, StyleSheet, Text } from "react-native";
import { useAuth } from "../../auth/AuthContext";
import * as repo from "../../api/repo";
import { Card, ErrorText, Notice, Row, Screen, SectionTitle, colors } from "../../components/ui";
import { PrimaryButton } from "../../components/PrimaryButton";

// Shared for both roles — account details, family↔provider switching
// (auth.switchRole, same as web), sign out.
export function AccountScreen() {
  const { user, signOut, refresh } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function switchTo(role: "family" | "provider") {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await repo.switchRole(role);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not switch role.");
    } finally {
      setBusy(false);
    }
  }

  function confirmSignOut() {
    Alert.alert("Sign out", "Sign out of EverKin on this device?", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => void signOut() },
    ]);
  }

  if (!user) return null;
  return (
    <Screen edges={[]}>
      <Card>
        <SectionTitle>Account</SectionTitle>
        <Row label="Name" value={user.display_name ?? "—"} />
        <Row label="Phone" value={user.phone} />
        {!!user.email && <Row label="Email" value={user.email} />}
        <Row label="Role" value={user.role === "family" ? "Finding care" : user.role === "provider" ? "Providing care" : "Admin"} />
      </Card>
      <Card>
        <SectionTitle>Use EverKin as</SectionTitle>
        <Notice>Both sides of your account are kept — switching preserves your profiles and records.</Notice>
        <PrimaryButton
          label={user.role === "family" ? "Switch to providing care" : "Switch to finding care"}
          onPress={() => void switchTo(user.role === "family" ? "provider" : "family")}
          loading={busy}
        />
      </Card>
      <ErrorText>{error}</ErrorText>
      <Text style={styles.signOut} onPress={confirmSignOut}>
        Sign out
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  signOut: { color: colors.danger, fontSize: 15, fontWeight: "700", textAlign: "center", paddingVertical: 12 },
});
