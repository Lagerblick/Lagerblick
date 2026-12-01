"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, configOk } from "./supabase";

export type Profile = { id: string; username: string; display_name: string; role: "lager" | "leitung" | "abteilung" };

type AuthState = {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  profileError: string | null;
  isLeitung: boolean;
  isAbteilung: boolean;
  signOut: () => Promise<void>;
};

const AuthCtx = createContext<AuthState>({
  session: null,
  profile: null,
  loading: true,
  profileError: null,
  isLeitung: false,
  isAbteilung: false,
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    if (!configOk) {
      setSessionLoaded(true);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionLoaded(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const userId = session?.user?.id || null;

  useEffect(() => {
    let cancelled = false;
    if (!userId) {
      setProfile(null);
      setProfileLoaded(true);
      return;
    }
    setProfileLoaded(false);
    supabase
      .from("profiles")
      .select("id,username,display_name,role")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) setProfileError(error.message);
        else if (!data) setProfileError("Für diesen Zugang gibt es kein Profil. Wurde das SQL-Skript ausgeführt?");
        else setProfileError(null);
        setProfile((data as Profile) || null);
        setProfileLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
  }, []);

  const loading = !sessionLoaded || (!!userId && !profileLoaded);

  return (
    <AuthCtx.Provider
      value={{ session, profile, loading, profileError, isLeitung: profile?.role === "leitung", isAbteilung: profile?.role === "abteilung", signOut }}
    >
      {children}
    </AuthCtx.Provider>
  );
}

export function useAuth() {
  return useContext(AuthCtx);
}
