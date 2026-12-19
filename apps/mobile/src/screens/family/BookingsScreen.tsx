import React, { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { FamilyBookingsStackParamList } from "../../navigation/types";
import * as repo from "../../api/repo";
import type { Booking } from "../../api/types";
import { useFamily } from "../../hooks/useData";
import { EmptyState, ErrorText, ListItem, Loading, Screen, StatusChip } from "../../components/ui";
import { bookingStatusLabel, fmtDateTime } from "../../lib/format";

type Props = NativeStackScreenProps<FamilyBookingsStackParamList, "Bookings">;

const TONE: Record<Booking["status"], "ok" | "warn" | "danger" | "muted"> = {
  requested: "warn",
  confirmed: "ok",
  in_progress: "ok",
  completed: "muted",
  cancelled: "danger",
  disputed: "danger",
};

export function BookingsScreen({ navigation }: Props) {
  const { family } = useFamily();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!family) return;
    setError("");
    try {
      setBookings(await repo.listBookingsForFamily(family.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load bookings.");
    } finally {
      setLoading(false);
    }
  }, [family?.id]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load]),
  );

  if (loading) return <Loading />;
  const upcoming = bookings.filter((b) => ["requested", "confirmed", "in_progress"].includes(b.status));
  const past = bookings.filter((b) => !upcoming.includes(b));

  return (
    <Screen edges={[]}>
      <ErrorText>{error}</ErrorText>
      {!bookings.length && !error && <EmptyState title="No bookings yet" body="Confirmed visits appear here after a caretaker accepts your request." />}
      {upcoming.map((b) => (
        <ListItem
          key={b.id}
          title={b.status === "requested" ? "Awaiting assignment" : "Visit"}
          subtitle={`${fmtDateTime(b.scheduled_at)} · ${b.duration_hours}h`}
          right={<StatusChip label={bookingStatusLabel(b.status)} tone={TONE[b.status]} />}
          onPress={() => navigation.navigate("BookingDetail", { id: b.id })}
        />
      ))}
      {past.map((b) => (
        <ListItem
          key={b.id}
          title="Past visit"
          subtitle={`${fmtDateTime(b.scheduled_at)} · ${b.duration_hours}h`}
          right={<StatusChip label={bookingStatusLabel(b.status)} tone={TONE[b.status]} />}
          onPress={() => navigation.navigate("BookingDetail", { id: b.id })}
        />
      ))}
    </Screen>
  );
}
