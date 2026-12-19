import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import * as repo from "../api/repo";
import type { FamilyProfile, Provider } from "../api/types";

export function useFamily(): { family: FamilyProfile | null; loading: boolean; error: string; reload: () => Promise<void> } {
  const { user } = useAuth();
  const [family, setFamily] = useState<FamilyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      setFamily(await repo.getFamilyProfile(user.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your family profile.");
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void reload();
  }, [reload]);
  return { family, loading, error, reload };
}

export function useProvider(): { provider: Provider | null; loading: boolean; error: string; reload: () => Promise<void> } {
  const { user } = useAuth();
  const [provider, setProvider] = useState<Provider | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      setProvider(await repo.getMyProvider(user.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your provider profile.");
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void reload();
  }, [reload]);
  return { provider, loading, error, reload };
}
