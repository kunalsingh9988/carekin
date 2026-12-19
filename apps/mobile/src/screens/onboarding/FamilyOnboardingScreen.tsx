import React, { useState } from "react";
import { Text } from "react-native";
import { useAuth } from "../../auth/AuthContext";
import * as repo from "../../api/repo";
import { FormField } from "../../components/FormField";
import { PrimaryButton } from "../../components/PrimaryButton";
import { LocationInput, type Coords } from "../../components/LocationInput";
import { ErrorText, Notice, Screen, SectionTitle } from "../../components/ui";

// First-run family profile — the household defaults requests fall back to.
export function FamilyOnboardingScreen() {
  const { user, completeProfile } = useAuth();
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [coords, setCoords] = useState<Coords | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!user || !coords || !name.trim() || !address.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      await repo.saveFamilyProfile(user.id, {
        name: name.trim(),
        address: address.trim(),
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
      await completeProfile();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save your family profile.");
      setBusy(false);
    }
  }

  return (
    <Screen edges={["top", "bottom"]}>
      <SectionTitle>Tell us about your family</SectionTitle>
      <Notice>
        This is your household contact — the name caretakers see after a booking is confirmed. You can add care
        recipients and book visits at other addresses later.
      </Notice>
      <FormField label="Family name" value={name} onChangeText={setName} placeholder="e.g. The Sharma family" autoCapitalize="words" />
      <FormField
        label="Home address"
        value={address}
        onChangeText={setAddress}
        placeholder="Flat, street, area, city"
        multiline
      />
      <LocationInput
        label="Pin this address"
        value={coords}
        onChange={(c, hint) => {
          setCoords(c);
          if (hint && !address.trim()) setAddress(hint);
        }}
        helper="Used to match caretakers near you — the exact pin stays private until a visit is confirmed."
      />
      <ErrorText>{error}</ErrorText>
      <PrimaryButton label={busy ? "Saving…" : "Continue"} onPress={submit} disabled={!name.trim() || !address.trim() || !coords} loading={busy} />
      <Text />
    </Screen>
  );
}
