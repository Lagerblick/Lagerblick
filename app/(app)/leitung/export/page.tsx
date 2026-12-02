"use client";

import { useState } from "react";
import { supabase, errText } from "@/lib/supabase";
import { useLager } from "@/lib/lager-context";
import { ART_TEXT, getWarnungen, variantLabel, Lager } from "@/lib/data";
import { AMPEL_TEXT, ampelFor } from "@/lib/ampel";
import { berechneKosten, BuchungVoll, Kosten, loadBuchungen } from "@/lib/kosten";
import {
  dayEndExclusiveIso,
  fmtDate,
  fmtDay,
  fmtEuro,
  fmtNum,
  fmtTime,
  monthLabel,
  monthLong,
  monthRange,
  todayBerlin,
} from "@/lib/format";
import { addPageNumbers, newPdf, table } from "@/lib/pdf";
import { LeitungOnly } from "@/components/LeitungOnly";
import { ErrorBox, Field, OkBox, PageTitle } from "@/components/ui";

type Daten = {
  von: string;
  bis: string;
  rows: BuchungVoll[];
  bestand: Map<string, number>;
  kosten: Kosten;
};

function letzteMonate(n: number) {
  const out: string[] = [];
  const [y, m] = todayBerlin().split("-").map(Number);
  for (let i = 0; i < n; i++) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

export default function ExportPage() {
  return (
    <LeitungOnly>
      <ExportInner />
    </LeitungOnly>
  );
}

function ExportInner() {
  const { lager } = useLager();
  const monate = letzteMonate(24);
  const [modus, setModus] = useState<"monat" | "frei">("monat");
  const [monat, setMonat] = useState(monate[0]);
  const [von, setVon] = useState(monthRange(monate[0]).von);
  const [bis, setBis] = useState(todayBerlin());
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const zeitraum = modus === "monat" ? monthRange(monat) : { von, bis };
  const titel = modus === "monat" ? monthLong(monat) : `${fmtDay(von)} – ${fmtDay(bis)}`;
  const dateiname = modus === "monat" ? `LagerBlick_${monat}` : `LagerBlick_${von}_bis_${bis}`;

  async function laden(): Promise<Daten> {
    if (!lager) throw new Error("Daten noch nicht geladen.");
    const { von, bis } = zeitraum;
    if (von > bis) throw new Error("„Von“ liegt nach „Bis“.");
    const rows = await loadBuchungen(von, bis);
    const ende = new Date(new Date(dayEndExclusiveIso(bis)).getTime() - 1).toISOString();
    const { data, error } = await supabase.rpc("bestand_zum", { p_zeit: ende });
    if (error) throw error;
    const bestand = new Map<string, number>(((data as any[]) || []).map((r) => [r.variant_id, Number(r.bestand)]));
    return { von, bis, rows, bestand, kosten: berechneKosten(rows, lager, von, bis) };
  }

  async function excel() {
    setBusy("excel");
    setErr(null);
    setOk(null);
    try {
      const d = await laden();
      const XLSX = await import("xlsx");
      const wb = XLSX.utils.book_new();

      const buch = [
        ["Datum", "Uhrzeit", "Person", "Buchungsart", "Schicht", "Artikelnummer", "Klartext", "Kategorie", "Farbe", "Größe", "Menge", "Einheit", "Preis/Einheit (€)", "Wert (€)", "Charge Ablauf", "Begründung", "Notiz"],
        ...d.rows.map((r) => [
          fmtDate(r.created_at),
          fmtTime(r.created_at),
          r.user_name,
          ART_TEXT[r.kind] || r.kind,
          r.shift ? `Schicht ${r.shift}` : "",
          r.article_no,
          r.article_name,
          r.category_name,
          r.color || "",
          r.size || "",
          r.quantity,
          r.unit_name,
          r.preis ?? "",
          r.preis !== null ? Math.round(r.quantity * r.preis * 100) / 100 : "ohne Preis",
          r.expiry_date ? fmtDay(r.expiry_date) : "",
          r.reason || "",
          r.note || "",
        ]),
      ];
      addSheet(XLSX, wb, "Buchungen", buch, [11, 7, 10, 14, 10, 14, 34, 18, 10, 8, 8, 9, 13, 11, 13, 26, 26]);
      addSheet(XLSX, wb, `Bestand ${fmtDay(d.bis)}`.slice(0, 31), bestandRows(lager!, d), [14, 34, 18, 10, 8, 10, 9, 11, 13, 14, 18]);
      addSheet(XLSX, wb, "Warnliste (aktuell)", warnRows(lager!), [18, 14, 34, 10, 8, 10, 12, 18, 16]);
      addSheet(XLSX, wb, "Kosten", kostenRows(d.kosten), [26, 16]);

      XLSX.writeFile(wb, `${dateiname}.xlsx`);
      setOk("Excel-Datei wurde heruntergeladen.");
    } catch (e) {
      setErr(errText(e));
    }
    setBusy(null);
  }

  async function pdf() {
    setBusy("pdf");
    setErr(null);
    setOk(null);
    try {
      const d = await laden();
      const { doc, y } = await newPdf(`Lagerbericht ${titel}`, `Zeitraum ${fmtDay(d.von)} – ${fmtDay(d.bis)} · ${d.rows.length} Buchungen`, true);
      let yy = await table(
        doc,
        y,
        ["Datum", "Zeit", "Person", "Art", "Schicht", "Art.-Nr.", "Klartext", "Farbe", "Größe", "Menge", "Preis", "Wert", "Begründung/Notiz"],
        d.rows.map((r) => [
          fmtDate(r.created_at),
          fmtTime(r.created_at),
          r.user_name,
          ART_TEXT[r.kind] || r.kind,
          r.shift ? String(r.shift) : "",
          r.article_no,
          r.article_name,
          r.color || "",
          r.size || "",
          `${r.quantity > 0 ? "+" : ""}${fmtNum(r.quantity)} ${r.unit_name}`,
          r.preis !== null ? fmtEuro(r.preis) : "",
          r.preis !== null ? fmtEuro(r.quantity * r.preis) : "ohne Preis",
          [r.reason, r.note, r.expiry_date ? `Ablauf ${fmtDay(r.expiry_date)}` : ""].filter(Boolean).join(" · "),
        ]),
        { columnStyles: { 9: { halign: "right" }, 10: { halign: "right" }, 11: { halign: "right" } } }
      );

      doc.addPage();
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      doc.setTextColor(0, 30, 80);
      doc.text(`Bestand am ${fmtDay(d.bis)}`, 10, 15);
      const bst = bestandRows(lager!, d);
      yy = await table(doc, 20, bst[0] as string[], bst.slice(1).map((r) => r.map((c) => (typeof c === "number" ? fmtNum(c) : String(c)))));

      doc.addPage();
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      doc.setTextColor(0, 30, 80);
      doc.text(`Aktuelle Warnliste (Stand ${fmtDate(new Date())})`, 10, 15);
      const wr = warnRows(lager!);
      yy = await table(doc, 20, wr[0] as string[], wr.slice(1).map((r) => r.map((c) => (typeof c === "number" ? fmtNum(c) : String(c)))));

      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      doc.setTextColor(0, 30, 80);
      const kosY = yy + 12 > 180 ? (doc.addPage(), 15) : yy + 12;
      doc.text("Kostenübersicht", 10, kosY);
      const kr = kostenRows(d.kosten);
      await table(doc, kosY + 5, ["", "Betrag"], kr.slice(1).map((r) => [String(r[0]), typeof r[1] === "number" ? fmtEuro(r[1]) : String(r[1] ?? "")]), {
        tableWidth: 120,
        columnStyles: { 1: { halign: "right" } },
      });

      addPageNumbers(doc);
      doc.save(`${dateiname}.pdf`);
      setOk("PDF wurde heruntergeladen.");
    } catch (e) {
      setErr(errText(e));
    }
    setBusy(null);
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Export" sub="Alle Ein- und Ausgaben, Korrekturen, Bestand am Ende des Zeitraums, Warnliste und Kosten." />
      <div className="card mb-4 space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <button className="pick" aria-pressed={modus === "monat"} onClick={() => setModus("monat")}>
            Monat
          </button>
          <button className="pick" aria-pressed={modus === "frei"} onClick={() => setModus("frei")}>
            Zeitraum frei
          </button>
        </div>
        {modus === "monat" ? (
          <Field label="Monat">
            <select className="input" value={monat} onChange={(e) => setMonat(e.target.value)}>
              {monate.map((m) => (
                <option key={m} value={m}>
                  {monthLong(m)} ({monthLabel(m)})
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Von">
              <input type="date" className="input" value={von} onChange={(e) => setVon(e.target.value)} />
            </Field>
            <Field label="Bis">
              <input type="date" className="input" value={bis} onChange={(e) => setBis(e.target.value)} />
            </Field>
          </div>
        )}
        <p className="font-semibold text-vw">Zeitraum: {titel}</p>
      </div>

      <ErrorBox text={err} />
      <OkBox text={ok} />
      <div className="grid gap-3 md:grid-cols-2">
        <button className="btn btn-primary btn-big" disabled={!!busy || !lager} onClick={excel}>
          {busy === "excel" ? "Wird erstellt …" : "📊 Excel (.xlsx)"}
        </button>
        <button className="btn btn-primary btn-big" disabled={!!busy || !lager} onClick={pdf}>
          {busy === "pdf" ? "Wird erstellt …" : "📄 PDF"}
        </button>
      </div>
      <p className="hint mt-4">
        Tipp: Einmal im Monat beide Dateien herunterladen und aufheben – das ist gleichzeitig eure Datensicherung.
      </p>
    </div>
  );
}

function addSheet(XLSX: any, wb: any, name: string, rows: any[][], widths: number[]) {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = widths.map((w) => ({ wch: w }));
  XLSX.utils.book_append_sheet(wb, ws, name.replace(/[\\/?*[\]:]/g, "-"));
}

function bestandRows(lager: Lager, d: Daten) {
  const out: (string | number)[][] = [
    ["Artikelnummer", "Klartext", "Kategorie", "Farbe", "Größe", "Bestand", "Einheit", "Mindestbestand", "Preis/Einheit (€)", "Wert (€)", "Ampel"],
  ];
  for (const a of lager.articles) {
    for (const v of a.allVariants) {
      const b = d.bestand.get(v.id) ?? 0;
      if (a.archived && b === 0) continue;
      if (v.archived && b === 0) continue;
      out.push([
        a.article_no,
        a.name + (a.archived ? " (archiviert)" : ""),
        a.category.name,
        v.color || "",
        v.size || "",
        b,
        a.unit.name,
        v.min_stock,
        a.price ?? "ohne Preis",
        a.price !== null ? Math.round(b * a.price * 100) / 100 : "ohne Preis",
        AMPEL_TEXT[ampelFor(b, v.min_stock, v.warn_orange, v.warn_rot)],
      ]);
    }
  }
  return out;
}

function warnRows(lager: Lager) {
  const out: (string | number)[][] = [
    ["Ampel", "Artikelnummer", "Klartext", "Farbe", "Größe", "Bestand", "Mindestbestand", "Bestellt", "Lieferant"],
  ];
  for (const w of getWarnungen(lager)) {
    out.push([
      AMPEL_TEXT[w.ampel],
      w.article.article_no,
      w.article.name,
      w.variant.color || "",
      w.variant.size || "",
      w.variant.stock,
      w.variant.min_stock,
      w.variant.mark ? `${fmtDate(w.variant.mark.marked_at)} von ${w.variant.mark.marked_by_name}` : "",
      [w.article.supplier, w.article.supplier_no].filter(Boolean).join(" / "),
    ]);
  }
  return out;
}

function kostenRows(k: Kosten) {
  const out: (string | number)[][] = [["Position", "Betrag (€)"]];
  out.push(["Verbrauch gesamt (Ausgaben)", round(k.gesamtVerbrauch)]);
  for (const m of k.proMonat) out.push([`Monat ${monthLabel(m.key)}`, round(m.wert)]);
  for (const c of k.proKategorie) out.push([`Kategorie ${c.name}`, round(c.wert)]);
  for (const s of k.proSchicht) out.push([s.name, round(s.wert)]);
  out.push(["Aktueller Lagerwert", round(k.lagerwert)]);
  if (k.ausgabenOhnePreis) out.push(["Ausgaben ohne Preis (nicht eingerechnet)", `${k.ausgabenOhnePreis} Buchungen`]);
  for (const o of k.ohnePreis) out.push([`ohne Preis: ${o.name} (${o.article_no})`, `${fmtNum(o.stock)} ${o.unit}`]);
  return out;
}

function round(n: number) {
  return Math.round(n * 100) / 100;
}
