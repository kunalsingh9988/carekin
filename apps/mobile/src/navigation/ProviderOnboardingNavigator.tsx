import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import type { ProviderOnboardingStackParamList } from "./types";
import { ProviderOnboardingScreen } from "../screens/onboarding/ProviderOnboardingScreen";

const Stack = createNativeStackNavigator<ProviderOnboardingStackParamList>();

export function ProviderOnboardingNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerBackVisible: false }}>
      <Stack.Screen name="ProviderOnboarding" component={ProviderOnboardingScreen} options={{ title: "Provide care" }} />
    </Stack.Navigator>
  );
}
