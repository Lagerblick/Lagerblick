"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase, usernameToEmail, errText, configOk } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { LogoFull } from "@/components/Logo";
import { ErrorBox } from "@/components/ui";

const NAMEN = ["Peter", "Gregor", "Leitung", "Lackebene", "NEO"];

function zielAusUrl() {
  const w = new URLSearchParams(window.location.search).get("weiter");
  // nur interne Pfade erlauben
  return w && w.startsWith("/") && !w.startsWith("//") ? w : "/";
}

export default function LoginPage() {
  const router = useRouter();
  const { session, loading } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && session) router.replace(zielAusUrl());
  }, [loading, session, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError("Bitte Benutzername und Passwort eingeben.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: usernameToEmail(username), password });
    setBusy(false);
    if (error) setError(errText(error));
    else router.replace(zielAusUrl());
  }

  return (
    <div className="min-h-dvh">
      <div className="bg-vw px-4 py-4" style={{ paddingTop: "calc(env(safe-area-inset-top) + 16px)" }}>
        <div className="mx-auto max-w-md">
          <LogoFull />
        </div>
      </div>
      <div className="stripes" />
      <main className="mx-auto max-w-md p-5">
        <h1 className="mb-4 text-2xl font-extrabold text-vw">Anmelden</h1>
        {!configOk && <ErrorBox text="Die Supabase-Schlüssel fehlen noch (Vercel → Environment Variables)." />}
        <form onSubmit={submit} className="card space-y-4">
          <div>
            <span className="label">Benutzer</span>
            <div className="mb-2 grid grid-cols-3 gap-2">
              {NAMEN.map((n) => (
                <button
                  key={n}
                  type="button"
                  className="pick"
                  aria-pressed={username.toLowerCase() === n.toLowerCase()}
                  onClick={() => setUsername(n)}
                >
                  {n}
                </button>
              ))}
            </div>
            <input
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="username"
              placeholder="Benutzername"
              aria-label="Benutzername"
            />
          </div>
          <label className="block">
            <span className="label">Passwort</span>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </label>
          <ErrorBox text={error} />
          <button className="btn btn-primary w-full" disabled={busy}>
            {busy ? "Anmelden …" : "Anmelden"}
          </button>
        </form>
        <p className="hint mt-4 text-center">Passwort vergessen? Bitte bei der Leitung melden.</p>
      </main>
    </div>
  );
}
