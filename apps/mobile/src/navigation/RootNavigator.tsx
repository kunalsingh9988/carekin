import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { useAuth } from "../auth/AuthContext";
import { AuthNavigator } from "./AuthNavigator";
import { FamilyOnboardingNavigator } from "./FamilyOnboardingNavigator";
import { ProviderOnboardingNavigator } from "./ProviderOnboardingNavigator";
import { FamilyNavigator } from "./FamilyNavigator";
import { ProviderNavigator } from "./ProviderNavigator";
import { EnrollScreen } from "../screens/auth/EnrollScreen";
import { colors } from "../components/ui";

export function RootNavigator() {
  const { phase, user } = useAuth();

  if (phase === "bootstrapping") {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} size="large" />
        <Text style={styles.brand}>EverKin</Text>
      </View>
    );
  }

  let tree: React.ReactNode;
  if (phase === "signed_out") tree = <AuthNavigator />;
  else if (phase === "needs_enroll") tree = <EnrollScreen />;
  else if (phase === "needs_profile") {
    tree = user?.role === "provider" ? <ProviderOnboardingNavigator /> : <FamilyOnboardingNavigator />;
  } else {
    tree = user?.role === "provider" ? <ProviderNavigator /> : <FamilyNavigator />;
  }

  return <NavigationContainer>{tree}</NavigationContainer>;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: colors.surface },
  brand: { fontSize: 22, fontWeight: "700", color: colors.accent },
});
