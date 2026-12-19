import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import type { FamilyOnboardingStackParamList } from "./types";
import { FamilyOnboardingScreen } from "../screens/onboarding/FamilyOnboardingScreen";

const Stack = createNativeStackNavigator<FamilyOnboardingStackParamList>();

export function FamilyOnboardingNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerBackVisible: false }}>
      <Stack.Screen name="FamilyOnboarding" component={FamilyOnboardingScreen} options={{ title: "Your family" }} />
    </Stack.Navigator>
  );
}
