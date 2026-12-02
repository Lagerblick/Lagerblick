"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { supabase, errText } from "@/lib/supabase";
import { useLager } from "@/lib/lager-context";
import { Article, Variant, variantLabel, packLabel, grenzenText, bestandText } from "@/lib/data";
import { fmtDay, fmtEuro, fmtNum, fmtShort, parseNum, todayBerlin } from "@/lib/format";
import { compareColor, compareSize, uniqueSorted } from "@/lib/sizes";
import { markBestellt, unmarkBestellt } from "@/lib/order";
import { AmpelBadge, BestelltIcon } from "@/components/Ampel";
import { VariantMatrix } from "@/components/VariantMatrix";
import { QrImage, articleUrl } from "@/components/QrImage";
import { BuchungList, Buchung } from "@/components/BuchungList";
import { ErrorBox, Field, Loading, OkBox } from "@/components/ui";

const PAGE = 50;

export default function ArtikelPage() {
  const params = useParams();
  const id = String(params?.id || "");
  const { lager, loading, reload } = useLager();
  const article = lager?.articleById.get(id) || null;

  const [hist, setHist] = useState<Buchung[]>([]);
  const [histMore, setHistMore] = useState(false);
  const [histErr, setHistErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const loadHist = useCallback(
    async (offset: number) => {
      const { data, error } = await supabase
        .from("v_buchungen")
        .select("*")
        .eq("article_id", id)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + PAGE - 1);
      if (error) return setHistErr(errText(error));
      setHist((prev) => (offset === 0 ? (data as Buchung[]) : [...prev, ...(data as Buchung[])]));
      setHistMore((data || []).length === PAGE);
    },
    [id]
  );

  useEffect(() => {
    if (id) loadHist(0);
  }, [id, loadHist, lager]);

  if (loading && !lager) return <Loading />;
  if (!article)
    return (
      <div>
        <ErrorBox text="Artikel nicht gefunden." />
        <Link href="/lager" className="btn btn-secondary">
          Zur Lager-Übersicht
        </Link>
      </div>
    );

  const simple = !article.has_colors && !article.has_sizes;
  const single = simple ? article.variants[0] : null;

  async function toggleMark(v: Variant) {
    setErr(null);
    setMsg(null);
    const e = v.mark ? await unmarkBestellt(v.id) : await markBestellt(v.id);
    if (e) setErr(e);
    else setMsg(v.mark ? "Markierung „bestellt“ zurückgenommen." : "Als bestellt markiert.");
    reload();
  }

  const sel = selected ? lager!.variantById.get(selected) : null;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/lager" className="inline-flex min-h-[44px] items-center font-semibold text-blau">
        ← Lager-Übersicht
      </Link>

      {/* Kopf */}
      <div className="card">
        {article.archived && (
          <div className="mb-3 rounded-lg bg-gray-200 p-2 font-bold text-gray-700">Dieser Artikel ist archiviert.</div>
        )}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold text-vw">{article.name}</h1>
            <div className="mt-1 text-gray-700">
              Nr. <b>{article.article_no}</b> · {article.category.name} · Einheit: {article.unit.name}
            </div>
            {article.location && <div className="text-gray-700">Lagerplatz: <b>{article.location}</b></div>}
          </div>
          <div className="text-right">
            <div className="text-3xl font-extrabold">
              {bestandText(article, article.stock).gross}
            </div>
            {bestandText(article, article.stock).klein && <div className="hint">{bestandText(article, article.stock).klein}</div>}
            <div className="mt-1">
              <AmpelBadge ampel={article.ampel} />
            </div>
          </div>
        </div>
      </div>

      {/* Große Knöpfe */}
      {!article.archived && (
        <div className="grid grid-cols-2 gap-3">
          <Link href={`/eingang?artikel=${article.id}`} className="btn btn-big btn-eingang">
            ⬇ Eingang
          </Link>
          <Link href={`/ausgabe?artikel=${article.id}`} className="btn btn-big btn-ausgabe">
            ⬆ Ausgabe
          </Link>
          <Link href={`/korrektur?artikel=${article.id}`} className="btn btn-secondary">
            Bestandskorrektur
          </Link>
          <Link href={`/artikel/${article.id}/bearbeiten`} className="btn btn-secondary">
            ✏️ Bearbeiten
          </Link>
        </div>
      )}
      {article.archived && (
        <Link href={`/artikel/${article.id}/bearbeiten`} className="btn btn-secondary w-full">
          ✏️ Bearbeiten / Archiv aufheben
        </Link>
      )}

      <OkBox text={msg} />
      <ErrorBox text={err} />

      {/* Bestand */}
      <section className="card">
        <h2 className="mb-3 text-lg font-extrabold text-vw">Bestand</h2>
        {single && (
          <VariantLine v={single} unit={article.unit.name} onMark={toggleMark} archived={article.archived} />
        )}
        {!simple && (
          <>
            <VariantMatrix article={article} onCell={(v) => setSelected(v.id)} />
            <p className="hint mt-2">Tippe auf ein Feld für Details.</p>
            {sel && (
              <div className="mt-3 rounded-xl border-2 border-blau p-3">
                <VariantLine v={sel} unit={article.unit.name} onMark={toggleMark} archived={article.archived} showLabel />
                {!article.archived && (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Link href={`/eingang?artikel=${article.id}&variante=${sel.id}`} className="btn btn-eingang">
                      ⬇ Eingang
                    </Link>
                    <Link href={`/ausgabe?artikel=${article.id}&variante=${sel.id}`} className="btn btn-ausgabe">
                      ⬆ Ausgabe
                    </Link>
                  </div>
                )}
              </div>
            )}
            <div className="mt-4 space-y-2">
              {article.variants
                .filter((v) => v.ampel !== "ok" || v.mark)
                .map((v) => (
                  <VariantLine key={v.id} v={v} unit={article.unit.name} onMark={toggleMark} archived={article.archived} showLabel compact />
                ))}
            </div>
            {!article.archived && <AddVariant articleId={article.id} isFilter={article.isFilter} hasColors={article.has_colors} hasSizes={article.has_sizes} onDone={reload} />}
          </>
        )}
      </section>

      {/* Chargen (nur Filter) */}
      {article.isFilter && (
        <section className="card">
          <h2 className="mb-3 text-lg font-extrabold text-vw">Chargen / Ablaufdaten</h2>
          <Chargen article={article} />
        </section>
      )}

      {/* Daten */}
      <section className="card">
        <h2 className="mb-3 text-lg font-extrabold text-vw">Daten</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
          {article.pack_size && (
            <>
              <dt className="text-gray-600">Verpackung</dt>
              <dd className="font-semibold">{packLabel(article)}</dd>
            </>
          )}
          <dt className="text-gray-600">Preis pro Einheit</dt>
          <dd className="font-semibold">{article.price !== null ? fmtEuro(article.price) : "ohne Preis"}</dd>
          {article.supplier && (
            <>
              <dt className="text-gray-600">Lieferant</dt>
              <dd className="font-semibold">{article.supplier}</dd>
            </>
          )}
          {article.supplier_no && (
            <>
              <dt className="text-gray-600">Bestell-Nr. Lieferant</dt>
              <dd className="font-semibold">{article.supplier_no}</dd>
            </>
          )}
          {article.note && (
            <>
              <dt className="text-gray-600">Notiz</dt>
              <dd className="whitespace-pre-wrap">{article.note}</dd>
            </>
          )}
        </dl>
      </section>

      {/* QR-Code */}
      <section className="card flex flex-wrap items-center gap-4">
        <QrImage text={articleUrl(article.id)} size={150} />
        <div>
          <h2 className="text-lg font-extrabold text-vw">QR-Code fürs Regal</h2>
          <p className="hint mb-2">Mit der Handykamera scannen → diese Seite öffnet sich.</p>
          <Link href={`/etiketten?artikel=${article.id}`} className="btn btn-secondary">
            🏷️ Etikett drucken
          </Link>
        </div>
      </section>

      {/* Historie */}
      <section>
        <h2 className="mb-2 text-lg font-extrabold text-vw">Buchungshistorie</h2>
        <ErrorBox text={histErr} />
        {hist.length === 0 && !histErr && <p className="hint">Noch keine Buchungen.</p>}
        <BuchungList rows={hist} showArticle={false} />
        {histMore && (
          <button className="btn btn-secondary mt-3 w-full" onClick={() => loadHist(hist.length)}>
            Ältere Buchungen laden
          </button>
        )}
      </section>
    </div>
  );
}

function VariantLine({
  v,
  unit,
  onMark,
  archived,
  showLabel,
  compact,
}: {
  v: Variant;
  unit: string;
  onMark: (v: Variant) => void;
  archived: boolean;
  showLabel?: boolean;
  compact?: boolean;
}) {
  const label = variantLabel(v);
  const { lager } = useLager();
  const art = lager?.articleById.get(v.article_id);
  const bt = art ? bestandText(art, v.stock) : { gross: `${fmtNum(v.stock)} ${unit}`, klein: null };
  return (
    <div className={compact ? "rounded-xl border border-gray-200 p-2" : ""}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          {showLabel && label && <div className="font-extrabold text-vw">{label}</div>}
          <div>
            Bestand <b>{bt.gross}</b>
            {bt.klein && <span className="hint"> ({bt.klein.replace("= ", "")})</span>}
          </div>
          <div className="hint">{grenzenText(v)}</div>
        </div>
        <AmpelBadge ampel={v.ampel} />
      </div>
      {v.mark && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-blau">
          <BestelltIcon /> Bestellt am {fmtShort(v.mark.marked_at)} von {v.mark.marked_by_name}
        </div>
      )}
      {!archived && (v.ampel !== "ok" || v.mark) && (
        <button className={`btn btn-small mt-2 ${v.mark ? "btn-secondary" : "btn-primary"}`} onClick={() => onMark(v)}>
          {v.mark ? "Bestellt zurücknehmen" : "🛒 Bestellt"}
        </button>
      )}
    </div>
  );
}

function Chargen({ article }: { article: Article }) {
  const heute = todayBerlin();
  const rows = article.variants.flatMap((v) => v.batches.map((b) => ({ v, b })));
  const mitBestand = rows.filter((r) => r.b.stock > 0);
  if (mitBestand.length === 0) return <p className="hint">Keine Chargen mit Bestand.</p>;
  return (
    <table className="tbl">
      <thead>
        <tr>
          {(article.has_colors || article.has_sizes) && <th>Farbe/Größe</th>}
          <th>Ablauf</th>
          <th className="text-right">Bestand</th>
        </tr>
      </thead>
      <tbody>
        {mitBestand.map(({ v, b }) => (
          <tr key={b.batch_id} className={b.expiry_date < heute ? "bg-[#fdf1f1]" : ""}>
            {(article.has_colors || article.has_sizes) && <td>{variantLabel(v)}</td>}
            <td className="font-semibold">
              {fmtDay(b.expiry_date)} {b.expiry_date < heute && <span className="font-bold text-a-rot">⛔ abgelaufen</span>}
            </td>
            <td className="text-right font-bold">{fmtNum(b.stock)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function AddVariant({
  articleId,
  isFilter,
  hasColors,
  hasSizes,
  onDone,
}: {
  articleId: string;
  isFilter: boolean;
  hasColors: boolean;
  hasSizes: boolean;
  onDone: () => Promise<void>;
}) {
  const { lager } = useLager();
  const art = lager?.articleById.get(articleId);
  const [open, setOpen] = useState(false);
  const [color, setColor] = useState("");
  const [size, setSize] = useState("");
  const [min, setMin] = useState("");
  const [anfang, setAnfang] = useState("");
  const [ablauf, setAblauf] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const colors = uniqueSorted(art?.allVariants.map((v) => v.color) || [], compareColor);
  const sizes = uniqueSorted(art?.allVariants.map((v) => v.size) || [], compareSize);

  async function save() {
    setErr(null);
    setOk(null);
    if (hasColors && !color.trim()) return setErr("Bitte Farbe eingeben.");
    if (hasSizes && !size.trim()) return setErr("Bitte Größe eingeben.");
    const anf = parseNum(anfang) ?? 0;
    if (isFilter && anf > 0 && !ablauf) return setErr("Bitte Ablaufdatum eingeben.");
    setBusy(true);
    const { error } = await supabase.rpc("variante_anlegen", {
      p_article_id: articleId,
      p_color: hasColors ? color.trim() : null,
      p_size: hasSizes ? size.trim() : null,
      p_min: parseNum(min) ?? 0,
      p_anfang: anf,
      p_ablauf: ablauf || null,
    });
    setBusy(false);
    if (error) return setErr(errText(error));
    setOk(`${[color, size ? "Gr. " + size : ""].filter(Boolean).join(" · ")} hinzugefügt.`);
    setSize("");
    setAnfang("");
    await onDone();
  }

  if (!open)
    return (
      <button className="btn btn-secondary mt-4 w-full" onClick={() => setOpen(true)}>
        + Neue {hasColors && hasSizes ? "Farbe/Größe" : hasColors ? "Farbe" : "Größe"} hinzufügen
      </button>
    );

  return (
    <div className="mt-4 space-y-3 rounded-xl border-2 border-blau/40 bg-vw-3 p-3">
      <h3 className="font-extrabold text-vw">Neue Farbe/Größe</h3>
      {hasColors && (
        <Field label="Farbe">
          <input className="input" list="lb-colors" value={color} onChange={(e) => setColor(e.target.value)} />
          <datalist id="lb-colors">
            {colors.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
      )}
      {hasSizes && (
        <Field label="Größe" hint="Zahl wie 52 oder Buchstaben wie XL">
          <input className="input" list="lb-sizes" value={size} onChange={(e) => setSize(e.target.value)} />
          <datalist id="lb-sizes">
            {sizes.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Mindestbestand">
          <input className="input" inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} />
        </Field>
        <Field label="Anfangsbestand">
          <input className="input" inputMode="decimal" value={anfang} onChange={(e) => setAnfang(e.target.value)} />
        </Field>
      </div>
      {isFilter && (
        <Field label="Ablaufdatum (bei Anfangsbestand)">
          <input type="date" className="input" value={ablauf} onChange={(e) => setAblauf(e.target.value)} />
        </Field>
      )}
      <ErrorBox text={err} />
      <OkBox text={ok} />
      <div className="flex gap-2">
        <button className="btn btn-primary flex-1" disabled={busy} onClick={save}>
          Hinzufügen
        </button>
        <button className="btn btn-secondary" onClick={() => setOpen(false)}>
          Schließen
        </button>
      </div>
    </div>
  );
}
