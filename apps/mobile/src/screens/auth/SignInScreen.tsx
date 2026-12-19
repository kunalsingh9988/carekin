import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useAuth } from "../../auth/AuthContext";
import { resetPasswordEmail } from "../../api/session";
import { FormField } from "../../components/FormField";
import { PrimaryButton } from "../../components/PrimaryButton";
import { Chip, ErrorText, Notice, Screen, colors } from "../../components/ui";

type Mode = "login" | "signup" | "recover";

export function SignInScreen() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<Mode>("login");
  const [role, setRole] = useState<"family" | "provider">("family");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (mode === "recover") {
        await resetPasswordEmail(email);
        setMessage("If this email can receive account recovery messages, a reset link has been sent. Open it in a browser to finish.");
      } else if (mode === "signup") {
        const result = await signUp(email, password, role);
        if (result === "confirm_email") {
          setMessage("Check your email to confirm your account, then sign in. Development email delivery is limited to project addresses unless SMTP is configured.");
          setMode("login");
        }
        // signed_in → AuthContext moves to the next phase automatically.
      } else {
        await signIn(email, password);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  }

  const valid = email.includes("@") && (mode === "recover" || password.length >= (mode === "signup" ? 8 : 1));

  return (
    <Screen edges={["top", "bottom"]}>
      <View style={styles.hero}>
        <Text style={styles.brand}>CareKin</Text>
        <Text style={styles.tagline}>
          {mode === "signup" ? "Create your account" : mode === "recover" ? "Reset your password" : "Welcome back"}
        </Text>
      </View>

      {mode === "signup" && (
        <View style={styles.roleRow}>
          <Text style={styles.roleLabel}>I'm here to</Text>
          <View style={styles.chips}>
            <Chip label="Find care" selected={role === "family"} onPress={() => setRole("family")} />
            <Chip label="Provide care" selected={role === "provider"} onPress={() => setRole("provider")} />
          </View>
        </View>
      )}

      <FormField label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      {mode !== "recover" && (
        <FormField
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
        />
      )}
      {mode === "signup" && <Notice>At least 8 characters. You'll confirm your email before signing in.</Notice>}

      <ErrorText>{error}</ErrorText>
      <Notice>{message}</Notice>

      <PrimaryButton
        label={busy ? "Please wait…" : mode === "signup" ? "Create account" : mode === "recover" ? "Send reset link" : "Sign in"}
        onPress={submit}
        disabled={!valid}
        loading={busy}
      />

      <View style={styles.links}>
        <Text style={styles.link} onPress={() => { setMode(mode === "signup" ? "login" : "signup"); setError(""); setMessage(""); }}>
          {mode === "signup" ? "Already have an account? Sign in" : "Create an account"}
        </Text>
        <Text style={styles.link} onPress={() => { setMode(mode === "recover" ? "login" : "recover"); setError(""); setMessage(""); }}>
          {mode === "recover" ? "Back to sign in" : "Forgot password?"}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: "center", gap: 6, paddingVertical: 24 },
  brand: { fontSize: 34, fontWeight: "800", color: colors.accent },
  tagline: { fontSize: 16, color: colors.textSecondary },
  roleRow: { gap: 8 },
  roleLabel: { fontSize: 14, fontWeight: "600", color: colors.text },
  chips: { flexDirection: "row", gap: 8 },
  links: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: 12 },
  link: { color: colors.accent, fontSize: 14, fontWeight: "600", paddingVertical: 8 },
});
