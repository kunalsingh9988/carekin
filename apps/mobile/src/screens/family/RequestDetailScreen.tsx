import React, { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type { FamilyRequestsStackParamList, FamilyTabParamList } from "../../navigation/types";
import * as repo from "../../api/repo";
import type { ServiceRequest } from "../../api/types";
import { Card, ErrorText, Loading, Notice, Row, Screen, SectionTitle, StatusChip, colors } from "../../components/ui";
import { PrimaryButton } from "../../components/PrimaryButton";
import { fmtDateTime, inr, requestStatusLabel, serviceLabel } from "../../lib/format";

type Props = NativeStackScreenProps<FamilyRequestsStackParamList, "RequestDetail">;

const TONE: Record<ServiceRequest["status"], "ok" | "warn" | "danger" | "muted"> = {
  open: "warn",
  matched: "ok",
  unavailable: "danger",
  expired: "danger",
  withdrawn: "muted",
};

const BODY: Partial<Record<ServiceRequest["status"], string>> = {
  open: "Verified caretakers near your visit address are reviewing it now. The first acceptance confirms your booking.",
  unavailable: "Your recipient and service are kept — pick a new time or update the visit address and we'll offer it again.",
  expired: "No caretaker responded before the deadline. Adjust the time or address to offer it again.",
  withdrawn: "No booking was created.",
  matched: "A caretaker accepted — your booking is confirmed. Their profile is now visible on the booking.",
};

export function RequestDetailScreen({ route, navigation }: Props) {
  const { id } = route.params;
  const [request, setRequest] = useState<ServiceRequest | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const r = await repo.getServiceRequest(id);
      setRequest(r);
      return r;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this request.");
      return null;
    }
  }, [id]);

  // Poll while the request is open so the family sees finding → matched /
  // unavailable / expired without a manual refresh.
  useEffect(() => {
    void load();
    timer.current = setInterval(async () => {
      const r = await load();
      if (r && r.status !== "open" && timer.current) clearInterval(timer.current);
    }, 8000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [load]);

  if (!request) {
    return (
      <Screen>
        <ErrorText>{error}</ErrorText>
        {!error && <Loading />}
      </Screen>
    );
  }

  const editable = request.status === "open" || request.status === "unavailable" || request.status === "expired";

  async function withdraw() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      setRequest(await repo.withdrawServiceRequest(id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not withdraw.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen edges={[]}>
      <Card>
        <View style={styles.head}>
          <Text style={styles.title}>{serviceLabel(request.service)}</Text>
          <StatusChip label={requestStatusLabel(request.status)} tone={TONE[request.status]} />
        </View>
        {!!BODY[request.status] && <Notice>{BODY[request.status]}</Notice>}
      </Card>
      <Card>
        <Row label="When" value={fmtDateTime(request.scheduled_at)} />
        <Row label="Length" value={`${request.duration_hours} hour${request.duration_hours > 1 ? "s" : ""}`} />
        <Row label="Address" value={request.address} />
        <Row label="Total" value={inr(request.amount_paise)} />
        {request.status === "open" && typeof request.open_offers === "number" && (
          <Row label="Caretakers notified" value={String(request.open_offers)} />
        )}
      </Card>
      <ErrorText>{error}</ErrorText>

      {request.status === "matched" && request.booking_id && (
        <PrimaryButton
          label="View booking & assigned caretaker"
          onPress={() =>
            navigation.getParent<BottomTabNavigationProp<FamilyTabParamList>>()?.navigate("BookingsTab", {
              screen: "BookingDetail",
              params: { id: request.booking_id! },
            })
          }
        />
      )}
      {editable && (
        <>
          <PrimaryButton
            label={request.status === "open" ? "Change time or address" : "Change time and try again"}
            onPress={() => navigation.navigate("RequestEdit", { id: request.id })}
          />
          <PrimaryButton variant="danger" label={busy ? "Withdrawing…" : "Withdraw request"} onPress={withdraw} loading={busy} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  title: { fontSize: 19, fontWeight: "700", color: colors.text, flex: 1 },
});
