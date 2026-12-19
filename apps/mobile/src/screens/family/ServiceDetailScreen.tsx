import React from "react";
import { StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { FamilyServicesStackParamList } from "../../navigation/types";
import { getService } from "../../api/services";
import { Card, EmptyState, Notice, Screen, SectionTitle, colors } from "../../components/ui";
import { PrimaryButton } from "../../components/PrimaryButton";

type Props = NativeStackScreenProps<FamilyServicesStackParamList, "ServiceDetail">;

export function ServiceDetailScreen({ route, navigation }: Props) {
  const service = getService(route.params.slug);
  if (!service) {
    return (
      <Screen>
        <EmptyState title="Service not found" />
      </Screen>
    );
  }
  return (
    <Screen edges={[]}>
      <SectionTitle>{service.title}</SectionTitle>
      <Notice>{service.description}</Notice>
      <Card>
        <Text style={styles.head}>What's included</Text>
        {service.included.map((item) => (
          <View key={item} style={styles.bulletRow}>
            <Text style={styles.bullet}>•</Text>
            <Text style={styles.bulletText}>{item}</Text>
          </View>
        ))}
      </Card>
      <Card>
        <Text style={styles.head}>Visit lengths</Text>
        <Text style={styles.meta}>
          {service.durations.map((d) => `${d} hour${d > 1 ? "s" : ""}`).join("  ·  ")}
        </Text>
        <Text style={styles.meta}>Pricing is confirmed by EverKin before your request is sent — nothing is booked until you approve the quote.</Text>
      </Card>
      <PrimaryButton
        label="Request this service"
        onPress={() => navigation.navigate("RequestService", { slug: service.slug })}
      />
      <Notice>
        EverKin assigns the caretaker — profiles unlock only after one accepts. Requests go to verified caretakers
        within 10 km of your visit address.
      </Notice>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { fontSize: 15, fontWeight: "700", color: colors.text },
  bulletRow: { flexDirection: "row", gap: 8 },
  bullet: { color: colors.accent, fontSize: 15 },
  bulletText: { fontSize: 14, color: colors.text, flex: 1, lineHeight: 20 },
  meta: { fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
});
