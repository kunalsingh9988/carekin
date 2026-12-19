import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useAuth } from "../../auth/AuthContext";
import * as repo from "../../api/repo";
import { FormField } from "../../components/FormField";
import { PrimaryButton } from "../../components/PrimaryButton";
import { LocationInput, type Coords } from "../../components/LocationInput";
import { Chip, ErrorText, Notice, Screen, SectionTitle, colors } from "../../components/ui";
import type { ProviderType } from "../../api/types";

const RADII = [5, 10, 15, 20];

// Caretaker application — creates the pending provider profile. Offers only
// arrive after the verification review approves the account (server-enforced).
export function ProviderOnboardingScreen() {
  const { user, completeProfile } = useAuth();
  const [type, setType] = useState<ProviderType>("caregiver");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [bio, setBio] = useState("");
  const [radius, setRadius] = useState(10);
  const [coords, setCoords] = useState<Coords | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!user || !coords || !name.trim() || !phone.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      await repo.createProviderProfile(user.id, {
        type,
        name: name.trim(),
        phone: phone.trim(),
        bio: bio.trim() || undefined,
        serviceRadiusKm: radius,
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
      await completeProfile();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not submit your application.");
      setBusy(false);
    }
  }

  return (
    <Screen edges={["top", "bottom"]}>
      <SectionTitle>Apply to provide care</SectionTitle>
      <Notice>
        You'll appear for care requests within 10 km of your location once your verification is approved. Documents
        are added from the provider section after this step.
      </Notice>

      <View style={styles.group}>
        <Text style={styles.label}>Service you provide</Text>
        <View style={styles.chips}>
          <Chip label="Elder care" selected={type === "caregiver"} onPress={() => setType("caregiver")} />
          <Chip label="Babysitting" selected={type === "babysitter"} onPress={() => setType("babysitter")} />
        </View>
      </View>

      <FormField label="Full name" value={name} onChangeText={setName} autoCapitalize="words" />
      <FormField label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+91 …" />
      <FormField label="About you (optional)" value={bio} onChangeText={setBio} multiline placeholder="Experience, languages, certifications…" />

      <View style={styles.group}>
        <Text style={styles.label}>How far can you travel?</Text>
        <View style={styles.chips}>
          {RADII.map((r) => (
            <Chip key={r} label={`${r} km`} selected={radius === r} onPress={() => setRadius(r)} />
          ))}
        </View>
      </View>

      <LocationInput
        label="Your service location"
        value={coords}
        onChange={setCoords}
        helper="Where you start from — requests are matched within 10 km of the visit address."
      />

      <ErrorText>{error}</ErrorText>
      <PrimaryButton
        label={busy ? "Submitting…" : "Submit application"}
        onPress={submit}
        disabled={!name.trim() || !phone.trim() || !coords}
        loading={busy}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  label: { fontSize: 15, fontWeight: "700", color: colors.text },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
