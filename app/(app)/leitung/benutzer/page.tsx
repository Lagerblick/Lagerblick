"use client";

import { useEffect, useState } from "react";
import { supabase, errText, LOGIN_DOMAIN } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { LeitungOnly } from "@/components/LeitungOnly";
import { ErrorBox, Field, Loading, OkBox, PageTitle } from "@/components/ui";

type P = { id: string; username: string; display_name: string; role: string };

export default function BenutzerPage() {
  return (
    <LeitungOnly>
      <BenutzerInner />
    </LeitungOnly>
  );
}

function BenutzerInner() {
  const [list, setList] = useState<P[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from("profiles")
      .select("id,username,display_name,role")
      .order("display_name")
      .then(({ data, error }) => {
        if (error) setErr(errText(error));
        setList((data as P[]) || []);
      });
  }, []);

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Benutzerverwaltung" sub="Neues Passwort für einen Zugang setzen." />
      <ErrorBox text={err} />
      {!list && <Loading />}
      <div className="space-y-4">
        {list?.map((p) => (
          <UserCard key={p.id} p={p} />
        ))}
      </div>
      <div className="card mt-6">
        <h2 className="mb-1 text-lg font-extrabold text-vw">Neuen Zugang anlegen?</h2>
        <p className="hint">
          In Supabase unter „Authentication → Users → Add user“ mit der E-Mail <b>name@{LOGIN_DOMAIN}</b> anlegen. Der
          Benutzername ist dann „name“. Zugang „leitung“ bekommt automatisch Leitungsrechte, „lackebene“ und „neo“ dürfen nur bestellen.
        </p>
      </div>
    </div>
  );
}

function UserCard({ p }: { p: P }) {
  const { session } = useAuth();
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    setOk(null);
    setErr(null);
    if (pw.length < 8) return setErr("Mindestens 8 Zeichen.");
    setBusy(true);
    try {
      const res = await fetch("/api/admin/passwort", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` },
        body: JSON.stringify({ userId: p.id, password: pw }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) setErr(j.error || "Fehler beim Speichern.");
      else {
        setOk(`Neues Passwort für ${p.display_name} gesetzt.`);
        setPw("");
      }
    } catch (e) {
      setErr(errText(e));
    }
    setBusy(false);
  }

  return (
    <div className="card space-y-3">
      <div>
        <div className="text-lg font-extrabold text-vw">{p.display_name}</div>
        <div className="hint">
          Benutzername: {p.username} ·{" "}
          {p.role === "leitung" ? "Leitung" : p.role === "abteilung" ? "Abteilung (nur bestellen)" : "Lagerhalter"}
        </div>
      </div>
      <Field label="Neues Passwort">
        <div className="flex gap-2">
          <input className="input" type="text" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="mind. 8 Zeichen" />
          <button className="btn btn-primary shrink-0" disabled={busy} onClick={save}>
            Setzen
          </button>
        </div>
      </Field>
      <OkBox text={ok} />
      <ErrorBox text={err} />
    </div>
  );
}
