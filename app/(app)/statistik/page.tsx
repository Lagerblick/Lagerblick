"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase, errText, fetchAll } from "@/lib/supabase";
import { useLager } from "@/lib/lager-context";
import { Article, variantLabel } from "@/lib/data";
import {
  addMonthsDay,
  dayEndExclusiveIso,
  dayStartIso,
  fmtNum,
  monthKey,
  monthLabel,
  monthsBetween,
  todayBerlin,
} from "@/lib/format";
import { ArticleSearch } from "@/components/ArticleSearch";
import { BarChart, HBars } from "@/components/BarChart";
import { ErrorBox, Field, Loading, PageTitle } from "@/components/ui";

type Row = {
  article_id: string;
  variant_id: string;
  quantity: number;
  shift: number | null;
  created_at: string;
  color: string | null;
  size: string | null;
  category_id: string;
};

export default function StatistikPage() {
  const { lager } = useLager();
  const heute = todayBerlin();
  const [von, setVon] = useState(addMonthsDay(heute, -12));
  const [bis, setBis] = useState(heute);
  const [kat, setKat] = useState("");
  const [artikel, setArtikel] = useState<Article | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [leer, setLeer] = useState<Map<string, number>>(new Map());
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRows(null);
    setErr(null);
    try {
      const from = dayStartIso(von);
      const to = dayEndExclusiveIso(bis);
      const [r, l] = await Promise.all([
        fetchAll<Row>((f, t) =>
          supabase
            .from("v_buchungen")
            .select("id,article_id,variant_id,quantity,shift,created_at,color,size,category_id")
            .eq("kind", "ausgabe")
            .gte("created_at", from)
            .lt("created_at", to)
            .order("id")
            .range(f, t)
        ),
        supabase.rpc("stat_leer_ereignisse", { p_von: from, p_bis: to }),
      ]);
      if (l.error) throw l.error;
      setRows(r.map((x) => ({ ...x, quantity: -Number(x.quantity) })));
      setLeer(new Map(((l.data as any[]) || []).map((x) => [x.variant_id, Number(x.leer_anzahl)])));
    } catch (e) {
      setErr(errText(e));
    }
  }, [von, bis]);

  useEffect(() => {
    load();
  }, [load]);

  const gefiltert = useMemo(
    () => (rows || []).filter((r) => (!kat || r.category_id === kat) && (!artikel || r.article_id === artikel.id)),
    [rows, kat, artikel]
  );
  const monate = monthsBetween(von.slice(0, 7), bis.slice(0, 7));
  const anzMonate = Math.max(1, monate.length);

  const proMonat = useMemo(() => {
    const m = new Map<string, number>(monate.map((k) => [k, 0]));
    for (const r of gefiltert) {
      const k = monthKey(r.created_at);
      if (m.has(k)) m.set(k, (m.get(k) || 0) + r.quantity);
    }
    return Array.from(m.entries()).map(([k, v]) => ({ label: monthLabel(k).replace(/\/\d\d(\d\d)$/, "/$1"), value: v }));
  }, [gefiltert, monate]);

  const proSchicht = useMemo(() => {
    const s = [0, 0, 0, 0];
    for (const r of gefiltert) s[r.shift ? r.shift - 1 : 3] += r.quantity;
    return [
      { label: "Schicht 1", value: s[0] },
      { label: "Schicht 2", value: s[1] },
      { label: "Schicht 3", value: s[2] },
      { label: "ohne Angabe", value: s[3] },
    ];
  }, [gefiltert]);

  const proArtikel = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of gefiltert) m.set(r.article_id, (m.get(r.article_id) || 0) + r.quantity);
    return Array.from(m.entries())
      .map(([id, menge]) => {
        const a = lager?.articleById.get(id);
        const leerAnz = a ? a.allVariants.reduce((s, v) => s + (leer.get(v.id) || 0), 0) : 0;
        return { id, a, menge, avg: menge / anzMonate, leerAnz };
      })
      .filter((x) => x.a)
      .sort((x, y) => y.menge - x.menge);
  }, [gefiltert, lager, leer, anzMonate]);

  const varianten = useMemo(() => {
    const m = new Map<string, { label: string; menge: number }>();
    for (const r of gefiltert) {
      if (!r.color && !r.size) continue;
      const a = lager?.articleById.get(r.article_id);
      const label = `${a?.name ?? "?"} · ${variantLabel(r)}`;
      const e = m.get(r.variant_id) || { label, menge: 0 };
      e.menge += r.quantity;
      m.set(r.variant_id, e);
    }
    return Array.from(m.values()).sort((a, b) => b.menge - a.menge).slice(0, 20);
  }, [gefiltert, lager]);

  const unitHint = artikel ? artikel.unit.name : "Menge (alle Einheiten zusammen)";

  return (
    <div>
      <PageTitle title="Verbrauchs-Statistik" sub="Auswertung aller Ausgaben im gewählten Zeitraum." />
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
        <div className="md:col-span-3">
          <span className="label">Einzelner Artikel (freiwillig)</span>
          {artikel ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border-2 border-blau p-3">
              <b className="text-vw">{artikel.name}</b>
              <button className="btn btn-secondary btn-small" onClick={() => setArtikel(null)}>
                Alle Artikel
              </button>
            </div>
          ) : (
            <ArticleSearch onPick={setArtikel} includeArchived />
          )}
        </div>
      </div>

      <ErrorBox text={err} onRetry={load} />
      {!rows && !err && <Loading />}

      {rows && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="card lg:col-span-2">
            <h2 className="text-lg font-extrabold text-vw">Verbrauch pro Monat</h2>
            <p className="hint mb-2">{unitHint}</p>
            <BarChart data={proMonat} format={fmtNum} />
          </section>

          <section className="card">
            <h2 className="mb-3 text-lg font-extrabold text-vw">Verbrauch pro Schicht</h2>
            <HBars
              data={proSchicht.map((s) => {
                const total = proSchicht.reduce((a, b) => a + b.value, 0) || 1;
                return { ...s, sub: `${Math.round((s.value / total) * 100)} %` };
              })}
              format={fmtNum}
            />
          </section>

          <section className="card">
            <h2 className="mb-3 text-lg font-extrabold text-vw">Meistverbrauchte Artikel</h2>
            {proArtikel.length === 0 ? (
              <p className="hint">Keine Ausgaben im Zeitraum.</p>
            ) : (
              <HBars
                data={proArtikel.slice(0, 10).map((x) => ({ label: x.a!.name, value: x.menge, sub: x.a!.unit.name }))}
                format={fmtNum}
              />
            )}
          </section>

          {varianten.length > 0 && (
            <section className="card lg:col-span-2">
              <h2 className="mb-3 text-lg font-extrabold text-vw">Kleidung: meistgebrauchte Farben/Größen</h2>
              <HBars data={varianten.map((v) => ({ label: v.label, value: v.menge }))} format={fmtNum} />
            </section>
          )}

          <section className="card lg:col-span-2">
            <h2 className="mb-1 text-lg font-extrabold text-vw">Durchschnittlicher Monatsverbrauch</h2>
            <p className="hint mb-3">Über {anzMonate} Monat(e). „Leer“ = wie oft der Bestand im Zeitraum auf 0 gefallen ist.</p>
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Artikel</th>
                    <th className="text-right">Gesamt</th>
                    <th className="text-right">Ø / Monat</th>
                    <th className="text-right">Mindestbestand</th>
                    <th className="text-right">Leer</th>
                    <th>Hinweis</th>
                  </tr>
                </thead>
                <tbody>
                  {proArtikel.map((x) => {
                    const minSum = x.a!.variants.reduce((s, v) => s + v.min_stock, 0);
                    const zuNiedrig = x.leerAnz >= 2;
                    return (
                      <tr key={x.id}>
                        <td>
                          <Link href={`/artikel/${x.id}`} className="font-bold text-vw">
                            {x.a!.name}
                          </Link>
                          <div className="hint">Nr. {x.a!.article_no}</div>
                        </td>
                        <td className="text-right">
                          {fmtNum(x.menge)} {x.a!.unit.name}
                        </td>
                        <td className="text-right font-bold">{fmtNum(Math.round(x.avg * 10) / 10)}</td>
                        <td className="text-right">{fmtNum(minSum)}</td>
                        <td className="text-right">{x.leerAnz || ""}</td>
                        <td>
                          {zuNiedrig && (
                            <span className="rounded-full bg-a-orange px-2 py-0.5 text-sm font-bold text-white">
                              ▲ Mindestbestand evtl. zu niedrig
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
