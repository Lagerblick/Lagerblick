"use client";

import { useState } from "react";
import { supabase, errText } from "@/lib/supabase";

/** Kleines Formular: neue Kategorie oder Einheit direkt anlegen */
export function QuickAdd({
  table,
  label,
  onDone,
}: {
  table: "categories" | "units";
  label: string;
  onDone: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!name.trim()) return;
    setBusy(true);
    setErr(null);
    const { data, error } = await supabase.from(table).insert({ name: name.trim() }).select("id").single();
    setBusy(false);
    if (error) setErr(errText(error));
    else {
      setName("");
      setOpen(false);
      onDone((data as any).id);
    }
  }

  if (!open)
    return (
      <button type="button" className="mt-2 text-base font-bold text-blau underline" onClick={() => setOpen(true)}>
        + {label}
      </button>
    );
  return (
    <div className="mt-2 rounded-xl border-2 border-blau/40 bg-vw-3 p-3">
      <div className="flex gap-2">
        <input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" />
        <button type="button" className="btn btn-primary shrink-0" disabled={busy} onClick={save}>
          Speichern
        </button>
      </div>
      {err && <p className="mt-1 font-semibold text-[#7d1414]">{err}</p>}
      <button type="button" className="mt-1 text-sm text-gray-600 underline" onClick={() => setOpen(false)}>
        Abbrechen
      </button>
    </div>
  );
}
