"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase, errText } from "@/lib/supabase";
import { useLager } from "@/lib/lager-context";
import { useAuth } from "@/lib/auth";
import { variantLabel } from "@/lib/data";
import { fmtNum, parseNum } from "@/lib/format";
import { QuickAdd } from "@/components/QuickAdd";
import { ErrorBox, Field, Loading, OkBox, PageTitle } from "@/components/ui";

export default function BearbeitenPage() {
  const params = useParams();
  const id = String(params?.id || "");
  const router = useRouter();
  const { lager, loading, reload } = useLager();
  const { isLeitung } = useAuth();
  const article = lager?.articleById.get(id) || null;

  const [f, setF] = useState<any>(null);
  const [mins, setMins] = useState<Record<string, string>>({});
  const [oranges, setOranges] = useState<Record<string, string>>({});
  const [rots, setRots] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  useEffect(() => {
    if (article && !f) {
      setF({
        article_no: article.article_no,
        name: article.name,
        category_id: article.category_id,
        unit_id: article.unit_id,
        location: article.location || "",
        price: article.price !== null ? String(article.price).replace(".", ",") : "",
        supplier: article.supplier || "",
        supplier_no: article.supplier_no || "",
        pack_name: article.pack_name || "Karton",
        pack_size: article.pack_size ? String(article.pack_size).replace(".", ",") : "",
        note: article.note || "",
      });
      const m: Record<string, string> = {};
      const o: Record<string, string> = {};
      const r: Record<string, string> = {};
      for (const v of article.allVariants) {
        m[v.id] = String(v.min_stock).replace(".", ",");
        o[v.id] = v.warn_orange === null ? "" : String(v.warn_orange).replace(".", ",");
        r[v.id] = v.warn_rot === null ? "" : String(v.warn_rot).replace(".", ",");
      }
      setMins(m);
      setOranges(o);
      setRots(r);
    }
  }, [article, f]);

  if ((loading && !lager) || (article && !f)) return <Loading />;
  if (!article) return <ErrorBox text="Artikel nicht gefunden." />;

  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  const newCat = lager!.categories.find((c) => c.id === f.category_id);
  const filterWechsel = !!newCat && newCat.has_expiry !== article.isFilter;

  async function save() {
    setErr(null);
    setOk(null);
    if (!f.article_no.trim()) return setErr("Bitte eine Artikelnummer eingeben.");
    if (!f.name.trim()) return setErr("Bitte einen Klartext eingeben.");
    if (f.price.trim() && parseNum(f.price) === null) return setErr("Der Preis ist keine gültige Zahl.");
    if (f.pack_size.trim() && !((parseNum(f.pack_size) ?? 0) > 0)) return setErr("Der Inhalt pro Verpackung muss größer als 0 sein.");
    if (filterWechsel && article!.stock !== 0)
      return setErr("Wechsel von/zu Filter/Atemschutz geht nur bei Bestand 0 (wegen der Ablaufdaten).");
    for (const [vid, val] of Object.entries(mins)) {
      const n = parseNum(val);
      if (n === null || n < 0) return setErr("Bitte gültige Mindestbestände (Gelb) eingeben – 0 oder mehr.");
      const o = (oranges[vid] || "").trim() ? parseNum(oranges[vid]) : null;
      const r = (rots[vid] || "").trim() ? parseNum(rots[vid]) : null;
      if ((oranges[vid] || "").trim() && (o === null || o < 0)) return setErr("Orange-Grenze ist keine gültige Zahl.");
      if ((rots[vid] || "").trim() && (r === null || r < 0)) return setErr("Rot-Grenze ist keine gültige Zahl.");
      const oo = o ?? n / 2;
      const rr = r ?? 0;
      if (rr > oo || oo > n) return setErr("Die Grenzen müssen so sein: Rot ≤ Orange ≤ Gelb (z. B. Gelb 250, Orange 150, Rot 100).");
    }
    setBusy(true);
    const { error } = await supabase
      .from("articles")
      .update({
        article_no: f.article_no.trim(),
        name: f.name.trim(),
        category_id: f.category_id,
        unit_id: f.unit_id,
        location: f.location.trim() || null,
        price: f.price.trim() ? parseNum(f.price) : null,
        supplier: f.supplier.trim() || null,
        supplier_no: f.supplier_no.trim() || null,
        pack_size: f.pack_size.trim() ? parseNum(f.pack_size) : null,
        pack_name: f.pack_size.trim() ? f.pack_name.trim() || "Karton" : null,
        note: f.note.trim() || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", article!.id);
    if (error) {
      setBusy(false);
      return setErr(/unique|duplicate/i.test(error.message) ? "Diese Artikelnummer gibt es schon." : errText(error));
    }
    for (const v of article!.allVariants) {
      const n = parseNum(mins[v.id]);
      const o = (oranges[v.id] || "").trim() ? parseNum(oranges[v.id]) : null;
      const r = (rots[v.id] || "").trim() ? parseNum(rots[v.id]) : null;
      if (n !== null && (n !== v.min_stock || o !== v.warn_orange || r !== v.warn_rot)) {
        const { error: e2 } = await supabase.from("variants").update({ min_stock: n, warn_orange: o, warn_rot: r }).eq("id", v.id);
        if (e2) {
          setBusy(false);
          return setErr(errText(e2));
        }
      }
    }
    setBusy(false);
    await reload();
    router.push(`/artikel/${article!.id}`);
  }

  async function setVariantArchived(vid: string, archived: boolean) {
    setErr(null);
    const v = lager!.variantById.get(vid);
    if (archived && v && v.stock !== 0)
      return setErr("Nur Farben/Größen mit Bestand 0 können archiviert werden. Bitte vorher eine Bestandskorrektur machen.");
    const { error } = await supabase.from("variants").update({ archived }).eq("id", vid);
    if (error) return setErr(errText(error));
    setOk(archived ? "Archiviert." : "Wieder aktiv.");
    reload();
  }

  async function deleteArticle() {
    setErr(null);
    const eingabe = window.prompt(
      `„${article!.name}“ wird mit ALLEN Buchungen endgültig gelöscht.\n\nZum Bestätigen die Artikelnummer eintippen: ${article!.article_no}`
    );
    if (eingabe === null) return;
    if (eingabe.trim().toLowerCase() !== article!.article_no.toLowerCase())
      return setErr("Artikelnummer stimmt nicht – nichts gelöscht.");
    const { error } = await supabase.rpc("artikel_loeschen", { p_article_id: article!.id });
    if (error) return setErr(errText(error));
    await reload();
    router.replace("/lager");
  }

  async function deleteVariant(vid: string) {
    setErr(null);
    const v = lager!.variantById.get(vid);
    if (!window.confirm(`„${variantLabel(v!)}“ mit allen Buchungen endgültig löschen?`)) return;
    const { error } = await supabase.rpc("variante_loeschen", { p_variant_id: vid });
    if (error) return setErr(errText(error));
    setOk("Gelöscht.");
    reload();
  }

  async function setArticleArchived(archived: boolean) {
    setErr(null);
    if (archived && !window.confirm(`„${article!.name}“ wirklich archivieren? Die Historie bleibt erhalten.`)) return;
    const { error } = await supabase
      .from("articles")
      .update({ archived, updated_at: new Date().toISOString() })
      .eq("id", article!.id);
    if (error) return setErr(errText(error));
    await reload();
    router.push(`/artikel/${article!.id}`);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageTitle title="Artikel bearbeiten" back={`/artikel/${article.id}`} />

      <div className="card space-y-4">
        <Field label="Artikelnummer *">
          <input className="input" value={f.article_no} onChange={(e) => set("article_no", e.target.value)} />
        </Field>
        <Field label="Klartext *">
          <input className="input" value={f.name} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label="Kategorie">
          <select className="input" value={f.category_id} onChange={(e) => set("category_id", e.target.value)}>
            {lager!.categories
              .filter((c) => !c.archived || c.id === f.category_id)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        </Field>
        <QuickAdd table="categories" label="Neue Kategorie" onDone={async (cid) => { await reload(); set("category_id", cid); }} />
        <Field label="Einheit">
          <select className="input" value={f.unit_id} onChange={(e) => set("unit_id", e.target.value)}>
            {lager!.units
              .filter((u) => !u.archived || u.id === f.unit_id)
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
          </select>
        </Field>
        <QuickAdd table="units" label="Neue Einheit" onDone={async (uid) => { await reload(); set("unit_id", uid); }} />
        <Field label="Lagerplatz">
          <input className="input" value={f.location} onChange={(e) => set("location", e.target.value)} />
        </Field>
        <div>
          <span className="label">Verpackung (z. B. Karton)</span>
          <div className="grid grid-cols-2 gap-3">
            <input className="input" value={f.pack_name} onChange={(e) => set("pack_name", e.target.value)} placeholder="Karton" aria-label="Name der Verpackung" />
            <input className="input" inputMode="decimal" value={f.pack_size} onChange={(e) => set("pack_size", e.target.value)} placeholder="Inhalt, z. B. 50" aria-label="Inhalt pro Verpackung" />
          </div>
          <span className="hint mt-1 block">Inhalt in {article.unit.name}. Leer lassen = keine feste Verpackungsgröße.</span>
        </div>
        <Field label="Preis pro Einheit (€)">
          <input className="input" inputMode="decimal" value={f.price} onChange={(e) => set("price", e.target.value)} />
        </Field>
        <Field label="Lieferant">
          <input className="input" value={f.supplier} onChange={(e) => set("supplier", e.target.value)} />
        </Field>
        <Field label="Bestellnummer beim Lieferanten">
          <input className="input" value={f.supplier_no} onChange={(e) => set("supplier_no", e.target.value)} />
        </Field>
        <Field label="Notiz">
          <textarea className="input" value={f.note} onChange={(e) => set("note", e.target.value)} />
        </Field>
      </div>

      <div className="card">
        <h2 className="mb-1 text-lg font-extrabold text-vw">Ampel-Grenzen</h2>
        <p className="hint mb-3">
          Gelb = Mindestbestand. Orange und Rot sind freiwillig – leer lassen heißt: Orange bei der Hälfte, Rot bei 0. Beispiel
          Handschuhe: Gelb 250, Orange 150, Rot 100. Alles 0 = keine Warnung.
        </p>
        <div className="space-y-2">
          {article.allVariants.map((v) => (
            <div
              key={v.id}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2 ${
                v.archived ? "border-dashed bg-gray-50 opacity-70" : "border-gray-200"
              }`}
            >
              <div className="min-w-[120px] font-bold text-vw">
                {variantLabel(v) || "Artikel"}
                <div className="hint font-normal">Bestand {fmtNum(v.stock)}{v.archived ? " · archiviert" : ""}</div>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <label className="text-center">
                  <span className="block text-xs font-bold text-[#8a6d00]">● Gelb ab</span>
                  <input
                    className="input !w-20 !border-[#e0bc00] text-center"
                    inputMode="decimal"
                    value={mins[v.id] ?? ""}
                    onChange={(e) => setMins({ ...mins, [v.id]: e.target.value })}
                    aria-label="Gelb ab (Mindestbestand)"
                  />
                </label>
                <label className="text-center">
                  <span className="block text-xs font-bold text-a-orange">▲ Orange ab</span>
                  <input
                    className="input !w-20 !border-[#f0a060] text-center"
                    inputMode="decimal"
                    value={oranges[v.id] ?? ""}
                    placeholder={fmtNum((parseNum(mins[v.id]) ?? 0) / 2)}
                    onChange={(e) => setOranges({ ...oranges, [v.id]: e.target.value })}
                    aria-label="Orange ab"
                  />
                </label>
                <label className="text-center">
                  <span className="block text-xs font-bold text-a-rot">⛔ Rot ab</span>
                  <input
                    className="input !w-20 !border-[#d08a8a] text-center"
                    inputMode="decimal"
                    value={rots[v.id] ?? ""}
                    placeholder="0"
                    onChange={(e) => setRots({ ...rots, [v.id]: e.target.value })}
                    aria-label="Rot ab"
                  />
                </label>
                {isLeitung && (article.has_colors || article.has_sizes) && (
                  <button className="btn btn-danger btn-small" onClick={() => deleteVariant(v.id)}>
                    Löschen
                  </button>
                )}
                {(article.has_colors || article.has_sizes) &&
                  (v.archived ? (
                    <button className="btn btn-secondary btn-small" onClick={() => setVariantArchived(v.id, false)}>
                      Aktivieren
                    </button>
                  ) : (
                    <button className="btn btn-danger btn-small" onClick={() => setVariantArchived(v.id, true)}>
                      Archivieren
                    </button>
                  ))}
              </div>
            </div>
          ))}
        </div>
        <p className="hint mt-3">
          Farben/Größen: {article.has_colors ? "mit Farben" : "ohne Farben"}, {article.has_sizes ? "mit Größen" : "ohne Größen"}.
          Neue Farben/Größen fügst du auf der Artikelseite hinzu.
        </p>
      </div>

      <OkBox text={ok} />
      <ErrorBox text={err} />
      <button className="btn btn-primary btn-big w-full" disabled={busy} onClick={save}>
        {busy ? "Wird gespeichert …" : "Speichern"}
      </button>

      <div className="card">
        <h2 className="mb-1 text-lg font-extrabold text-vw">Archiv</h2>
        <p className="hint mb-3">
          Archivierte Artikel verschwinden aus Listen und Warnungen, die Historie bleibt erhalten.
        </p>
        {article.archived ? (
          <button className="btn btn-secondary w-full" onClick={() => setArticleArchived(false)}>
            Archiv aufheben
          </button>
        ) : (
          <button className="btn btn-danger w-full" onClick={() => setArticleArchived(true)}>
            Artikel archivieren
          </button>
        )}
      </div>
      {isLeitung && (
        <div className="card border-2 border-[#e7b4b4]">
          <h2 className="mb-1 text-lg font-extrabold text-[#7d1414]">Endgültig löschen</h2>
          <p className="hint mb-3">
            Löscht den Artikel komplett – mit allen Buchungen, Bestellungen und dem Verlauf. Das kann nicht rückgängig gemacht
            werden. Nur für Fehler oder Testeinträge gedacht.
          </p>
          <button className="btn btn-danger w-full" onClick={deleteArticle}>
            🗑️ Artikel endgültig löschen
          </button>
        </div>
      )}
      <Link href={`/artikel/${article.id}`} className="btn btn-secondary w-full">
        Abbrechen
      </Link>
    </div>
  );
}
