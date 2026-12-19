import React, { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { ProviderOffersStackParamList } from "../../navigation/types";
import * as repo from "../../api/repo";
import type { ServiceOffer } from "../../api/types";
import { Card, ErrorText, Loading, Notice, Row, Screen, SectionTitle, colors } from "../../components/ui";
import { PrimaryButton } from "../../components/PrimaryButton";
import { fmtDateTime, inr, serviceLabel } from "../../lib/format";

type Props = NativeStackScreenProps<ProviderOffersStackParamList, "OfferDetail">;

// One offer — broad visit area + schedule only (household details stay
// hidden until acceptance commits the booking).
export function OfferDetailScreen({ route, navigation }: Props) {
  const { id } = route.params;
  const [offer, setOffer] = useState<ServiceOffer | null>(null);
  const [closed, setClosed] = useState("");
  const [busy, setBusy] = useState<"accept" | "decline" | null>(null);
  const [error, setError] = useState("");
  const [accepted, setAccepted] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      setOffer(await repo.getOfferForProvider(id));
    } catch (e) {
      setClosed(e instanceof Error ? e.message : "This offer has closed.");
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function act(action: "accept" | "decline") {
    if (busy) return;
    setBusy(action);
    setError("");
    try {
      if (action === "accept") {
        await repo.acceptOffer(id);
        setAccepted(true);
      } else {
        await repo.declineOffer(id);
        navigation.goBack();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not respond.");
    } finally {
      setBusy(null);
    }
  }

  if (closed) {
    return (
      <Screen>
        <EmptyStateCompat title="This offer has closed" body={closed} />
      </Screen>
    );
  }
  if (!offer) return <Loading />;

  return (
    <Screen edges={[]}>
      <SectionTitle>{serviceLabel(offer.service ?? "caregiver")} request</SectionTitle>
      <Card>
        <Row label="Area" value={offer.area ?? "Nearby"} />
        <Row label="When" value={offer.scheduled_at ? fmtDateTime(offer.scheduled_at) : "—"} />
        <Row label="Length" value={`${offer.duration_hours ?? "?"} hour${(offer.duration_hours ?? 0) > 1 ? "s" : ""}`} />
        <Row label="For" value={`${offer.recipient_type === "child" ? "Child" : "Elder"}${offer.recipient_name ? ` · ${offer.recipient_name}` : ""}`} />
        <Row label="You earn" value={inr(offer.earnings_paise ?? 0)} />
        {!!offer.expires_at && <Row label="Respond by" value={fmtDateTime(offer.expires_at)} />}
      </Card>
      <Notice>
        Accepting assigns you to this visit and confirms the booking — the exact address and family details unlock
        then. If another caretaker accepts first, this offer closes.
      </Notice>
      {accepted ? (
        <Card style={styles.accepted}>
          <Text style={styles.acceptedTitle}>Visit confirmed</Text>
          <Notice>It's under My visits — open it for the full address and family chat.</Notice>
        </Card>
      ) : (
        <>
          <ErrorText>{error}</ErrorText>
          <View style={styles.actions}>
            <View style={styles.action}>
              <PrimaryButton label={busy === "decline" ? "Declining…" : "Decline"} variant="danger" onPress={() => act("decline")} loading={busy === "decline"} />
            </View>
            <View style={styles.action}>
              <PrimaryButton label={busy === "accept" ? "Accepting…" : "Accept visit"} onPress={() => act("accept")} loading={busy === "accept"} />
            </View>
          </View>
        </>
      )}
    </Screen>
  );
}

function EmptyStateCompat({ title, body }: { title: string; body?: string }) {
  return (
    <View style={styles.closed}>
      <Text style={styles.closedTitle}>{title}</Text>
      {!!body && <Notice>{body}</Notice>}
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: "row", gap: 10 },
  action: { flex: 1 },
  accepted: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  acceptedTitle: { fontSize: 17, fontWeight: "700", color: colors.accent },
  closed: { alignItems: "center", paddingVertical: 48, gap: 8 },
  closedTitle: { fontSize: 17, fontWeight: "600", color: colors.text },
});
