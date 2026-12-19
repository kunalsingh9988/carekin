import React, { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { ProviderOffersStackParamList } from "../../navigation/types";
import * as repo from "../../api/repo";
import type { ServiceOffer } from "../../api/types";
import { useProvider } from "../../hooks/useData";
import { Card, EmptyState, ErrorText, ListItem, Loading, Notice, Screen, StatusChip } from "../../components/ui";
import { fmtDateTime, inr, serviceLabel } from "../../lib/format";

type Props = NativeStackScreenProps<ProviderOffersStackParamList, "Offers">;

// Open care requests scoped to this caretaker — the inbox of the matching
// funnel. Accepting assigns the caretaker and confirms the booking.
export function OffersScreen({ navigation }: Props) {
  const { provider, loading: providerLoading } = useProvider();
  const [offers, setOffers] = useState<ServiceOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!provider) {
      setLoading(false);
      return;
    }
    setError("");
    try {
      setOffers(await repo.listOffersForProvider(provider.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load offers.");
    } finally {
      setLoading(false);
    }
  }, [provider?.id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (providerLoading || loading) return <Loading />;
  if (!provider) return <EmptyState title="Provider profile unavailable" />;
  if (provider.verification_status !== "approved") {
    return (
      <Screen edges={[]}>
        <Card>
          <StatusChip label={provider.verification_status === "pending" ? "Under review" : "Not approved"} tone={provider.verification_status === "pending" ? "warn" : "danger"} />
          <Notice>
            {provider.verification_status === "pending"
              ? "Your application is being verified. Care requests will appear here once you're approved."
              : "Your application wasn't approved. Contact support for next steps."}
          </Notice>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen edges={[]}>
      <ErrorText>{error}</ErrorText>
      {!offers.length && !error && (
        <EmptyState title="No open requests" body="Care requests within 10 km that match your service and availability appear here." />
      )}
      {offers.map((o) => (
        <ListItem
          key={o.id}
          title={serviceLabel(o.service ?? "caregiver")}
          subtitle={`${o.area ?? "Nearby"} · ${o.scheduled_at ? fmtDateTime(o.scheduled_at) : ""} · ${o.duration_hours ?? "?"}h · earn ${inr(o.earnings_paise ?? 0)}`}
          right={<StatusChip label="Open" tone="warn" />}
          onPress={() => navigation.navigate("OfferDetail", { id: o.id })}
        />
      ))}
    </Screen>
  );
}
