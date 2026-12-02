"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useLager } from "@/lib/lager-context";
import { getWarnungen, variantLabel, Warnung, inPacks, packLabel, bestandText } from "@/lib/data";
import { bestellVorschlag } from "@/lib/ampel";
import { fmtDate, fmtNum, fmtShort, parseNum } from "@/lib/format";
import { markBestellt, unmarkBestellt } from "@/lib/order";
import { newPdf, table, addPageNumbers, sharePdf } from "@/lib/pdf";
import { AmpelBadge, BestelltIcon } from "@/components/Ampel";
import { Empty, ErrorBox, Loading, OkBox, PageTitle } from "@/components/ui";

export default function BestelllistePage() {
  const { lager, loading, reload } = useLager();
  const warn = useMemo(() => getWarnungen(lager), [lager]);
  const [menge, setMenge] = useState<Record<string, string>>({});
  const [aus, setAus] = useState<Record<string, boolean>>({});
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Mengenvorschläge setzen (nur für neue Einträge)
  useEffect(() => {
    setMenge((prev) => {
      const next = { ...prev };
      for (const w of warn) if (next[w.variant.id] === undefined) next[w.variant.id] = String(vorschlag(w));
      return next;
    });
  }, [warn]);

  /** Vorschlag; bei hinterlegter Verpackung auf ganze Kartons aufgerundet */
  function vorschlag(w: Warnung) {
    const v = bestellVorschlag(w.variant.stock, w.variant.min_stock);
    const p = w.article.pack_size;
    return p ? Math.ceil(v / p) * p : v;
  }
  const enthalten = (w: Warnung) => (aus[w.variant.id] === undefined ? !w.variant.mark : !aus[w.variant.id]);
  const auswahl = warn.filter(enthalten);

  function zeile(w: Warnung) {
    const vl = variantLabel(w.variant);
    const m = parseNum(menge[w.variant.id]) ?? vorschlag(w);
    const kartons = w.article.pack_size ? ` (${inPacks(w.article, m).replace("= ", "")} à ${fmtNum(w.article.pack_size)})` : "";
    let t = `• ${fmtNum(m)} ${w.article.unit.name}${kartons} – ${w.article.name}${vl ? " (" + vl + ")" : ""} – Nr. ${w.article.article_no}`;
    if (w.article.supplier) t += ` – Lieferant: ${w.article.supplier}`;
    if (w.article.supplier_no) t += `, Best.-Nr. ${w.article.supplier_no}`;
    return t;
  }
  function text() {
    return `Bestellliste LagerBlick – Halle 53B (${fmtDate(new Date())})\n\n${auswahl.map(zeile).join("\n")}\n`;
  }

  async function teilen() {
    setErr(null);
    const nav: any = navigator;
    if (nav.share) {
      try {
        await nav.share({ title: "Bestellliste", text: text() });
      } catch {}
    } else {
      await navigator.clipboard?.writeText(text());
      setOk("Liste wurde in die Zwischenablage kopiert.");
    }
  }

  async function pdf() {
    const { doc, y } = await newPdf("Bestellliste", `Stand ${fmtDate(new Date())} · ${auswahl.length} Positionen`);
    await table(
      doc,
      y,
      ["Menge", "Einheit", "Artikel", "Farbe/Größe", "Art.-Nr.", "Bestand", "Min.", "Lieferant", "Best.-Nr."],
      auswahl.map((w) => [
        fmtNum(parseNum(menge[w.variant.id]) ?? vorschlag(w)),
        w.article.unit.name + (w.article.pack_size ? `\n(${inPacks(w.article, parseNum(menge[w.variant.id]) ?? vorschlag(w)).replace("= ", "")})` : ""),
        w.article.name,
        variantLabel(w.variant),
        w.article.article_no,
        fmtNum(w.variant.stock),
        fmtNum(w.variant.min_stock),
        w.article.supplier || "",
        w.article.supplier_no || "",
      ]),
      { columnStyles: { 0: { fontStyle: "bold", halign: "right" } } }
    );
    addPageNumbers(doc);
    await sharePdf(doc, `Bestellliste_${fmtDate(new Date()).replace(/\./g, "-")}.pdf`, "Bestellliste");
  }

  async function toggleMark(w: Warnung) {
    setErr(null);
    setOk(null);
    setBusyId(w.variant.id);
    const e = w.variant.mark ? await unmarkBestellt(w.variant.id) : await markBestellt(w.variant.id);
    setBusyId(null);
    if (e) setErr(e);
    setAus((prev) => ({ ...prev, [w.variant.id]: !w.variant.mark }));
    await reload();
  }

  if (loading && !lager) return <Loading />;

  return (
    <div>
      <PageTitle title="Bestellliste" sub="Alle Artikel mit gelber, oranger oder roter Ampel. Vorschlag: auffüllen bis zum Doppelten des Mindestbestands." />
      <ErrorBox text={err} />
      <OkBox text={ok} />

      {warn.length === 0 ? (
        <Empty text="Nichts zu bestellen – alles im grünen Bereich. ✓" />
      ) : (
        <>
          <div className="space-y-3">
            {warn.map((w) => {
              const vl = variantLabel(w.variant);
              const on = enthalten(w);
              return (
                <div key={w.variant.id} className={`card ${on ? "" : "opacity-60"}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        aria-label={on ? "Nicht in die Liste" : "In die Liste"}
                        className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border-2 border-vw text-xl font-bold"
                        onClick={() => setAus({ ...aus, [w.variant.id]: on })}
                      >
                        {on ? "✓" : ""}
                      </button>
                      <div>
                        <Link href={`/artikel/${w.article.id}`} className="block text-lg font-extrabold text-vw">
                          {w.article.name}
                          {vl && <span className="text-gray-700"> · {vl}</span>}
                        </Link>
                        <span className="hint block">
                          Nr. {w.article.article_no} · Bestand {bestandText(w.article, w.variant.stock).gross} · Min. {fmtNum(w.variant.min_stock)}
                        </span>
                        {(w.article.supplier || w.article.supplier_no) && (
                          <span className="hint block">
                            Lieferant: {w.article.supplier || "–"}
                            {w.article.supplier_no ? ` · Best.-Nr. ${w.article.supplier_no}` : ""}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <AmpelBadge ampel={w.ampel} />
                      {w.variant.mark && <BestelltIcon />}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-2">
                      <span className="font-bold">Menge:</span>
                      <input
                        className="input !w-24 text-center font-bold"
                        inputMode="decimal"
                        value={menge[w.variant.id] ?? ""}
                        onChange={(e) => setMenge({ ...menge, [w.variant.id]: e.target.value })}
                      />
                      <span>{w.article.unit.name}</span>
                    </label>
                    {w.article.pack_size && (
                      <span className="hint w-full">
                        {inPacks(w.article, parseNum(menge[w.variant.id]) ?? 0)} ({packLabel(w.article)})
                      </span>
                    )}
                    <div className="ml-auto">
                      {w.variant.mark ? (
                        <div className="text-right">
                          <div className="text-sm font-semibold text-blau">
                            Bestellt am {fmtShort(w.variant.mark.marked_at)} von {w.variant.mark.marked_by_name}
                          </div>
                          <button
                            className="btn btn-secondary btn-small mt-1"
                            disabled={busyId === w.variant.id}
                            onClick={() => toggleMark(w)}
                          >
                            Zurücknehmen
                          </button>
                        </div>
                      ) : (
                        <button className="btn btn-primary" disabled={busyId === w.variant.id} onClick={() => toggleMark(w)}>
                          🛒 Bestellt
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="sticky bottom-20 z-10 mt-5 rounded-2xl border border-gray-300 bg-white/95 p-3 shadow-lg backdrop-blur md:bottom-4">
            <p className="mb-2 font-bold text-vw">{auswahl.length} Positionen ausgewählt – Liste teilen:</p>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              <button className="btn btn-primary" disabled={!auswahl.length} onClick={teilen}>
                📤 Teilen
              </button>
              <a
                className={`btn btn-secondary ${auswahl.length ? "" : "pointer-events-none opacity-40"}`}
                href={`mailto:?subject=${encodeURIComponent("Bestellliste Halle 53B")}&body=${encodeURIComponent(text())}`}
              >
                ✉️ E-Mail
              </a>
              <a
                className={`btn btn-secondary ${auswahl.length ? "" : "pointer-events-none opacity-40"}`}
                href={`https://wa.me/?text=${encodeURIComponent(text())}`}
                target="_blank"
                rel="noreferrer"
              >
                💬 WhatsApp
              </a>
              <button className="btn btn-secondary" disabled={!auswahl.length} onClick={pdf}>
                📄 PDF
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
