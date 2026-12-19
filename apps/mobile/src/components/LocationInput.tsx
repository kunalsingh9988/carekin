import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import * as Location from "expo-location";
import { PrimaryButton } from "./PrimaryButton";
import { FormField } from "./FormField";
import { Notice, colors } from "./ui";

export interface Coords {
  latitude: number;
  longitude: number;
}

interface Props {
  label: string;
  value: Coords | null;
  onChange: (coords: Coords, addressHint?: string) => void;
  helper?: string;
}

// Device-GPS first, manual coordinate fallback — same rule as the web
// wizard's "enter coordinates" disclosure. Address text stays separate;
// coords are what the server matches on.
export function LocationInput({ label, value, onChange, helper }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [lat, setLat] = useState(value ? String(value.latitude) : "");
  const [lng, setLng] = useState(value ? String(value.longitude) : "");
  const [manual, setManual] = useState(false);

  async function useDevice() {
    setBusy(true);
    setError("");
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setError("Location permission denied — enter coordinates manually below.");
        setManual(true);
        return;
      }
      const position = await Location.getCurrentPositionAsync({});
      const coords = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      let hint: string | undefined;
      try {
        const [place] = await Location.reverseGeocodeAsync(coords);
        if (place) hint = [place.name, place.street, place.district ?? place.subregion, place.city, place.region, place.postalCode].filter(Boolean).join(", ");
      } catch {
        // reverse geocode is best-effort — coords still apply
      }
      setLat(String(coords.latitude));
      setLng(String(coords.longitude));
      onChange(coords, hint);
    } catch {
      setError("Could not get your location — enter coordinates manually below.");
      setManual(true);
    } finally {
      setBusy(false);
    }
  }

  function applyManual() {
    const latitude = Number(lat);
    const longitude = Number(lng);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      setError("Enter valid coordinates — latitude between -90 and 90, longitude between -180 and 180.");
      return;
    }
    setError("");
    onChange({ latitude, longitude });
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      {!!helper && <Notice>{helper}</Notice>}
      {value ? (
        <View style={styles.pinned}>
          <Text style={styles.pinnedText}>
            📍 {value.latitude.toFixed(5)}, {value.longitude.toFixed(5)}
          </Text>
          <Text style={styles.rechoose} onPress={() => setManual(true)}>Change</Text>
        </View>
      ) : (
        <>
          <PrimaryButton label={busy ? "Locating…" : "Use my current location"} onPress={useDevice} loading={busy} />
          <Text style={styles.manualLink} onPress={() => setManual((m) => !m)}>
            {manual ? "Hide manual coordinates" : "Enter coordinates manually"}
          </Text>
          {manual && (
            <View style={styles.manual}>
              <FormField label="Latitude" value={lat} onChangeText={setLat} keyboardType="numbers-and-punctuation" placeholder="12.9352" />
              <FormField label="Longitude" value={lng} onChangeText={setLng} keyboardType="numbers-and-punctuation" placeholder="77.6146" />
              <PrimaryButton label="Use these coordinates" onPress={applyManual} />
            </View>
          )}
        </>
      )}
      {!!error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  label: { fontSize: 15, fontWeight: "700", color: colors.text },
  pinned: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
    borderRadius: 10,
    padding: 12,
  },
  pinnedText: { fontSize: 14, fontWeight: "600", color: colors.accent },
  rechoose: { color: colors.accent, fontWeight: "700", fontSize: 14, paddingHorizontal: 6 },
  manualLink: { color: colors.accent, fontSize: 14, fontWeight: "600", paddingVertical: 4 },
  manual: { gap: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 },
  error: { color: colors.danger, fontSize: 13 },
});
