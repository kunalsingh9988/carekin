import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Text } from "react-native";
import type { ProviderJobsStackParamList, ProviderOffersStackParamList, ProviderTabParamList } from "./types";
import { OffersScreen } from "../screens/provider/OffersScreen";
import { OfferDetailScreen } from "../screens/provider/OfferDetailScreen";
import { JobsScreen } from "../screens/provider/JobsScreen";
import { JobDetailScreen } from "../screens/provider/JobDetailScreen";
import { ChatScreen } from "../screens/family/ChatScreen";
import { AccountScreen } from "../screens/shared/AccountScreen";
import { colors } from "../components/ui";

const OffersStack = createNativeStackNavigator<ProviderOffersStackParamList>();
const JobsStack = createNativeStackNavigator<ProviderJobsStackParamList>();
const Tab = createBottomTabNavigator<ProviderTabParamList>();

function OffersStackScreen() {
  return (
    <OffersStack.Navigator>
      <OffersStack.Screen name="Offers" component={OffersScreen} options={{ title: "Care requests" }} />
      <OffersStack.Screen name="OfferDetail" component={OfferDetailScreen} options={{ title: "Request" }} />
    </OffersStack.Navigator>
  );
}

function JobsStackScreen() {
  return (
    <JobsStack.Navigator>
      <JobsStack.Screen name="Jobs" component={JobsScreen} options={{ title: "My visits" }} />
      <JobsStack.Screen name="JobDetail" component={JobDetailScreen} options={{ title: "Visit" }} />
      <JobsStack.Screen name="Chat" component={ChatScreen} options={{ title: "Chat" }} />
    </JobsStack.Navigator>
  );
}

const ICONS: Record<keyof ProviderTabParamList, string> = {
  OffersTab: "✉",
  JobsTab: "✓",
  Account: "●",
};

export function ProviderNavigator() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textSecondary,
        headerShown: false,
        tabBarIcon: ({ color }) => <Text style={{ fontSize: 20, color }}>{ICONS[route.name]}</Text>,
      })}
    >
      <Tab.Screen name="OffersTab" component={OffersStackScreen} options={{ title: "Offers" }} />
      <Tab.Screen name="JobsTab" component={JobsStackScreen} options={{ title: "Visits" }} />
      <Tab.Screen name="Account" component={AccountScreen} options={{ title: "Account", headerShown: true }} />
    </Tab.Navigator>
  );
}
