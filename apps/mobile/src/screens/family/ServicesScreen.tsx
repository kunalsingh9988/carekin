import React from "react";
import { StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { FamilyServicesStackParamList } from "../../navigation/types";
import { SERVICES } from "../../api/services";
import { Card, Notice, Screen, SectionTitle, colors } from "../../components/ui";
import { PrimaryButton } from "../../components/PrimaryButton";

type Props = NativeStackScreenProps<FamilyServicesStackParamList, "Services">;

// Service catalogue — the "find care" entry point. Families choose a
// service, never a caretaker; assignment happens after the request.
export function ServicesScreen({ navigation }: Props) {
  return (
    <Screen edges={[]}>
      <Notice>
        Tell us the service and the visit — EverKin offers it to verified caretakers nearby and the first acceptance
        confirms your booking.
      </Notice>
      {SERVICES.map((service) => (
        <Card key={service.slug}>
          <View style={styles.cardHead}>
            <Text style={styles.title}>{service.title}</Text>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{service.recipientType === "elder" ? "Elders" : "Children"}</Text>
            </View>
          </View>
          <Text style={styles.desc} numberOfLines={3}>
            {service.description}
          </Text>
          <View style={styles.actions}>
            <Text
              style={styles.link}
              onPress={() => navigation.navigate("ServiceDetail", { slug: service.slug })}
            >
              Details
            </Text>
            <View style={styles.cta}>
              <PrimaryButton
                label="Request this service"
                onPress={() => navigation.navigate("RequestService", { slug: service.slug })}
              />
            </View>
          </View>
        </Card>
      ))}
      <SectionTitle>How matching works</SectionTitle>
      <Notice>
        We offer your request to verified caretakers who provide this service, are free for the whole visit and are
        within 10 km of the visit address. Only after a caretaker accepts do you see their profile.
      </Notice>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  title: { fontSize: 19, fontWeight: "700", color: colors.text, flex: 1 },
  badge: { backgroundColor: colors.accentSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { color: colors.accent, fontSize: 12, fontWeight: "700" },
  desc: { fontSize: 14, color: colors.textSecondary, lineHeight: 21 },
  actions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  link: { color: colors.accent, fontWeight: "700", fontSize: 14, paddingVertical: 8 },
  cta: { flex: 1, maxWidth: 220 },
});
