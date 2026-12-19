import React, { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { FamilyRequestsStackParamList } from "../../navigation/types";
import * as repo from "../../api/repo";
import type { ServiceRequest } from "../../api/types";
import { useFamily } from "../../hooks/useData";
import { EmptyState, ErrorText, ListItem, Loading, Screen, StatusChip } from "../../components/ui";
import { fmtDateTime, requestStatusLabel, serviceLabel } from "../../lib/format";

type Props = NativeStackScreenProps<FamilyRequestsStackParamList, "Requests">;

function tone(status: ServiceRequest["status"]) {
  return status === "open" ? "warn" : status === "matched" ? "ok" : status === "unavailable" || status === "expired" ? "danger" : "muted";
}

export function RequestsScreen({ navigation }: Props) {
  const { family } = useFamily();
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!family) return;
    setError("");
    try {
      setRequests(await repo.listServiceRequestsForFamily(family.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load requests.");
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
  return (
    <Screen edges={[]}>
      <ErrorText>{error}</ErrorText>
      {!requests.length && !error && (
        <EmptyState title="No requests yet" body="Choose a service under Find care — we'll match you with a verified caretaker within 10 km." />
      )}
      {requests.map((r) => (
        <ListItem
          key={r.id}
          title={serviceLabel(r.service)}
          subtitle={`${fmtDateTime(r.scheduled_at)} · ${r.duration_hours}h`}
          right={<StatusChip label={requestStatusLabel(r.status)} tone={tone(r.status)} />}
          onPress={() => navigation.navigate("RequestDetail", { id: r.id })}
        />
      ))}
    </Screen>
  );
}
