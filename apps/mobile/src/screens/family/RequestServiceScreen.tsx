import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { FamilyServicesStackParamList } from "../../navigation/types";
import type { FamilyTabParamList } from "../../navigation/types";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { useAuth } from "../../auth/AuthContext";
import * as repo from "../../api/repo";
import { getService } from "../../api/services";
import { useFamily } from "../../hooks/useData";
import type { CareRecipient, CoverageCheck, ServiceQuote } from "../../api/types";
import { FormField } from "../../components/FormField";
import { PrimaryButton } from "../../components/PrimaryButton";
import { LocationInput, type Coords } from "../../components/LocationInput";
import { Card, Chip, ErrorText, Loading, Notice, Row, Screen, SectionTitle, StatusChip, colors } from "../../components/ui";
import { fmtDateTime, inr, istIso, toYYYYMMDD } from "../../lib/format";

type Props = NativeStackScreenProps<FamilyServicesStackParamList, "RequestService">;
type Step = "details" | "recipient" | "review";

const HOURS = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
const MINUTES = [0, 30];

// Request wizard — mirrors the web /request/[slug] funnel:
//   details → recipient (+guardian consent for children) → server quote → submit.
// The family never picks a caretaker; matching runs on the server.
export function RequestServiceScreen({ route, navigation }: Props) {
  const service = getService(route.params.slug);
  const { user } = useAuth();
  const { family, loading: familyLoading } = useFamily();

  const [step, setStep] = useState<Step>("details");
  // details
  const [coords, setCoords] = useState<Coords | null>(null);
  const [address, setAddress] = useState("");
  const [coverage, setCoverage] = useState<CoverageCheck | null>(null);
  const [coverageLoading, setCoverageLoading] = useState(false);
  const [dayIndex, setDayIndex] = useState(1);
  const [hour, setHour] = useState(10);
  const [minute, setMinute] = useState(0);
  const [duration, setDuration] = useState(2);
  // recipient
  const [recipients, setRecipients] = useState<CareRecipient[]>([]);
  const [recipientId, setRecipientId] = useState<string | null>(route.params.recipientId ?? null);
  const [addingNew, setAddingNew] = useState(false);
  const [newName, setNewName] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [consentChecked, setConsentChecked] = useState(false);
  // review
  const [quote, setQuote] = useState<ServiceQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);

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
  const scheduledAt = istIso(days[dayIndex].key, hour, minute);
  const isChild = service?.recipientType === "child";

  useEffect(() => {
    if (!family) return;
    repo.getCareRecipients(family.id).then((list) => {
      const matching = list.filter((r) => r.type === service?.recipientType);
      setRecipients(matching);
      if (route.params.recipientId && matching.some((r) => r.id === route.params.recipientId)) {
        setRecipientId(route.params.recipientId);
        setStep("review");
      }
    }).catch(() => {});
  }, [family?.id]);

  // Coverage probe — tells the family whether service reaches the pinned
  // location. Open everywhere while coverage_open_everywhere ships 'true';
  // a failed probe stays advisory since matching re-checks server-side.
  useEffect(() => {
    if (!coords) { setCoverage(null); return; }
    let active = true;
    setCoverageLoading(true);
    repo.checkCoverage(coords.latitude, coords.longitude)
      .then((r) => { if (active) setCoverage(r); })
      .catch(() => { if (active) setCoverage(null); })
      .finally(() => { if (active) setCoverageLoading(false); });
    return () => { active = false; };
  }, [coords]);

  useEffect(() => {
    if (step !== "review" || !service) return;
    setQuoteLoading(true);
    repo.getQuote(service.type, duration)
      .then(setQuote)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the price."))
      .finally(() => setQuoteLoading(false));
  }, [step, duration]);

  if (!service) {
    return (
      <Screen>
        <Notice>Unknown service.</Notice>
      </Screen>
    );
  }
  if (familyLoading) return <Loading />;

  async function nextFromDetails() {
    setError("");
    if (!coords) { setError("Pin the visit address to continue."); return; }
    if (!address.trim()) { setError("Describe the visit address — flat, street, landmark."); return; }
    if (Date.parse(scheduledAt) <= Date.now()) { setError("Choose a future time."); return; }
    if (coverageLoading) { setError("Still checking coverage for this location."); return; }
    if (coverage?.available === false) { setError("Service isn't available at this location yet — try a different address."); return; }
    setStep("recipient");
  }

  async function nextFromRecipient() {
    setError("");
    if (!family) { setError("Family profile unavailable."); return; }
    try {
      if (addingNew) {
        if (!newName.trim()) { setError("Enter the care recipient's name."); return; }
        if (isChild && (!guardianName.trim() || !consentChecked)) {
          setError("Guardian consent is required for a child booking.");
          return;
        }
        setBusy(true);
        const created = isChild
          ? await repo.addChildRecipientWithConsent(
              family.id,
              { name: newName.trim(), notes: newNotes.trim() || undefined },
              { consentedBy: family.id, method: "in_app_checkbox", consentedByName: guardianName.trim() },
            )
          : await repo.addElderRecipient(family.id, { name: newName.trim(), notes: newNotes.trim() || undefined });
        setRecipients((list) => [...list, created]);
        setRecipientId(created.id);
      } else if (!recipientId) {
        setError("Choose who this visit is for.");
        return;
      }
      setStep("review");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the care recipient.");
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!family || !recipientId || !service || busy) return;
    setBusy(true);
    setError("");
    try {
      const request = await repo.createServiceRequest({
        familyId: family.id,
        careRecipientId: recipientId,
        service: service.type,
        address: address.trim(),
        latitude: coords!.latitude,
        longitude: coords!.longitude,
        scheduledAt,
        durationHours: duration,
        requestKey: `${recipientId}:${scheduledAt}:${duration}`,
      });
      navigation.getParent<BottomTabNavigationProp<FamilyTabParamList>>()?.navigate("RequestsTab", {
        screen: "RequestDetail",
        params: { id: request.id },
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send the request.");
      setBusy(false);
    }
  }

  const recipientName = recipients.find((r) => r.id === recipientId)?.name ?? "the care recipient";

  return (
    <Screen edges={[]}>
      <Text style={styles.stepLabel}>
        Step {step === "details" ? 1 : step === "recipient" ? 2 : 3} of 3 — {service.title}
      </Text>

      {step === "details" && (
        <>
          <LocationInput
            label="Where should the visit happen?"
            value={coords}
            onChange={(c, hint) => {
              setCoords(c);
              if (hint && !address.trim()) setAddress(hint);
            }}
            helper="The visit can be at any address — a parent's home, yours, or elsewhere."
          />
          {coverageLoading && <StatusChip label="Checking coverage…" tone="muted" />}
          {coverage?.available === true && (
            <StatusChip label={`${service.title} is available at this location${coverage.area ? ` — ${coverage.area}` : ""}`} tone="ok" />
          )}
          {coverage?.available === false && (
            <StatusChip label={`${service.title} isn't available at this location yet`} tone="danger" />
          )}
          <FormField
            label="Visit address"
            value={address}
            onChangeText={setAddress}
            placeholder="Flat, street, area, landmark"
            multiline
          />
          <SectionTitle>Day</SectionTitle>
          <View style={styles.chips}>
            {days.map((d, i) => (
              <Chip key={d.key} label={d.label} selected={dayIndex === i} onPress={() => setDayIndex(i)} />
            ))}
          </View>
          <SectionTitle>Start time</SectionTitle>
          <View style={styles.chips}>
            {HOURS.map((h) => (
              <Chip key={h} label={`${h > 12 ? h - 12 : h}:00 ${h >= 12 ? "pm" : "am"}`.replace(":00", "")} selected={hour === h} onPress={() => setHour(h)} />
            ))}
          </View>
          <View style={styles.chips}>
            {MINUTES.map((m) => (
              <Chip key={m} label={m === 0 ? "On the hour" : "Half past"} selected={minute === m} onPress={() => setMinute(m)} />
            ))}
          </View>
          <SectionTitle>Visit length</SectionTitle>
          <View style={styles.chips}>
            {service.durations.map((d) => (
              <Chip key={d} label={`${d}h`} selected={duration === d} onPress={() => setDuration(d)} />
            ))}
          </View>
          <ErrorText>{error}</ErrorText>
          <PrimaryButton label="Continue" onPress={nextFromDetails} />
        </>
      )}

      {step === "recipient" && (
        <>
          <SectionTitle>Who is this visit for?</SectionTitle>
          {recipients.map((r) => (
            <Card key={r.id} style={recipientId === r.id && !addingNew ? styles.selectedCard : undefined}>
              <Text style={styles.pick} onPress={() => { setRecipientId(r.id); setAddingNew(false); }}>
                {r.name}
              </Text>
            </Card>
          ))}
          <Text style={styles.addLink} onPress={() => setAddingNew((a) => !a)}>
            {addingNew ? "Choose an existing recipient instead" : "+ Add someone new"}
          </Text>
          {addingNew && (
            <Card>
              <FormField label="Their name" value={newName} onChangeText={setNewName} autoCapitalize="words" />
              <FormField label="Notes for the caretaker (optional)" value={newNotes} onChangeText={setNewNotes} multiline />
              {isChild && (
                <>
                  <FormField
                    label="Guardian name (consent given by)"
                    value={guardianName}
                    onChangeText={setGuardianName}
                    autoCapitalize="words"
                  />
                  <View style={styles.consentRow}>
                    <Switch value={consentChecked} onValueChange={setConsentChecked} trackColor={{ true: colors.accent }} />
                    <Text style={styles.consentText}>
                      I am the child's parent or legal guardian and consent to this care visit. Recorded as
                      guardian consent under the DPDP Act.
                    </Text>
                  </View>
                </>
              )}
            </Card>
          )}
          <ErrorText>{error}</ErrorText>
          <View style={styles.navRow}>
            <Text style={styles.link} onPress={() => setStep("details")}>Back</Text>
            <View style={styles.grow}>
              <PrimaryButton label="Review request" onPress={nextFromRecipient} loading={busy} />
            </View>
          </View>
        </>
      )}

      {step === "review" && (
        <>
          <SectionTitle>Review your request</SectionTitle>
          <Card>
            <Row label="Service" value={service.title} />
            <Row label="For" value={recipientName} />
            <Row label="When" value={fmtDateTime(scheduledAt)} />
            <Row label="Length" value={`${duration} hour${duration > 1 ? "s" : ""}`} />
            <Row label="Address" value={address} />
          </Card>
          <Card>
            {quoteLoading ? (
              <Loading />
            ) : quote ? (
              <>
                <Row label="Estimated total" value={inr(quote.amount_paise)} />
                {quote.development && <Notice>Development pricing — final rates are an owner decision.</Notice>}
              </>
            ) : (
              <Notice>Price unavailable — check your connection and retry.</Notice>
            )}
          </Card>
          <Notice>
            Sending this offers the visit to verified caretakers within 10 km. The first acceptance confirms your
            booking — only then is the caretaker's profile shared with you.
          </Notice>
          <ErrorText>{error}</ErrorText>
          <View style={styles.navRow}>
            <Text style={styles.link} onPress={() => setStep("recipient")}>Back</Text>
            <View style={styles.grow}>
              <PrimaryButton label={busy ? "Sending…" : "Send request to nearby caretakers"} onPress={submit} loading={busy} disabled={!quote} />
            </View>
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stepLabel: { fontSize: 13, fontWeight: "700", color: colors.accent, textTransform: "uppercase", letterSpacing: 0.4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pick: { fontSize: 16, fontWeight: "600", color: colors.text, paddingVertical: 2 },
  selectedCard: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  addLink: { color: colors.accent, fontWeight: "700", fontSize: 14, paddingVertical: 6 },
  consentRow: { flexDirection: "row", gap: 10, alignItems: "center" },
  consentText: { flex: 1, fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
  navRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  grow: { flex: 1 },
  link: { color: colors.accent, fontWeight: "700", fontSize: 15, paddingVertical: 10 },
});
