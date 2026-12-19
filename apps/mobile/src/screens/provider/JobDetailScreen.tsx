import React, { useCallback, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { ProviderJobsStackParamList } from "../../navigation/types";
import { useAuth } from "../../auth/AuthContext";
import * as repo from "../../api/repo";
import type { Booking } from "../../api/types";
import { Card, ErrorText, Loading, Notice, Row, Screen, StatusChip, colors } from "../../components/ui";
import { PrimaryButton } from "../../components/PrimaryButton";
import { bookingStatusLabel, fmtDateTime, inr } from "../../lib/format";

type Props = NativeStackScreenProps<ProviderJobsStackParamList, "JobDetail">;

const TONE: Record<Booking["status"], "ok" | "warn" | "danger" | "muted"> = {
  requested: "warn",
  confirmed: "ok",
  in_progress: "ok",
  completed: "muted",
  cancelled: "danger",
  disputed: "danger",
};

export function JobDetailScreen({ route, navigation }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      setBooking(await repo.getBooking(id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this visit.");
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function act(action: "accept" | "decline" | "cancel", confirm?: { title: string; body: string }) {
    if (!user || busy) return;
    const run = async () => {
      setBusy(true);
      setError("");
      try {
        setBooking(await repo.performBookingAction(user, id, action));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Action failed.");
      } finally {
        setBusy(false);
      }
    };
    if (confirm) {
      Alert.alert(confirm.title, confirm.body, [
        { text: "Keep visit", style: "cancel" },
        { text: "Confirm", style: "destructive", onPress: () => void run() },
      ]);
    } else {
      await run();
    }
  }

  if (!booking) {
    return (
      <Screen>
        <ErrorText>{error}</ErrorText>
        {!error && <Loading />}
      </Screen>
    );
  }

  const earnings = booking.amount_paise - booking.commission_paise;

  return (
    <Screen edges={[]}>
      <Card>
        <View style={styles.head}>
          <Text style={styles.title}>Visit</Text>
          <StatusChip label={bookingStatusLabel(booking.status)} tone={TONE[booking.status]} />
        </View>
        <Row label="When" value={fmtDateTime(booking.scheduled_at)} />
        <Row label="Length" value={`${booking.duration_hours} hour${booking.duration_hours > 1 ? "s" : ""}`} />
        <Row label="You earn" value={inr(earnings)} />
      </Card>

      {!!booking.pending_scheduled_at && booking.status === "confirmed" && (
        <Card style={styles.proposal}>
          <Text style={styles.proposalTitle}>New time proposed</Text>
          <Notice>The family asked to move this visit to {fmtDateTime(booking.pending_scheduled_at)}. Accepting applies it; declining keeps the original time.</Notice>
          <View style={styles.actions}>
            <View style={styles.action}>
              <PrimaryButton label="Decline" variant="danger" onPress={() => act("decline")} loading={busy} />
            </View>
            <View style={styles.action}>
              <PrimaryButton label="Accept new time" onPress={() => act("accept")} loading={busy} />
            </View>
          </View>
        </Card>
      )}

      {booking.status === "requested" && (
        <>
          <Notice>Respond to this booking request — accepting confirms the visit.</Notice>
          <View style={styles.actions}>
            <View style={styles.action}>
              <PrimaryButton label="Decline" variant="danger" onPress={() => act("decline")} loading={busy} />
            </View>
            <View style={styles.action}>
              <PrimaryButton label="Accept" onPress={() => act("accept")} loading={busy} />
            </View>
          </View>
        </>
      )}

      {(booking.status === "confirmed" || booking.status === "in_progress") && (
        <PrimaryButton label="Open booking chat" onPress={() => navigation.navigate("Chat", { bookingId: booking.id })} />
      )}

      {booking.status === "confirmed" && (
        <PrimaryButton
          variant="danger"
          label="Cancel this visit"
          onPress={() =>
            act("cancel", {
              title: "Cancel visit?",
              body: "The family is notified and their request can be matched to another caretaker.",
            })
          }
          loading={busy}
        />
      )}
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  title: { fontSize: 19, fontWeight: "700", color: colors.text, flex: 1 },
  proposal: { borderColor: colors.warn, backgroundColor: "#fdf6ea" },
  proposalTitle: { fontSize: 16, fontWeight: "700", color: colors.warn },
  actions: { flexDirection: "row", gap: 10 },
  action: { flex: 1 },
});
