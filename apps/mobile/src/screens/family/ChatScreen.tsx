import React, { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, StyleSheet, Text, TextInput, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { FamilyBookingsStackParamList } from "../../navigation/types";
import { useAuth } from "../../auth/AuthContext";
import * as repo from "../../api/repo";
import type { Message } from "../../api/types";
import { ErrorText, Loading, Screen, colors } from "../../components/ui";
import { PrimaryButton } from "../../components/PrimaryButton";

type Props = NativeStackScreenProps<FamilyBookingsStackParamList, "Chat">;

// Booking-scoped chat — only unlocked once a caretaker is assigned (the
// server rejects messaging on unassigned bookings).
export function ChatScreen({ route }: Props) {
  const { bookingId } = route.params;
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const listRef = useRef<FlatList<Message>>(null);

  const load = useCallback(async () => {
    try {
      setMessages(await repo.listMessages(bookingId));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load messages.");
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 8000);
    return () => clearInterval(timer);
  }, [load]);

  async function send() {
    const content = draft.trim();
    if (!content || !user) return;
    setDraft("");
    try {
      await repo.sendMessage(bookingId, user.id, user.role, content);
      await load();
      listRef.current?.scrollToEnd({ animated: true });
    } catch (e) {
      setDraft(content);
      setError(e instanceof Error ? e.message : "Message not sent.");
    }
  }

  if (loading) return <Loading />;

  return (
    <Screen scroll={false} edges={[]}>
      <ErrorText>{error}</ErrorText>
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => m.id}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        ListEmptyComponent={<Text style={styles.empty}>Say hello — coordinate arrival details with your caretaker here.</Text>}
        renderItem={({ item }) => {
          const mine = item.sender_id === user?.id;
          return (
            <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
              <Text style={[styles.bubbleText, mine && styles.mineText]}>{item.content}</Text>
            </View>
          );
        }}
      />
      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder="Message…"
          placeholderTextColor="#999"
          multiline
        />
        <View style={styles.sendBtn}>
          <PrimaryButton label="Send" onPress={send} disabled={!draft.trim()} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  listContent: { gap: 8, paddingVertical: 8 },
  empty: { color: colors.textSecondary, textAlign: "center", paddingVertical: 40, fontSize: 14, lineHeight: 20 },
  bubble: { maxWidth: "82%", paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16 },
  mine: { alignSelf: "flex-end", backgroundColor: colors.accent },
  theirs: { alignSelf: "flex-start", backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border },
  bubbleText: { fontSize: 15, color: colors.text, lineHeight: 21 },
  mineText: { color: "#fff" },
  composer: { flexDirection: "row", gap: 8, alignItems: "flex-end" },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    maxHeight: 110,
  },
  sendBtn: { width: 84 },
});
