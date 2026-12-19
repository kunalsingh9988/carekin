import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { FamilyRequestsStackParamList } from "../../navigation/types";
import * as repo from "../../api/repo";
import type { ServiceRequest } from "../../api/types";
import { FormField } from "../../components/FormField";
import { PrimaryButton } from "../../components/PrimaryButton";
import { LocationInput, type Coords } from "../../components/LocationInput";
import { Card, Chip, ErrorText, Loading, Notice, Screen, SectionTitle, colors } from "../../components/ui";
import { istIso, toYYYYMMDD } from "../../lib/format";

type Props = NativeStackScreenProps<FamilyRequestsStackParamList, "RequestEdit">;

const HOURS = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
const MINUTES = [0, 30];

// Change time / address and re-offer — updates reset the request to open and
// fan out fresh offers (server re-runs the same 10 km + slot checks).
export function RequestEditScreen({ route, navigation }: Props) {
  const { id } = route.params;
  const [request, setRequest] = useState<ServiceRequest | null>(null);
  const [coords, setCoords] = useState<Coords | null>(null);
  const [address, setAddress] = useState("");
  const [dayIndex, setDayIndex] = useState(1);
  const [hour, setHour] = useState(10);
  const [minute, setMinute] = useState(0);
  const [duration, setDuration] = useState(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const days = useMemo(() => {
    const list: { key: string; label: string }[] = [];
    const today = new Date();
    for (let i = 0; i < 14; i += 1) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      list.push({
        key: toYYYYMMDD(d),
        label: i === 0 ? "Today" : i === 1 ? "Tomorrow" : d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }),
      });
    }
    return list;
  }, []);

  useEffect(() => {
    repo.getServiceRequest(id).then((r) => {
      if (!r) {
        setError("Request unavailable.");
        return;
      }
      setRequest(r);
      setAddress(r.address);
      setCoords({ latitude: r.latitude, longitude: r.longitude });
      setDuration(r.duration_hours);
      const start = new Date(r.scheduled_at);
      setHour(start.getHours());
      setMinute(start.getMinutes() >= 30 ? 30 : 0);
    }).catch((e) => setError(e instanceof Error ? e.message : "Could not load this request."));
  }, [id]);

  if (!request) {
    return (
      <Screen>
        <ErrorText>{error}</ErrorText>
        {!error && <Loading />}
      </Screen>
    );
  }

  const scheduledAt = istIso(days[dayIndex].key, hour, minute);
  const isMatched = request.status === "matched";

  async function submit() {
    if (!coords || busy) return;
    setBusy(true);
    setError("");
    try {
      const patch = isMatched
        ? { address: address.trim(), latitude: coords.latitude, longitude: coords.longitude }
        : { scheduledAt, durationHours: duration, address: address.trim(), latitude: coords.latitude, longitude: coords.longitude };
      const updated = await repo.updateServiceRequest(id, patch);
      navigation.replace("RequestDetail", { id: updated.id });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the request.");
      setBusy(false);
    }
  }

  return (
    <Screen edges={[]}>
      {isMatched ? (
        <Notice>
          This request is already matched — changing the address re-checks that your assigned caretaker still
          covers the new location. The time can't be changed here; ask in booking chat instead.
        </Notice>
      ) : (
        <>
          <SectionTitle>Day</SectionTitle>
          <View style={styles.chips}>
            {days.map((d, i) => (
              <Chip key={d.key} label={d.label} selected={dayIndex === i} onPress={() => setDayIndex(i)} />
            ))}
          </View>
          <SectionTitle>Start time</SectionTitle>
          <View style={styles.chips}>
            {HOURS.map((h) => (
              <Chip key={h} label={`${h > 12 ? h - 12 : h} ${h >= 12 ? "pm" : "am"}`} selected={hour === h} onPress={() => setHour(h)} />
            ))}
          </View>
          <View style={styles.chips}>
            {MINUTES.map((m) => (
              <Chip key={m} label={m === 0 ? "On the hour" : "Half past"} selected={minute === m} onPress={() => setMinute(m)} />
            ))}
          </View>
          <SectionTitle>Visit length</SectionTitle>
          <View style={styles.chips}>
            {[1, 2, 3, 4, 6, 8].map((d) => (
              <Chip key={d} label={`${d}h`} selected={duration === d} onPress={() => setDuration(d)} />
            ))}
          </View>
        </>
      )}
      <SectionTitle>Visit address</SectionTitle>
      <LocationInput label="Pin the address" value={coords} onChange={setCoords} />
      <FormField label="Address details" value={address} onChangeText={setAddress} multiline />
      <Card>
        <Notice>Updating re-offers the request to eligible caretakers — the same 10 km and availability rules apply.</Notice>
      </Card>
      <ErrorText>{error}</ErrorText>
      <PrimaryButton label={busy ? "Updating…" : "Update and re-offer"} onPress={submit} loading={busy} disabled={!coords || !address.trim()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
