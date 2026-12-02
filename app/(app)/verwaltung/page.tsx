"use client";

import { useEffect, useState } from "react";
import { supabase, errText } from "@/lib/supabase";
import { useLager } from "@/lib/lager-context";
import { ErrorBox, Field, Loading, OkBox, PageTitle } from "@/components/ui";

export default function VerwaltungPage() {
  const { lager, loading, reload } = useLager();
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (loading && !lager) return <Loading />;

  const done = async (text: string) => {
    setMsg(text);
    setErr(null);
    await reload();
  };
  const fail = (e: any) => {
    setErr(errText(e));
    setMsg(null);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageTitle title="Verwaltung" />
      <OkBox text={msg} />
      <ErrorBox text={err} />

      {/* Kategorien */}
      <section className="card">
        <h2 className="mb-3 text-lg font-extrabold text-vw">Kategorien</h2>
        <NeuForm
          placeholder="Neue Kategorie"
          extra={(v, set) => (
            <button type="button" className="pick mt-2 w-full text-base" aria-pressed={v} onClick={() => set(!v)}>
              {v ? "✓ " : ""}Mit Ablaufdatum pro Charge (wie Filter/Atemschutz)
            </button>
          )}
          onSave={async (name, expiry) => {
            const { error } = await supabase.from("categories").insert({ name, has_expiry: !!expiry, sort: 100 });
            if (error) fail(error);
            else done(`Kategorie „${name}“ angelegt.`);
          }}
        />
        <div className="mt-3 space-y-2">
          {lager?.categories.map((c) => (
            <EditRow
              key={c.id}
              name={c.name}
              archived={c.archived}
              info={c.has_expiry ? "mit Ablaufdatum" : undefined}
              onRename={async (name) => {
                const { error } = await supabase.from("categories").update({ name }).eq("id", c.id);
                if (error) fail(error);
                else done("Gespeichert.");
              }}
              onArchive={async (archived) => {
                const { error } = await supabase.from("categories").update({ archived }).eq("id", c.id);
                if (error) fail(error);
                else done(archived ? "Kategorie archiviert." : "Kategorie wieder aktiv.");
              }}
              onDelete={async () => {
                const { error } = await supabase.rpc("kategorie_loeschen", { p_id: c.id });
                if (error) fail(error);
                else done(`Kategorie „${c.name}“ gelöscht.`);
              }}
            />
          ))}
        </div>
      </section>

      {/* Einheiten */}
      <section className="card">
        <h2 className="mb-3 text-lg font-extrabold text-vw">Einheiten</h2>
        <NeuForm
          placeholder="Neue Einheit, z. B. Dose"
          onSave={async (name) => {
            const { error } = await supabase.from("units").insert({ name });
            if (error) fail(error);
            else done(`Einheit „${name}“ angelegt.`);
          }}
        />
        <div className="mt-3 space-y-2">
          {lager?.units.map((u) => (
            <EditRow
              key={u.id}
              name={u.name}
              archived={u.archived}
              onRename={async (name) => {
                const { error } = await supabase.from("units").update({ name }).eq("id", u.id);
                if (error) fail(error);
                else done("Gespeichert.");
              }}
              onArchive={async (archived) => {
                const { error } = await supabase.from("units").update({ archived }).eq("id", u.id);
                if (error) fail(error);
                else done(archived ? "Einheit archiviert." : "Einheit wieder aktiv.");
              }}
              onDelete={async () => {
                const { error } = await supabase.rpc("einheit_loeschen", { p_id: u.id });
                if (error) fail(error);
                else done(`Einheit „${u.name}“ gelöscht.`);
              }}
            />
          ))}
        </div>
      </section>

      {/* Ablauf-Warnzeitraum */}
      <AblaufSetting current={lager?.ablaufMonate ?? 3} onDone={done} onFail={fail} />

      {/* Eigenes Passwort */}
      <PasswortAendern />
    </div>
  );
}

function NeuForm({
  placeholder,
  onSave,
  extra,
}: {
  placeholder: string;
  onSave: (name: string, flag?: boolean) => Promise<void>;
  extra?: (v: boolean, set: (v: boolean) => void) => React.ReactNode;
}) {
  const [name, setName] = useState("");
  const [flag, setFlag] = useState(false);
  return (
    <div>
      <div className="flex gap-2">
        <input className="input" value={name} placeholder={placeholder} onChange={(e) => setName(e.target.value)} />
        <button
          className="btn btn-primary shrink-0"
          onClick={async () => {
            if (!name.trim()) return;
            await onSave(name.trim(), flag);
            setName("");
            setFlag(false);
          }}
        >
          + Anlegen
        </button>
      </div>
      {extra?.(flag, setFlag)}
    </div>
  );
}

function EditRow({
  name,
  archived,
  info,
  onRename,
  onArchive,
  onDelete,
}: {
  name: string;
  archived: boolean;
  info?: string;
  onRename: (n: string) => Promise<void>;
  onArchive: (a: boolean) => Promise<void>;
  onDelete?: () => Promise<void>;
}) {
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState(name);
  return (
    <div className={`rounded-xl border p-2 ${archived ? "border-dashed bg-gray-50 opacity-70" : "border-gray-200"}`}>
      {edit ? (
        <div className="flex gap-2">
          <input className="input" value={val} onChange={(e) => setVal(e.target.value)} autoFocus />
          <button
            className="btn btn-primary btn-small shrink-0"
            onClick={async () => {
              if (val.trim()) await onRename(val.trim());
              setEdit(false);
            }}
          >
            OK
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold">
            {name}
            {info && <span className="hint font-normal"> · {info}</span>}
            {archived && <span className="hint font-normal"> · archiviert</span>}
          </span>
          <span className="flex gap-2">
            <button className="btn btn-secondary btn-small" onClick={() => setEdit(true)}>
              Umbenennen
            </button>
            <button className="btn btn-secondary btn-small" onClick={() => onArchive(!archived)}>
              {archived ? "Aktivieren" : "Archivieren"}
            </button>
            {onDelete && (
              <button
                className="btn btn-danger btn-small"
                onClick={() => window.confirm(`„${name}“ löschen?`) && onDelete()}
              >
                Löschen
              </button>
            )}
          </span>
        </div>
      )}
    </div>
  );
}

function AblaufSetting({ current, onDone, onFail }: { current: number; onDone: (t: string) => void; onFail: (e: any) => void }) {
  const [v, setV] = useState(String(current));
  useEffect(() => setV(String(current)), [current]);
  return (
    <section className="card">
      <h2 className="mb-3 text-lg font-extrabold text-vw">Ablauf-Warnung (Filter)</h2>
      <Field label="Warnung wie viele Monate vor Ablauf?">
        <div className="flex gap-2">
          <input className="input !w-28 text-center" inputMode="numeric" value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, ""))} />
          <button
            className="btn btn-primary"
            onClick={async () => {
              const n = Number(v);
              if (!n || n < 1 || n > 36) return onFail(new Error("Bitte eine Zahl zwischen 1 und 36 eingeben."));
              const { error } = await supabase.from("settings").upsert({ key: "ablauf_warnung_monate", value: String(n) });
              if (error) onFail(error);
              else onDone(`Ablauf-Warnung: ${n} Monate vorher.`);
            }}
          >
            Speichern
          </button>
        </div>
      </Field>
    </section>
  );
}

function PasswortAendern() {
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [ok, setOk] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <section className="card space-y-3">
      <h2 className="text-lg font-extrabold text-vw">Eigenes Passwort ändern</h2>
      <Field label="Neues Passwort" hint="Mindestens 8 Zeichen">
        <input className="input" type="password" autoComplete="new-password" value={p1} onChange={(e) => setP1(e.target.value)} />
      </Field>
      <Field label="Neues Passwort wiederholen">
        <input className="input" type="password" autoComplete="new-password" value={p2} onChange={(e) => setP2(e.target.value)} />
      </Field>
      <OkBox text={ok} />
      <ErrorBox text={err} />
      <button
        className="btn btn-primary w-full"
        disabled={busy}
        onClick={async () => {
          setOk(null);
          setErr(null);
          if (p1.length < 8) return setErr("Das Passwort muss mindestens 8 Zeichen haben.");
          if (p1 !== p2) return setErr("Die beiden Passwörter sind nicht gleich.");
          setBusy(true);
          const { error } = await supabase.auth.updateUser({ password: p1 });
          setBusy(false);
          if (error) setErr(errText(error));
          else {
            setOk("Passwort geändert.");
            setP1("");
            setP2("");
          }
        }}
      >
        Passwort ändern
      </button>
    </section>
  );
}
