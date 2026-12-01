"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase, errText } from "@/lib/supabase";
import { useLager } from "@/lib/lager-context";
import { Article } from "@/lib/data";
import { addDaysDay, dayEndExclusiveIso, dayStartIso, todayBerlin } from "@/lib/format";
import { ArticleSearch } from "@/components/ArticleSearch";
import { BuchungList, Buchung } from "@/components/BuchungList";
import { Empty, ErrorBox, Field, Loading, PageTitle } from "@/components/ui";

const PAGE = 50;

export default function VerlaufPage() {
  const { lager } = useLager();
  const [von, setVon] = useState(addDaysDay(todayBerlin(), -30));
  const [bis, setBis] = useState(todayBerlin());
  const [artikel, setArtikel] = useState<Article | null>(null);
  const [kat, setKat] = useState("");
  const [person, setPerson] = useState("");
  const [schicht, setSchicht] = useState("");
  const [art, setArt] = useState("");
  const [personen, setPersonen] = useState<string[]>([]);
  const [rows, setRows] = useState<Buchung[]>([]);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from("profiles")
      .select("display_name")
      .order("display_name")
      .then(({ data }) => setPersonen(((data as any[]) || []).map((p) => p.display_name)));
  }, []);

  const load = useCallback(
    async (offset: number) => {
      setBusy(true);
      setErr(null);
      let q = supabase.from("v_buchungen").select("*");
      if (von) q = q.gte("created_at", dayStartIso(von));
      if (bis) q = q.lt("created_at", dayEndExclusiveIso(bis));
      if (artikel) q = q.eq("article_id", artikel.id);
      if (kat) q = q.eq("category_id", kat);
      if (person) q = q.eq("user_name", person);
      if (schicht === "ohne") q = q.is("shift", null);
      else if (schicht) q = q.eq("shift", Number(schicht));
      if (art) q = q.eq("kind", art);
      const { data, error } = await q
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + PAGE - 1);
      setBusy(false);
      if (error) return setErr(errText(error));
      setRows((prev) => (offset === 0 ? (data as Buchung[]) : [...prev, ...(data as Buchung[])]));
      setMore((data || []).length === PAGE);
    },
    [von, bis, artikel, kat, person, schicht, art]
  );

  useEffect(() => {
    load(0);
  }, [load]);

  return (
    <div>
      <PageTitle title="Verlauf" sub="Alle Buchungen – nichts wird gelöscht." />
      <div className="card mb-4 grid gap-3 md:grid-cols-3">
        <Field label="Von">
          <input type="date" className="input" value={von} onChange={(e) => setVon(e.target.value)} />
        </Field>
        <Field label="Bis">
          <input type="date" className="input" value={bis} onChange={(e) => setBis(e.target.value)} />
        </Field>
        <Field label="Kategorie">
          <select className="input" value={kat} onChange={(e) => setKat(e.target.value)}>
            <option value="">Alle</option>
            {lager?.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Person">
          <select className="input" value={person} onChange={(e) => setPerson(e.target.value)}>
            <option value="">Alle</option>
            {personen.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Schicht">
          <select className="input" value={schicht} onChange={(e) => setSchicht(e.target.value)}>
            <option value="">Alle</option>
            <option value="1">Schicht 1</option>
            <option value="2">Schicht 2</option>
            <option value="3">Schicht 3</option>
            <option value="ohne">ohne Angabe</option>
          </select>
        </Field>
        <Field label="Buchungsart">
          <select className="input" value={art} onChange={(e) => setArt(e.target.value)}>
            <option value="">Alle</option>
            <option value="eingang">Eingang</option>
            <option value="ausgabe">Ausgabe</option>
            <option value="korrektur">Korrektur</option>
            <option value="anfang">Anfangsbestand</option>
          </select>
        </Field>
        <div className="md:col-span-3">
          <span className="label">Artikel</span>
          {artikel ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border-2 border-blau p-3">
              <span className="font-bold text-vw">
                {artikel.name} <span className="hint">· Nr. {artikel.article_no}</span>
              </span>
              <button className="btn btn-secondary btn-small" onClick={() => setArtikel(null)}>
                Alle Artikel
              </button>
            </div>
          ) : (
            <ArticleSearch onPick={setArtikel} includeArchived placeholder="Auf einen Artikel einschränken …" />
          )}
        </div>
      </div>

      <ErrorBox text={err} onRetry={() => load(0)} />
      {busy && rows.length === 0 ? <Loading /> : rows.length === 0 ? <Empty text="Keine Buchungen gefunden." /> : null}
      <BuchungList rows={rows} />
      {more && (
        <button className="btn btn-secondary mt-3 w-full" disabled={busy} onClick={() => load(rows.length)}>
          {busy ? "Lädt …" : "Weitere laden"}
        </button>
      )}
    </div>
  );
}
