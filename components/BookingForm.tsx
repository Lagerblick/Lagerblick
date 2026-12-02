"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase, errText } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { useLager } from "@/lib/lager-context";
import { useQuery } from "@/lib/useQuery";
import { loadRecent } from "@/lib/recent";
import { Article, Variant, variantLabel, num, packName, inPacks, bestandText } from "@/lib/data";
import { ampelFor } from "@/lib/ampel";
import { fmtDay, fmtNum, fmtShort, parseNum, todayBerlin } from "@/lib/format";
import { ArticleBrowser } from "./ArticleBrowser";
import { VariantPicker, autoVariant } from "./VariantPicker";
import { AmpelBadge, BestelltIcon } from "./Ampel";
import { ErrorBox, Loading, MengeInput, OkBox, PageTitle } from "./ui";

type Art = "eingang" | "ausgabe" | "korrektur";

const TITEL: Record<Art, string> = { eingang: "Eingang buchen", ausgabe: "Ausgabe buchen", korrektur: "Bestandskorrektur" };
const SUB: Record<Art, string> = {
  eingang: "Ware kommt ins Lager",
  ausgabe: "Ware wird ausgegeben",
  korrektur: "Tatsächlichen Bestand eintragen – mit Begründung",
};

type Ergebnis = { text: string; bestand: number; article: Article; variant: Variant };
type SammelItem = { variant_id: string; menge: number };
const SAMMEL_KEY = "lb-sammel-ausgabe";

export default function BookingForm({ art }: { art: Art }) {
  const router = useRouter();
  const { session } = useAuth();
  const { lager, loading, reload } = useLager();
  const { params, ready } = useQuery();

  const [articleId, setArticleId] = useState<string | null>(null);
  const [color, setColor] = useState<string | null>(null);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [menge, setMenge] = useState("1");
  const [schicht, setSchicht] = useState<number | null>(null);
  const [notiz, setNotiz] = useState("");
  const [ablauf, setAblauf] = useState("");
  const [chargeId, setChargeId] = useState<string | null>(null);
  const [neueCharge, setNeueCharge] = useState(false);
  const [grund, setGrund] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ergebnis, setErgebnis] = useState<Ergebnis | null>(null);
  const [liste, setListe] = useState<SammelItem[]>([]);
  const [sammelNotiz, setSammelNotiz] = useState("");
  const [sammelErgebnis, setSammelErgebnis] = useState<string[] | null>(null);
  const [hinweis, setHinweis] = useState<string | null>(null);
  const [recent, setRecent] = useState<{ zuletzt: string[]; haeufig: string[] }>({ zuletzt: [], haeufig: [] });
  const [initDone, setInitDone] = useState(false);
  const [inPack, setInPack] = useState(false);

  const article = articleId && lager ? lager.articleById.get(articleId) || null : null;
  const variant = variantId && lager ? lager.variantById.get(variantId) || null : null;

  // Letzte Schicht auf diesem Gerät merken
  useEffect(() => {
    if (art !== "ausgabe") return;
    try {
      const s = localStorage.getItem("lb-schicht");
      if (s) setSchicht(Number(s) || null);
    } catch {}
  }, [art]);

  // Sammel-Ausgabe auf diesem Gerät merken
  useEffect(() => {
    if (art !== "ausgabe") return;
    try {
      const v = JSON.parse(localStorage.getItem(SAMMEL_KEY) || "[]");
      if (Array.isArray(v)) setListe(v);
    } catch {}
  }, [art]);
  function saveListe(l: SammelItem[]) {
    setListe(l);
    try {
      localStorage.setItem(SAMMEL_KEY, JSON.stringify(l));
    } catch {}
  }

  // Zuletzt / häufig benutzt
  useEffect(() => {
    if (!session?.user?.id || art === "korrektur") return;
    loadRecent(session.user.id, art).then(setRecent);
  }, [session?.user?.id, art]);

  // Artikel aus der Adresse übernehmen (z. B. nach QR-Scan)
  useEffect(() => {
    if (!ready || !lager || initDone) return;
    setInitDone(true);
    const a = params.get("artikel");
    const v = params.get("variante");
    if (a && lager.articleById.get(a)) {
      pickArticle(lager.articleById.get(a)!);
      if (v && lager.variantById.get(v)) {
        const vv = lager.variantById.get(v)!;
        setColor(vv.color);
        setVariantId(vv.id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, lager, initDone]);

  function pickArticle(a: Article) {
    setHinweis(null);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
    setArticleId(a.id);
    setError(null);
    setChargeId(null);
    setNeueCharge(false);
    setAblauf("");
    const auto = autoVariant(a);
    setColor(auto?.color ?? null);
    setVariantId(auto?.id ?? null);
    setMenge(art === "korrektur" && auto ? String(auto.stock).replace(".", ",") : "1");
    // Beim Eingang standardmäßig in Kartons buchen, wenn hinterlegt
    setInPack(art === "eingang" && !!a.pack_size);
  }

  function reset(keepArticle: boolean) {
    setErgebnis(null);
    setError(null);
    setNotiz("");
    setGrund("");
    setAblauf("");
    setChargeId(null);
    setNeueCharge(false);
    setMenge("1");
    if (!keepArticle) {
      setArticleId(null);
      setColor(null);
      setVariantId(null);
    }
  }

  const batchesMitBestand = useMemo(() => (variant ? variant.batches.filter((b) => b.stock > 0) : []), [variant]);
  const vorschlag = batchesMitBestand[0] || null;
  const packAktiv = !!article?.pack_size && art !== "korrektur" && inPack;
  const mengeEingabe = parseNum(menge);
  // Tatsächliche Menge in der Grundeinheit (bei Kartons: Anzahl × Inhalt)
  const mengeNum = mengeEingabe === null ? null : packAktiv ? Math.round(mengeEingabe * article!.pack_size! * 100) / 100 : mengeEingabe;
  const bestand = variant?.stock ?? 0;

  // Bei Korrektur: aktueller Bestand der gewählten Charge/Variante vorbelegen
  useEffect(() => {
    if (art !== "korrektur" || !variant) return;
    if (article?.isFilter && chargeId) {
      const b = variant.batches.find((x) => x.batch_id === chargeId);
      setMenge(String(b?.stock ?? 0).replace(".", ","));
    } else if (!article?.isFilter) {
      setMenge(String(variant.stock).replace(".", ","));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variantId, chargeId, art]);

  let blocker: string | null = null;
  if (!article) blocker = "Bitte Artikel wählen.";
  else if (!variant) blocker = article.has_colors ? "Bitte Farbe und Größe wählen." : "Bitte Größe wählen.";
  else if (mengeNum === null) blocker = "Bitte Menge eingeben.";
  else if (art !== "korrektur" && mengeNum <= 0) blocker = "Die Menge muss größer als 0 sein.";
  else if (art === "korrektur" && mengeNum < 0) blocker = "Der Bestand kann nicht kleiner als 0 sein.";
  else if (art === "ausgabe" && bestand <= 0) blocker = "Bestand ist 0 – Ausgabe nicht möglich.";
  else if (art === "ausgabe" && mengeNum > bestand)
    blocker = `Nicht genug Bestand: Es sind nur ${fmtNum(bestand)} vorhanden.`;
  else if (art === "ausgabe" && article.isFilter && chargeId) {
    const b = variant.batches.find((x) => x.batch_id === chargeId);
    if (b && mengeNum > b.stock) blocker = `In dieser Charge sind nur ${fmtNum(b.stock)} vorhanden.`;
  } else if (art === "eingang" && article.isFilter && !ablauf) blocker = "Bitte Ablaufdatum eingeben.";
  else if (art === "korrektur" && !grund.trim()) blocker = "Bitte eine Begründung eingeben.";
  else if (art === "korrektur" && article.isFilter && variant.batches.length > 0 && !chargeId && !(neueCharge && ablauf))
    blocker = "Bitte die Charge (Ablaufdatum) wählen.";

  const inListe = variant ? liste.filter((x) => x.variant_id === variant.id).reduce((a, x) => a + x.menge, 0) : 0;
  const listBlocker =
    blocker ||
    (art === "ausgabe" && mengeNum !== null && mengeNum + inListe > bestand
      ? `Mit der Sammel-Liste wären es ${fmtNum(mengeNum + inListe)} – es sind nur ${fmtNum(bestand)} da.`
      : null);

  function zurListe() {
    if (!article || !variant || listBlocker || mengeNum === null) return;
    const next = [...liste];
    const ex = next.find((x) => x.variant_id === variant.id);
    if (ex) ex.menge = Math.round((ex.menge + mengeNum) * 100) / 100;
    else next.push({ variant_id: variant.id, menge: mengeNum });
    saveListe(next);
    const vl = variantLabel(variant);
    setHinweis(`${fmtNum(mengeNum)} ${article.unit.name} ${article.name}${vl ? " · " + vl : ""} zur Sammel-Ausgabe hinzugefügt.`);
    reset(false);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function sammelAusgeben() {
    if (!liste.length || !lager) return;
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.rpc("buchen_mehrere", {
      p_items: liste,
      p_schicht: schicht,
      p_notiz: sammelNotiz.trim() || null,
    });
    setBusy(false);
    if (error) {
      setError(errText(error));
      return;
    }
    try {
      if (schicht) localStorage.setItem("lb-schicht", String(schicht));
      else localStorage.removeItem("lb-schicht");
    } catch {}
    const neu = new Map<string, number>(((data as any[]) || []).map((r) => [r.variant_id, num(r.bestand)]));
    const zeilen = liste.map((x) => {
      const v = lager.variantById.get(x.variant_id);
      const a = v ? lager.articleById.get(v.article_id) : null;
      const vl = v ? variantLabel(v) : "";
      return `${fmtNum(x.menge)} ${a?.unit.name ?? ""} ${a?.name ?? "?"}${vl ? " · " + vl : ""} – neuer Bestand ${fmtNum(neu.get(x.variant_id) ?? 0)}`;
    });
    saveListe([]);
    setSammelNotiz("");
    setHinweis(null);
    setSammelErgebnis(zeilen);
    reload();
  }

  async function submit() {
    if (!article || !variant || blocker) return;
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.rpc("buchen", {
      p_variant_id: variant.id,
      p_art: art,
      p_menge: mengeNum,
      p_schicht: art === "ausgabe" ? schicht : null,
      p_notiz: notiz.trim() || null,
      p_ablauf: (art === "eingang" && article.isFilter) || (art === "korrektur" && neueCharge) ? ablauf || null : null,
      p_charge_id: art !== "eingang" && article.isFilter && !neueCharge ? chargeId : null,
      p_begruendung: art === "korrektur" ? grund.trim() : null,
    });
    setBusy(false);
    if (error) {
      setError(errText(error));
      return;
    }
    if (art === "ausgabe") {
      try {
        if (schicht) localStorage.setItem("lb-schicht", String(schicht));
        else localStorage.removeItem("lb-schicht");
      } catch {}
    }
    const neu = num((data as any)?.bestand);
    const vl = variantLabel(variant);
    const name = `${article.name}${vl ? " · " + vl : ""}`;
    const text =
      art === "eingang"
        ? `Eingang gebucht: ${fmtNum(mengeNum)} ${article.unit.name} ${name}`
        : art === "ausgabe"
          ? `Ausgabe gebucht: ${fmtNum(mengeNum)} ${article.unit.name} ${name}`
          : `Korrektur gebucht: ${name}`;
    setErgebnis({ text, bestand: neu, article, variant });
    reload();
  }

  if (loading && !lager) return <Loading />;

  // ---------- Erfolgsanzeige Sammel-Ausgabe ----------
  if (sammelErgebnis) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageTitle title="Sammel-Ausgabe" />
        <div className="card border-2 border-[#9cc9aa] bg-[#eef8f1]">
          <div className="text-4xl">✓</div>
          <p className="mt-2 text-xl font-extrabold text-[#14532d]">{sammelErgebnis.length} Positionen ausgegeben</p>
          <ul className="mt-2 space-y-1">
            {sammelErgebnis.map((z, i) => (
              <li key={i} className="font-semibold">
                • {z}
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <button className="btn btn-primary" onClick={() => setSammelErgebnis(null)}>
            Weitere Ausgabe
          </button>
          <button className="btn btn-secondary" onClick={() => router.push("/")}>
            Zur Startseite
          </button>
        </div>
      </div>
    );
  }

  // ---------- Erfolgsanzeige ----------
  if (ergebnis) {
    const amp = ampelFor(ergebnis.bestand, ergebnis.variant.min_stock, ergebnis.variant.warn_orange, ergebnis.variant.warn_rot);
    return (
      <div>
        <PageTitle title={TITEL[art]} />
        <div className="card border-2 border-[#9cc9aa] bg-[#eef8f1]">
          <div className="text-4xl">✓</div>
          <p className="mt-2 text-xl font-extrabold text-[#14532d]">{ergebnis.text}</p>
          <p className="mt-2 text-lg">
            Neuer Bestand:{" "}
            <b>
              {fmtNum(ergebnis.bestand)} {ergebnis.article.unit.name}
            </b>
          </p>
          {amp !== "ok" && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <AmpelBadge ampel={amp} />
              <Link href="/bestellliste" className="font-bold text-blau underline">
                Zur Bestellliste
              </Link>
            </div>
          )}
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <button className="btn btn-primary" onClick={() => reset(true)}>
            Gleicher Artikel nochmal
          </button>
          <button className="btn btn-secondary" onClick={() => reset(false)}>
            Anderer Artikel
          </button>
          <button className="btn btn-secondary" onClick={() => router.push("/")}>
            Zur Startseite
          </button>
        </div>
      </div>
    );
  }

  const recentArticles = (ids: string[]) =>
    ids.map((id) => lager?.articleById.get(id)).filter((a): a is Article => !!a && !a.archived);

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title={TITEL[art]} sub={SUB[art]} />
      <OkBox text={hinweis} />

      {/* ---------- Sammel-Ausgabe ---------- */}
      {art === "ausgabe" && liste.length > 0 && (
        <div className="card mb-5 border-2 border-blau">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold text-vw">Sammel-Ausgabe ({liste.length})</h2>
            <button className="text-sm font-bold text-blau underline" onClick={() => window.confirm("Liste leeren?") && saveListe([])}>
              Liste leeren
            </button>
          </div>
          <div className="space-y-2">
            {liste.map((x) => {
              const v = lager?.variantById.get(x.variant_id);
              const a = v ? lager?.articleById.get(v.article_id) : null;
              return (
                <div key={x.variant_id} className="flex items-center justify-between gap-2 rounded-xl border border-gray-200 p-2">
                  <div className="min-w-0">
                    <div className="font-bold text-vw">
                      {a?.name ?? "?"}
                      {v && variantLabel(v) && <span className="text-gray-700"> · {variantLabel(v)}</span>}
                    </div>
                    <div className="hint">
                      {fmtNum(x.menge)} {a?.unit.name} · im Lager {fmtNum(v?.stock ?? 0)}
                    </div>
                  </div>
                  <button
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border-2 border-gray-300 text-xl"
                    aria-label="Entfernen"
                    onClick={() => saveListe(liste.filter((y) => y.variant_id !== x.variant_id))}
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>
          {!article && (
            <div className="mt-4 space-y-3">
              <div>
                <span className="label">Schicht (freiwillig)</span>
                <div className="grid grid-cols-4 gap-2">
                  {[1, 2, 3].map((sch) => (
                    <button
                      key={sch}
                      type="button"
                      className="pick"
                      aria-pressed={schicht === sch}
                      onClick={() => setSchicht(schicht === sch ? null : sch)}
                    >
                      Schicht {sch}
                    </button>
                  ))}
                  <button type="button" className="pick text-sm" aria-pressed={schicht === null} onClick={() => setSchicht(null)}>
                    keine Angabe
                  </button>
                </div>
              </div>
              <input
                className="input"
                value={sammelNotiz}
                onChange={(e) => setSammelNotiz(e.target.value)}
                placeholder="Notiz für alle (freiwillig)"
              />
              <ErrorBox text={error} />
              <button className="btn btn-big btn-ausgabe w-full" disabled={busy} onClick={sammelAusgeben}>
                {busy ? "Wird gebucht …" : `⬆ Alle ${liste.length} ausgeben`}
              </button>
              <p className="hint text-center">Oder unten noch einen Artikel dazunehmen.</p>
            </div>
          )}
        </div>
      )}

      {/* ---------- 1. Artikel ---------- */}
      {!article ? (
        <div className="space-y-5">
          {recentArticles(recent.zuletzt).length > 0 && (
            <Chips title="Zuletzt benutzt" list={recentArticles(recent.zuletzt)} onPick={pickArticle} />
          )}
          {recentArticles(recent.haeufig).length > 0 && (
            <Chips title="Häufig benutzt" list={recentArticles(recent.haeufig)} onPick={pickArticle} />
          )}
          <Link href={`/scannen`} className="btn btn-secondary w-full">
            📷 QR-Code scannen
          </Link>
          <div>
            <span className="label">Alle Artikel</span>
            <ArticleBrowser onPick={pickArticle} />
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="card flex items-start justify-between gap-3">
            <div>
              <div className="text-xl font-extrabold text-vw">{article.name}</div>
              <div className="hint">
                Nr. {article.article_no} · {article.category.name}
                {article.location ? ` · ${article.location}` : ""}
              </div>
              {variant && (
                <div className="mt-1 font-semibold">
                  {variantLabel(variant) && <span>{variantLabel(variant)} · </span>}
                  Bestand {bestandText(article, variant.stock).gross}
                </div>
              )}
            </div>
            <button className="btn btn-secondary btn-small" onClick={() => reset(false)}>
              Ändern
            </button>
          </div>

          {(article.has_colors || article.has_sizes) && (
            <VariantPicker
              article={article}
              color={color}
              variantId={variantId}
              onColor={(c) => {
                setColor(c);
                setChargeId(null);
              }}
              onVariant={(v) => {
                setVariantId(v?.id ?? null);
                setChargeId(null);
              }}
            />
          )}
          {article.variants.length === 0 && (
            <ErrorBox text="Dieser Artikel hat keine aktiven Farben/Größen. Bitte auf der Artikelseite hinzufügen." />
          )}

          {variant && (
            <>
              {variant.mark && (
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-blau">
                  <BestelltIcon /> Bestellt am {fmtShort(variant.mark.marked_at)} von {variant.mark.marked_by_name}
                </div>
              )}

              {/* Ausgabe bei Bestand 0 gesperrt */}
              {art === "ausgabe" && bestand <= 0 && (
                <div className="rounded-xl border-2 border-a-rot bg-[#fdf1f1] p-4">
                  <AmpelBadge ampel="rot" />
                  <p className="mt-2 text-lg font-extrabold text-a-rot">Bestand ist 0 – dieser Artikel muss jetzt bestellt werden!</p>
                  <p className="hint mt-1">
                    Falls doch noch Ware da ist, bitte eine Bestandskorrektur machen.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link className="btn btn-secondary btn-small" href={`/korrektur?artikel=${article.id}&variante=${variant.id}`}>
                      Bestandskorrektur
                    </Link>
                    <Link className="btn btn-secondary btn-small" href="/bestellliste">
                      Zur Bestellliste
                    </Link>
                  </div>
                </div>
              )}

              {/* Filter: Chargen */}
              {article.isFilter && art === "ausgabe" && bestand > 0 && (
                <div>
                  <span className="label">Charge (Ablaufdatum)</span>
                  <div className="space-y-2">
                    {batchesMitBestand.map((b, i) => (
                      <button
                        key={b.batch_id}
                        type="button"
                        className="pick w-full !flex-row !justify-between"
                        aria-pressed={chargeId ? chargeId === b.batch_id : i === 0}
                        onClick={() => setChargeId(i === 0 ? null : b.batch_id)}
                      >
                        <span>Ablauf {fmtDay(b.expiry_date)}</span>
                        <span className="text-sm">
                          {fmtNum(b.stock)} {article.unit.name}
                          {i === 0 ? " · Vorschlag (läuft zuerst ab)" : ""}
                        </span>
                      </button>
                    ))}
                  </div>
                  {!chargeId && vorschlag && mengeNum && mengeNum > vorschlag.stock && (
                    <p className="hint mt-1">Die Menge wird automatisch auf mehrere Chargen verteilt (früheste zuerst).</p>
                  )}
                </div>
              )}

              {article.isFilter && art === "eingang" && (
                <div>
                  <span className="label">Ablaufdatum dieser Lieferung *</span>
                  <input
                    type="date"
                    className="input"
                    value={ablauf}
                    min={todayBerlin()}
                    onChange={(e) => setAblauf(e.target.value)}
                  />
                  {ablauf && <p className="hint mt-1">Ablauf: {fmtDay(ablauf)}</p>}
                  {variant.batches.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <span className="hint w-full">Gleiches Datum wie eine vorhandene Charge:</span>
                      {variant.batches.map((b) => (
                        <button
                          key={b.batch_id}
                          type="button"
                          className="pick !min-h-[44px] text-sm"
                          aria-pressed={ablauf === b.expiry_date}
                          onClick={() => setAblauf(b.expiry_date)}
                        >
                          {fmtDay(b.expiry_date)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {article.isFilter && art === "korrektur" && (
                <div>
                  <span className="label">Welche Charge?</span>
                  <div className="space-y-2">
                    {variant.batches.map((b) => (
                      <button
                        key={b.batch_id}
                        type="button"
                        className="pick w-full !flex-row !justify-between"
                        aria-pressed={!neueCharge && chargeId === b.batch_id}
                        onClick={() => {
                          setNeueCharge(false);
                          setChargeId(b.batch_id);
                        }}
                      >
                        <span>Ablauf {fmtDay(b.expiry_date)}</span>
                        <span className="text-sm">
                          System: {fmtNum(b.stock)} {article.unit.name}
                        </span>
                      </button>
                    ))}
                    <button
                      type="button"
                      className="pick w-full"
                      aria-pressed={neueCharge}
                      onClick={() => {
                        setNeueCharge(true);
                        setChargeId(null);
                        setMenge("1");
                      }}
                    >
                      + Charge mit anderem Ablaufdatum
                    </button>
                    {neueCharge && (
                      <input type="date" className="input" value={ablauf} onChange={(e) => setAblauf(e.target.value)} />
                    )}
                  </div>
                </div>
              )}

              {!(art === "ausgabe" && bestand <= 0) && (
                <>
                  <div>
                    <span className="label">
                      {art === "korrektur" ? "Tatsächlicher Bestand (gezählt)" : "Menge"}
                    </span>
                    {article.pack_size && art !== "korrektur" && (
                      <div className="mb-2 grid grid-cols-2 gap-2">
                        <button type="button" className="pick !min-h-[48px] text-base" aria-pressed={!inPack} onClick={() => setInPack(false)}>
                          in {article.unit.name}
                        </button>
                        <button type="button" className="pick !min-h-[48px] text-base" aria-pressed={inPack} onClick={() => setInPack(true)}>
                          in {packName(article)} (à {fmtNum(article.pack_size)})
                        </button>
                      </div>
                    )}
                    <MengeInput value={menge} onChange={setMenge} unit={packAktiv ? packName(article) : article.unit.name} />
                    {packAktiv && mengeNum !== null && (
                      <p className="mt-1 font-semibold text-vw">
                        = {fmtNum(mengeNum)} {article.unit.name}
                      </p>
                    )}
                    {!packAktiv && article.pack_size && art !== "korrektur" && mengeNum !== null && mengeNum > 0 && (
                      <p className="hint mt-1">{inPacks(article, mengeNum)}</p>
                    )}
                    {art === "korrektur" && mengeNum !== null && (
                      <p className="hint mt-1">
                        Im System:{" "}
                        {fmtNum(
                          article.isFilter && chargeId
                            ? variant.batches.find((b) => b.batch_id === chargeId)?.stock ?? 0
                            : article.isFilter && neueCharge
                              ? 0
                              : variant.stock
                        )}{" "}
                        {article.unit.name}
                      </p>
                    )}
                  </div>

                  {art === "ausgabe" && (
                    <div>
                      <span className="label">Schicht (freiwillig)</span>
                      <div className="grid grid-cols-4 gap-2">
                        {[1, 2, 3].map((s) => (
                          <button
                            key={s}
                            type="button"
                            className="pick"
                            aria-pressed={schicht === s}
                            onClick={() => setSchicht(schicht === s ? null : s)}
                          >
                            Schicht {s}
                          </button>
                        ))}
                        <button type="button" className="pick text-sm" aria-pressed={schicht === null} onClick={() => setSchicht(null)}>
                          keine Angabe
                        </button>
                      </div>
                    </div>
                  )}

                  {art === "korrektur" && (
                    <label className="block">
                      <span className="label">Begründung *</span>
                      <input
                        className="input"
                        value={grund}
                        onChange={(e) => setGrund(e.target.value)}
                        placeholder="z. B. Zählfehler, beschädigt, falsch gebucht …"
                      />
                    </label>
                  )}

                  <label className="block">
                    <span className="label">Notiz (freiwillig)</span>
                    <input
                      className="input"
                      value={notiz}
                      onChange={(e) => setNotiz(e.target.value)}
                      placeholder={art === "eingang" ? "z. B. Lieferschein-Nr." : ""}
                    />
                  </label>

                  <ErrorBox text={error} />
                  {blocker && mengeNum !== null && <p className="font-semibold text-[#7d1414]">{blocker}</p>}

                  <button
                    className={`btn btn-big w-full ${art === "ausgabe" ? "btn-ausgabe" : "btn-eingang"}`}
                    disabled={!!blocker || busy}
                    onClick={submit}
                  >
                    {busy
                      ? "Wird gebucht …"
                      : art === "eingang"
                        ? `⬇ Eingang buchen`
                        : art === "ausgabe"
                          ? `⬆ Ausgabe buchen`
                          : "Korrektur buchen"}
                  </button>
                  {art === "ausgabe" && (
                    <>
                      <button className="btn btn-secondary w-full" disabled={!!listBlocker || busy} onClick={zurListe}>
                        ➕ Zur Sammel-Ausgabe hinzufügen
                      </button>
                      {listBlocker && !blocker && <p className="font-semibold text-[#7d1414]">{listBlocker}</p>}
                      <p className="hint text-center">Mehrere Sachen auf einmal? Erst alles zur Sammel-Ausgabe hinzufügen, dann oben „Alle ausgeben“.</p>
                    </>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Chips({ title, list, onPick }: { title: string; list: Article[]; onPick: (a: Article) => void }) {
  return (
    <div>
      <span className="label">{title}</span>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
        {list.map((a) => (
          <button
            key={a.id}
            type="button"
            className="pick !items-start !justify-start text-left"
            onClick={() => onPick(a)}
          >
            <span className="line-clamp-2 text-base leading-tight">{a.name}</span>
            <span className="text-xs font-semibold opacity-70">Nr. {a.article_no}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
