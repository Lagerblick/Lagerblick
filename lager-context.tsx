"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Lager, loadLager } from "./data";
import { errText } from "./supabase";

type LagerState = {
  lager: Lager | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
};

const LagerCtx = createContext<LagerState>({ lager: null, loading: true, error: null, reload: async () => {} });

export function LagerProvider({ children }: { children: React.ReactNode }) {
  const [lager, setLager] = useState<Lager | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const lastLoad = useRef(0);

  const reload = useCallback(async () => {
    try {
      const l = await loadLager();
      setLager(l);
      setError(null);
      lastLoad.current = Date.now();
    } catch (e) {
      setError(errText(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
    // Beim Zurückkehren in die App (z. B. Handy entsperrt) Daten auffrischen
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastLoad.current > 20000) reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);

  return <LagerCtx.Provider value={{ lager, loading, error, reload }}>{children}</LagerCtx.Provider>;
}

export function useLager() {
  return useContext(LagerCtx);
}
