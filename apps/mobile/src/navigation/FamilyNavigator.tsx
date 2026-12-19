import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Text } from "react-native";
import type {
  FamilyBookingsStackParamList,
  FamilyRequestsStackParamList,
  FamilyServicesStackParamList,
  FamilyTabParamList,
} from "./types";
import { ServicesScreen } from "../screens/family/ServicesScreen";
import { ServiceDetailScreen } from "../screens/family/ServiceDetailScreen";
import { RequestServiceScreen } from "../screens/family/RequestServiceScreen";
import { RequestsScreen } from "../screens/family/RequestsScreen";
import { RequestDetailScreen } from "../screens/family/RequestDetailScreen";
import { RequestEditScreen } from "../screens/family/RequestEditScreen";
import { BookingsScreen } from "../screens/family/BookingsScreen";
import { BookingDetailScreen } from "../screens/family/BookingDetailScreen";
import { ChatScreen } from "../screens/family/ChatScreen";
import { AccountScreen } from "../screens/shared/AccountScreen";
import { colors } from "../components/ui";

const ServicesStack = createNativeStackNavigator<FamilyServicesStackParamList>();
const RequestsStack = createNativeStackNavigator<FamilyRequestsStackParamList>();
const BookingsStack = createNativeStackNavigator<FamilyBookingsStackParamList>();
const Tab = createBottomTabNavigator<FamilyTabParamList>();

function ServicesStackScreen() {
  return (
    <ServicesStack.Navigator>
      <ServicesStack.Screen name="Services" component={ServicesScreen} options={{ title: "Find care" }} />
      <ServicesStack.Screen name="ServiceDetail" component={ServiceDetailScreen} options={{ title: "Service" }} />
      <ServicesStack.Screen name="RequestService" component={RequestServiceScreen} options={{ title: "Request service" }} />
    </ServicesStack.Navigator>
  );
}

function RequestsStackScreen() {
  return (
    <RequestsStack.Navigator>
      <RequestsStack.Screen name="Requests" component={RequestsScreen} options={{ title: "My requests" }} />
      <RequestsStack.Screen name="RequestDetail" component={RequestDetailScreen} options={{ title: "Request" }} />
      <RequestsStack.Screen name="RequestEdit" component={RequestEditScreen} options={{ title: "Change request" }} />
    </RequestsStack.Navigator>
  );
}

function BookingsStackScreen() {
  return (
    <BookingsStack.Navigator>
      <BookingsStack.Screen name="Bookings" component={BookingsScreen} options={{ title: "My bookings" }} />
      <BookingsStack.Screen name="BookingDetail" component={BookingDetailScreen} options={{ title: "Booking" }} />
      <BookingsStack.Screen name="Chat" component={ChatScreen} options={{ title: "Chat" }} />
    </BookingsStack.Navigator>
  );
}

const ICONS: Record<keyof FamilyTabParamList, string> = {
  FindCare: "⌂",
  RequestsTab: "◷",
  BookingsTab: "✓",
  Account: "●",
};

export function FamilyNavigator() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textSecondary,
        headerShown: false,
        tabBarIcon: ({ color }) => <Text style={{ fontSize: 20, color }}>{ICONS[route.name]}</Text>,
      })}
    >
      <Tab.Screen name="FindCare" component={ServicesStackScreen} options={{ title: "Find care" }} />
      <Tab.Screen name="RequestsTab" component={RequestsStackScreen} options={{ title: "Requests" }} />
      <Tab.Screen name="BookingsTab" component={BookingsStackScreen} options={{ title: "Bookings" }} />
      <Tab.Screen name="Account" component={AccountScreen} options={{ title: "Account", headerShown: true }} />
    </Tab.Navigator>
  );
}
