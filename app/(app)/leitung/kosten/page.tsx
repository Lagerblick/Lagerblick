"use client";

import { useCallback, useEffect, useState } from "react";
import { useLager } from "@/lib/lager-context";
import { errText } from "@/lib/supabase";
import { berechneKosten, Kosten, loadBuchungen } from "@/lib/kosten";
import { fmtEuro, fmtNum, monthLabel, todayBerlin } from "@/lib/format";
import { LeitungOnly } from "@/components/LeitungOnly";
import { BarChart, HBars } from "@/components/BarChart";
import { ErrorBox, Field, Loading, PageTitle } from "@/components/ui";

export default function KostenPage() {
  return (
    <LeitungOnly>
      <KostenInner />
    </LeitungOnly>
  );
}

function KostenInner() {
  const { lager } = useLager();
  const heute = todayBerlin();
  const [von, setVon] = useState(`${heute.slice(0, 4)}-01-01`);
  const [bis, setBis] = useState(heute);
  const [k, setK] = useState<Kosten | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!lager) return;
    setK(null);
    setErr(null);
    try {
      const rows = await loadBuchungen(von, bis, ["ausgabe"]);
      setK(berechneKosten(rows, lager, von, bis));
    } catch (e) {
      setErr(errText(e));
    }
  }, [von, bis, lager]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <PageTitle title="Kostenübersicht" sub="Kosten = ausgegebene Menge × Preis pro Einheit." />
      <div className="card mb-4 grid grid-cols-2 gap-3">
        <Field label="Von">
          <input type="date" className="input" value={von} onChange={(e) => setVon(e.target.value)} />
        </Field>
        <Field label="Bis">
          <input type="date" className="input" value={bis} onChange={(e) => setBis(e.target.value)} />
        </Field>
      </div>
      <ErrorBox text={err} onRetry={load} />
      {!k && !err && <Loading />}
      {k && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card">
            <div className="hint">Verbrauch im Zeitraum</div>
            <div className="text-3xl font-extrabold text-vw">{fmtEuro(k.gesamtVerbrauch)}</div>
            {k.ausgabenOhnePreis > 0 && (
              <div className="hint mt-1">{k.ausgabenOhnePreis} Ausgaben ohne Preis nicht eingerechnet</div>
            )}
          </div>
          <div className="card">
            <div className="hint">Aktueller Lagerwert (Artikel mit Preis)</div>
            <div className="text-3xl font-extrabold text-vw">{fmtEuro(k.lagerwert)}</div>
            {k.ohnePreis.length > 0 && <div className="hint mt-1">{k.ohnePreis.length} Artikel mit Bestand ohne Preis</div>}
          </div>

          <section className="card lg:col-span-2">
            <h2 className="mb-2 text-lg font-extrabold text-vw">Kosten pro Monat</h2>
            <BarChart
              data={k.proMonat.map((m) => ({ label: monthLabel(m.key).replace(/\/\d\d(\d\d)$/, "/$1"), value: m.wert }))}
              format={(n) => fmtEuro(n).replace(",00", "")}
            />
          </section>

          <section className="card">
            <h2 className="mb-3 text-lg font-extrabold text-vw">Pro Kategorie</h2>
            {k.proKategorie.length === 0 ? <p className="hint">Keine Kosten im Zeitraum.</p> : <HBars data={k.proKategorie.map((x) => ({ label: x.name, value: x.wert }))} format={fmtEuro} />}
          </section>
          <section className="card">
            <h2 className="mb-3 text-lg font-extrabold text-vw">Pro Schicht</h2>
            <HBars data={k.proSchicht.map((x) => ({ label: x.name, value: x.wert }))} format={fmtEuro} />
          </section>

          <section className="card lg:col-span-2">
            <h2 className="mb-3 text-lg font-extrabold text-vw">Ohne Preis</h2>
            {k.ohnePreis.length === 0 ? (
              <p className="hint">Alle Artikel mit Bestand haben einen Preis. ✓</p>
            ) : (
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Artikel</th>
                    <th>Nr.</th>
                    <th className="text-right">Bestand</th>
                  </tr>
                </thead>
                <tbody>
                  {k.ohnePreis.map((x) => (
                    <tr key={x.article_no}>
                      <td>{x.name}</td>
                      <td>{x.article_no}</td>
                      <td className="text-right">
                        {fmtNum(x.stock)} {x.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
