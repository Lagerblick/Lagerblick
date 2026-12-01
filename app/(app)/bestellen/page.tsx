"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase, errText } from "@/lib/supabase";
import { useLager } from "@/lib/lager-context";
import { useQuery } from "@/lib/useQuery";
import { Article, Variant, variantLabel, packName } from "@/lib/data";
import { fmtNum, parseNum } from "@/lib/format";
import { ArticleRow, ArticleSearch } from "@/components/ArticleSearch";
import { VariantPicker, autoVariant } from "@/components/VariantPicker";
import { ErrorBox, Loading, MengeInput, OkBox, PageTitle } from "@/components/ui";

type CartItem = { variant_id: string; menge: number };
const KEY = "lb-warenkorb";

function loadCart(): CartItem[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
function saveCart(c: CartItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {}
}

export default function BestellenPage() {
  const { lager, loading } = useLager();
  const { params, ready } = useQuery();

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cat, setCat] = useState<string | null>(null);
  const [articleId, setArticleId] = useState<string | null>(null);
  const [color, setColor] = useState<string | null>(null);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [menge, setMenge] = useState("1");
  const [inPack, setInPack] = useState(false);
  const [notiz, setNotiz] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [initDone, setInitDone] = useState(false);

  useEffect(() => setCart(loadCart()), []);
  const updateCart = (c: CartItem[]) => {
    setCart(c);
    saveCart(c);
  };

  const article = articleId && lager ? lager.articleById.get(articleId) || null : null;
  const variant = variantId && lager ? lager.variantById.get(variantId) || null : null;

  function pick(a: Article) {
    setArticleId(a.id);
    const auto = autoVariant(a);
    setColor(auto?.color ?? null);
    setVariantId(auto?.id ?? null);
    setMenge("1");
    setInPack(!!a.pack_size);
    setOk(null);
    setErr(null);
  }

  // Nach QR-Scan: Artikel vorauswählen
  useEffect(() => {
    if (!ready || !lager || initDone) return;
    setInitDone(true);
    const a = params.get("artikel");
    if (a && lager.articleById.get(a) && !lager.articleById.get(a)!.archived) pick(lager.articleById.get(a)!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, lager, initDone]);

  const eingabe = parseNum(menge);
  const mengeNum =
    eingabe === null ? null : inPack && article?.pack_size ? Math.round(eingabe * article.pack_size * 100) / 100 : eingabe;

  function inDenKorb() {
    if (!article || !variant || !mengeNum || mengeNum <= 0) return;
    const next = [...cart];
    const ex = next.find((c) => c.variant_id === variant.id);
    if (ex) ex.menge = Math.round((ex.menge + mengeNum) * 100) / 100;
    else next.push({ variant_id: variant.id, menge: mengeNum });
    updateCart(next);
    setOk(`${fmtNum(mengeNum)} ${article.unit.name} ${article.name}${variantLabel(variant) ? " · " + variantLabel(variant) : ""} im Warenkorb.`);
    setArticleId(null);
    setVariantId(null);
    setColor(null);
  }

  async function abschicken() {
    if (!cart.length) return;
    setBusy(true);
    setErr(null);
    const { data, error } = await supabase.rpc("anforderung_anlegen", {
      p_items: cart.map((c) => ({ variant_id: c.variant_id, menge: c.menge })),
      p_notiz: notiz.trim() || null,
    });
    setBusy(false);
    if (error) return setErr(errText(error));
    updateCart([]);
    setNotiz("");
    setOk(`Bestellung Nr. ${data} wurde an das Lager geschickt.`);
  }

  const katArtikel = useMemo(
    () => (lager && cat ? lager.articles.filter((a) => !a.archived && a.category_id === cat) : []),
    [lager, cat]
  );

  if (loading && !lager) return <Loading />;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageTitle title="Beim Lager bestellen" sub="Artikel suchen, Menge eintragen, in den Warenkorb legen und abschicken." />
      <OkBox text={ok} />
      <ErrorBox text={err} />

      {/* Artikel wählen */}
      {!article ? (
        <div className="card space-y-4">
          <ArticleSearch onPick={pick} hideStock />
          <div>
            <span className="label">Oder nach Kategorie</span>
            <div className="flex flex-wrap gap-2">
              {lager?.categories
                .filter((c) => !c.archived)
                .map((c) => (
                  <button key={c.id} className="pick !min-h-[48px]" aria-pressed={cat === c.id} onClick={() => setCat(cat === c.id ? null : c.id)}>
                    {c.name}
                  </button>
                ))}
            </div>
          </div>
          {cat && (
            <div className="space-y-2">
              {katArtikel.length === 0 && <p className="hint">Keine Artikel in dieser Kategorie.</p>}
              {katArtikel.map((a) => (
                <ArticleRow key={a.id} a={a} hideStock onClick={() => pick(a)} />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="card space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xl font-extrabold text-vw">{article.name}</div>
              <div className="hint">Nr. {article.article_no}</div>
            </div>
            <button className="btn btn-secondary btn-small" onClick={() => setArticleId(null)}>
              Ändern
            </button>
          </div>
          {(article.has_colors || article.has_sizes) && (
            <VariantPicker
              article={article}
              color={color}
              variantId={variantId}
              onColor={setColor}
              onVariant={(v: Variant | null) => setVariantId(v?.id ?? null)}
              hideStock
            />
          )}
          {variant && (
            <>
              <div>
                <span className="label">Menge</span>
                {article.pack_size && (
                  <div className="mb-2 grid grid-cols-2 gap-2">
                    <button type="button" className="pick !min-h-[48px] text-base" aria-pressed={!inPack} onClick={() => setInPack(false)}>
                      in {article.unit.name}
                    </button>
                    <button type="button" className="pick !min-h-[48px] text-base" aria-pressed={inPack} onClick={() => setInPack(true)}>
                      in {packName(article)} (à {fmtNum(article.pack_size)})
                    </button>
                  </div>
                )}
                <MengeInput
                  value={menge}
                  onChange={setMenge}
                  unit={inPack && article.pack_size ? packName(article) : article.unit.name}
                />
                {inPack && article.pack_size && mengeNum !== null && (
                  <p className="mt-1 font-semibold text-vw">
                    = {fmtNum(mengeNum)} {article.unit.name}
                  </p>
                )}
              </div>
              <button className="btn btn-primary btn-big w-full" disabled={!mengeNum || mengeNum <= 0} onClick={inDenKorb}>
                🛒 In den Warenkorb
              </button>
            </>
          )}
        </div>
      )}

      {/* Warenkorb */}
      <div className="card">
        <h2 className="mb-3 text-lg font-extrabold text-vw">Warenkorb ({cart.length})</h2>
        {cart.length === 0 && <p className="hint">Noch leer.</p>}
        <div className="space-y-2">
          {cart.map((c) => {
            const v = lager?.variantById.get(c.variant_id);
            const a = v ? lager?.articleById.get(v.article_id) : null;
            return (
              <div key={c.variant_id} className="flex items-center justify-between gap-2 rounded-xl border border-gray-200 p-2">
                <div className="min-w-0">
                  <div className="font-bold text-vw">
                    {a?.name ?? "?"}
                    {v && variantLabel(v) && <span className="text-gray-700"> · {variantLabel(v)}</span>}
                  </div>
                  <div className="hint">
                    {fmtNum(c.menge)} {a?.unit.name}
                    {a?.pack_size ? ` (= ${fmtNum(Math.round((c.menge / a.pack_size) * 100) / 100)} ${packName(a)})` : ""}
                  </div>
                </div>
                <button
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border-2 border-gray-300 text-xl"
                  aria-label="Entfernen"
                  onClick={() => updateCart(cart.filter((x) => x.variant_id !== c.variant_id))}
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
        {cart.length > 0 && (
          <div className="mt-4 space-y-3">
            <label className="block">
              <span className="label">Notiz ans Lager (freiwillig)</span>
              <input className="input" value={notiz} onChange={(e) => setNotiz(e.target.value)} placeholder="z. B. bitte bis Schichtbeginn" />
            </label>
            <button className="btn btn-primary btn-big w-full" disabled={busy} onClick={abschicken}>
              {busy ? "Wird geschickt …" : "📤 Bestellung abschicken"}
            </button>
          </div>
        )}
      </div>
      <Link href="/meine-bestellungen" className="btn btn-secondary w-full">
        📋 Meine Bestellungen ansehen
      </Link>
    </div>
  );
}
