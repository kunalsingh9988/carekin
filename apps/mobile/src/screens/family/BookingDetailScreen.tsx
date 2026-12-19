import React, { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { FamilyBookingsStackParamList } from "../../navigation/types";
import * as repo from "../../api/repo";
import type { AssignedProvider, Booking, CareRecipient } from "../../api/types";
import { useFamily } from "../../hooks/useData";
import { Card, ErrorText, Loading, Notice, Row, Screen, StatusChip, colors } from "../../components/ui";
import { PrimaryButton } from "../../components/PrimaryButton";
import { bookingStatusLabel, fmtDateTime, inr } from "../../lib/format";

type Props = NativeStackScreenProps<FamilyBookingsStackParamList, "BookingDetail">;

const TONE: Record<Booking["status"], "ok" | "warn" | "danger" | "muted"> = {
  requested: "warn",
  confirmed: "ok",
  in_progress: "ok",
  completed: "muted",
  cancelled: "danger",
  disputed: "danger",
};

const ASSIGNED = ["confirmed", "in_progress", "completed", "disputed"];

export function BookingDetailScreen({ route, navigation }: Props) {
  const { id } = route.params;
  const { family } = useFamily();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [recipient, setRecipient] = useState<CareRecipient | null>(null);
  const [caretaker, setCaretaker] = useState<AssignedProvider | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const b = await repo.getBooking(id);
      setBooking(b);
      if (b && family) {
        const recipients = await repo.getCareRecipients(family.id).catch(() => []);
        setRecipient(recipients.find((r) => r.id === b.care_recipient_id) ?? null);
      }
      // The profile only resolves once the booking is actually assigned —
      // getAssignedProvider enforces that server-side too.
      if (b && ASSIGNED.includes(b.status)) {
        setCaretaker(await repo.getAssignedProvider(b.id).catch(() => null));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this booking.");
    }
  }, [id, family?.id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (!booking) {
    return (
      <Screen>
        <ErrorText>{error}</ErrorText>
        {!error && <Loading />}
      </Screen>
    );
  }

  const assigned = ASSIGNED.includes(booking.status);

  return (
    <Screen edges={[]}>
      <Card>
        <View style={styles.head}>
          <Text style={styles.title}>Visit booking</Text>
          <StatusChip label={bookingStatusLabel(booking.status)} tone={TONE[booking.status]} />
        </View>
        <Row label="For" value={recipient?.name ?? "Care recipient"} />
        <Row label="When" value={fmtDateTime(booking.scheduled_at)} />
        <Row label="Length" value={`${booking.duration_hours} hour${booking.duration_hours > 1 ? "s" : ""}`} />
        <Row label="Total" value={inr(booking.amount_paise)} />
        {!!booking.pending_scheduled_at && (
          <Notice>The caretaker is reviewing a proposed new time — your original visit stands until they accept.</Notice>
        )}
      </Card>

      {assigned ? (
        <Card style={styles.assigned}>
          <Text style={styles.sectionHead}>Your assigned caretaker</Text>
          {caretaker ? (
            <>
              <Text style={styles.caretakerName}>{caretaker.name}</Text>
              <View style={styles.metaRow}>
                {caretaker.verified && <Text style={styles.verified}>Verified</Text>}
                {caretaker.rating.count > 0 && (
                  <Text style={styles.rating}>★ {caretaker.rating.avg.toFixed(1)} ({caretaker.rating.count})</Text>
                )}
              </View>
              {!!caretaker.bio && <Text style={styles.bio}>{caretaker.bio}</Text>}
            </>
          ) : (
            <Loading />
          )}
        </Card>
      ) : (
        <Card>
          <Text style={styles.sectionHead}>Caretaker</Text>
          <Notice>
            EverKin assigns a verified caretaker — their profile unlocks here as soon as one accepts.
          </Notice>
        </Card>
      )}

      {assigned && (
        <PrimaryButton label="Open booking chat" onPress={() => navigation.navigate("Chat", { bookingId: booking.id })} />
      )}
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  title: { fontSize: 19, fontWeight: "700", color: colors.text, flex: 1 },
  assigned: { borderColor: colors.accent },
  sectionHead: { fontSize: 15, fontWeight: "700", color: colors.text },
  caretakerName: { fontSize: 18, fontWeight: "700", color: colors.text },
  metaRow: { flexDirection: "row", gap: 12, alignItems: "center" },
  verified: { color: colors.accent, fontWeight: "700", fontSize: 13 },
  rating: { color: colors.warn, fontWeight: "700", fontSize: 13 },
  bio: { fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
});
