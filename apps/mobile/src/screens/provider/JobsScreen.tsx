import React, { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { ProviderJobsStackParamList } from "../../navigation/types";
import * as repo from "../../api/repo";
import type { Booking } from "../../api/types";
import { useProvider } from "../../hooks/useData";
import { EmptyState, ErrorText, ListItem, Loading, Screen, StatusChip } from "../../components/ui";
import { bookingStatusLabel, fmtDateTime } from "../../lib/format";

type Props = NativeStackScreenProps<ProviderJobsStackParamList, "Jobs">;

const TONE: Record<Booking["status"], "ok" | "warn" | "danger" | "muted"> = {
  requested: "warn",
  confirmed: "ok",
  in_progress: "ok",
  completed: "muted",
  cancelled: "danger",
  disputed: "danger",
};

export function JobsScreen({ navigation }: Props) {
  const { provider } = useProvider();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!provider) {
      setLoading(false);
      return;
    }
    setError("");
    try {
      setBookings(await repo.listBookingsForProvider(provider.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load visits.");
    } finally {
      setLoading(false);
    }
  }, [provider?.id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (loading) return <Loading />;
  const upcoming = bookings.filter((b) => ["requested", "confirmed", "in_progress"].includes(b.status));
  const past = bookings.filter((b) => !upcoming.includes(b));

  return (
    <Screen edges={[]}>
      <ErrorText>{error}</ErrorText>
      {!bookings.length && !error && (
        <EmptyState title="No visits yet" body="Accepted requests appear here as upcoming visits." />
      )}
      {upcoming.map((b) => (
        <ListItem
          key={b.id}
          title="Visit"
          subtitle={`${fmtDateTime(b.scheduled_at)} · ${b.duration_hours}h${b.pending_scheduled_at ? " · new time proposed" : ""}`}
          right={<StatusChip label={b.pending_scheduled_at ? "Time proposal" : bookingStatusLabel(b.status)} tone={b.pending_scheduled_at ? "warn" : TONE[b.status]} />}
          onPress={() => navigation.navigate("JobDetail", { id: b.id })}
        />
      ))}
      {past.map((b) => (
        <ListItem
          key={b.id}
          title="Past visit"
          subtitle={`${fmtDateTime(b.scheduled_at)} · ${b.duration_hours}h`}
          right={<StatusChip label={bookingStatusLabel(b.status)} tone={TONE[b.status]} />}
          onPress={() => navigation.navigate("JobDetail", { id: b.id })}
        />
      ))}
    </Screen>
  );
}
