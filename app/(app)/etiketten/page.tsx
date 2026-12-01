"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { useLager } from "@/lib/lager-context";
import { useQuery } from "@/lib/useQuery";
import { Article } from "@/lib/data";
import { drawLogo, downloadPdf } from "@/lib/pdf";
import { articleUrl } from "@/components/QrImage";
import { ArticleSearch } from "@/components/ArticleSearch";
import { ErrorBox, Loading, PageTitle } from "@/components/ui";

// A4-Bogen mit 8 Etiketten (2 × 4), je 105 × 74 mm – z. B. Avery Zweckform 3427
const LW = 105;
const LH = 74;
const COLS = 2;
const ROWS = 4;

export default function EtikettenPage() {
  const { lager, loading } = useLager();
  const { params, ready } = useQuery();
  const [sel, setSel] = useState<string[]>([]);
  const [startPos, setStartPos] = useState(1);
  const [rahmen, setRahmen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    const a = params.get("artikel");
    if (a) setSel((prev) => (prev.includes(a) ? prev : [...prev, a]));
  }, [ready, params]);

  if (loading && !lager) return <Loading />;
  const articles = (lager?.articles || []).filter((a) => !a.archived);
  const add = (ids: string[]) => setSel((prev) => [...prev, ...ids.filter((i) => !prev.includes(i))]);
  const chosen = sel.map((id) => lager?.articleById.get(id)).filter(Boolean) as Article[];

  async function erstellen() {
    if (!chosen.length) return;
    setBusy(true);
    setErr(null);
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({ unit: "mm", format: "a4" });
      let pos = startPos - 1;
      for (let i = 0; i < chosen.length; i++) {
        if (pos >= COLS * ROWS) {
          doc.addPage();
          pos = 0;
        }
        const a = chosen[i];
        const col = pos % COLS;
        const row = Math.floor(pos / COLS);
        const x = col * LW;
        const y = row * LH;
        await drawLabel(doc, a, x, y, rahmen);
        pos++;
      }
      downloadPdf(doc, `Etiketten_LagerBlick.pdf`);
    } catch (e: any) {
      setErr("PDF konnte nicht erstellt werden: " + (e?.message || e));
    }
    setBusy(false);
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle
        title="Etiketten drucken"
        sub="PDF mit QR-Etiketten für A4-Bögen mit 8 Etiketten (105 × 74 mm, z. B. Avery Zweckform 3427)."
      />

      <div className="card mb-4 space-y-3">
        <span className="label">Artikel auswählen</span>
        <ArticleSearch onPick={(a) => add([a.id])} placeholder="Einzelnen Artikel hinzufügen …" />
        <div>
          <span className="hint mb-1 block">Oder ganze Kategorie:</span>
          <div className="flex flex-wrap gap-2">
            {lager?.categories
              .filter((c) => !c.archived)
              .map((c) => (
                <button
                  key={c.id}
                  className="btn btn-secondary btn-small"
                  onClick={() => add(articles.filter((a) => a.category_id === c.id).map((a) => a.id))}
                >
                  + {c.name}
                </button>
              ))}
            <button className="btn btn-secondary btn-small" onClick={() => add(articles.map((a) => a.id))}>
              + Alle Artikel
            </button>
          </div>
        </div>
      </div>

      <div className="card mb-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="label !mb-0">{chosen.length} Etiketten</span>
          {chosen.length > 0 && (
            <button className="text-sm font-bold text-blau underline" onClick={() => setSel([])}>
              Alle entfernen
            </button>
          )}
        </div>
        <div className="space-y-1.5">
          {chosen.map((a) => (
            <div key={a.id} className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 px-3 py-1.5">
              <span className="truncate">
                <b>{a.article_no}</b> · {a.name}
              </span>
              <button
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xl"
                onClick={() => setSel(sel.filter((x) => x !== a.id))}
                aria-label="entfernen"
              >
                ×
              </button>
            </div>
          ))}
          {chosen.length === 0 && <p className="hint">Noch nichts ausgewählt.</p>}
        </div>
      </div>

      <div className="card mb-4 space-y-3">
        <div>
          <span className="label">Auf welchem Etikett des Bogens anfangen?</span>
          <p className="hint mb-2">Praktisch für angebrochene Bögen. Gezählt von links oben nach rechts.</p>
          <div className="grid w-48 grid-cols-2 gap-1.5">
            {Array.from({ length: 8 }, (_, i) => i + 1).map((n) => (
              <button key={n} className="pick !min-h-[44px]" aria-pressed={startPos === n} onClick={() => setStartPos(n)}>
                {n}
              </button>
            ))}
          </div>
        </div>
        <button className="pick w-full" aria-pressed={rahmen} onClick={() => setRahmen(!rahmen)}>
          {rahmen ? "✓ " : ""}Schnittlinien drucken (für normales Papier)
        </button>
      </div>

      <ErrorBox text={err} />
      <button className="btn btn-primary btn-big w-full" disabled={!chosen.length || busy} onClick={erstellen}>
        {busy ? "PDF wird erstellt …" : "🏷️ PDF erstellen"}
      </button>
      <p className="hint mt-2">Beim Drucken „Tatsächliche Größe“ bzw. „100 %“ wählen (nicht „An Seite anpassen“).</p>
    </div>
  );
}

async function drawLabel(doc: any, a: Article, x: number, y: number, rahmen: boolean) {
  if (rahmen) {
    doc.setDrawColor(180, 180, 180);
    doc.setLineWidth(0.2);
    doc.rect(x + 0.5, y + 0.5, LW - 1, LH - 1);
  }
  const qr = await QRCode.toDataURL(articleUrl(a.id), { margin: 0, width: 700, errorCorrectionLevel: "M" });
  const qrSize = 52;
  doc.addImage(qr, "PNG", x + 6, y + (LH - qrSize) / 2, qrSize, qrSize);

  // Logo rechts oben
  drawLogo(doc, x + LW - 6 - 15, y + 6, 10);

  const tx = x + 63;
  const tw = LW - 63 - 5;
  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "bold");
  let fs = 17;
  doc.setFontSize(fs);
  while (doc.getTextWidth(a.article_no) > tw && fs > 9) {
    fs -= 1;
    doc.setFontSize(fs);
  }
  doc.text(a.article_no, tx, y + 24);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  const lines: string[] = doc.splitTextToSize(a.name, tw).slice(0, 5);
  doc.text(lines, tx, y + 31);

  if (a.location) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    const loc: string[] = doc.splitTextToSize(a.location, tw).slice(0, 2);
    doc.text(loc, tx, y + LH - 9 - (loc.length - 1) * 4.5);
  }
  // Streifen unten
  doc.setFillColor(0, 114, 206);
  doc.rect(x + 6, y + LH - 5.5, LW - 12, 1.2, "F");
  doc.setFillColor(227, 6, 19);
  doc.rect(x + 6, y + LH - 3.8, LW - 12, 1.2, "F");
}
