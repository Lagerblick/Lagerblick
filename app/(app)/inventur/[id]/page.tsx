"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase, errText, fetchAll } from "@/lib/supabase";
import { useLager } from "@/lib/lager-context";
import { useQuery } from "@/lib/useQuery";
import { Article, Variant, variantLabel } from "@/lib/data";
import { fmtDate, fmtDateTime, fmtDay, fmtNum, parseNum } from "@/lib/format";
import { ErrorBox, Loading, OkBox, PageTitle } from "@/components/ui";

type Item = {
  key: string;
  article: Article;
  variant: Variant;
  batchId: string | null;
  expiry: string | null;
  system: number;
};

export default function InventurPage() {
  const params = useParams();
  const id = String(params?.id || "");
  const router = useRouter();
  const { lager, reload } = useLager();
  const { params: qp, ready } = useQuery();

  const [inv, setInv] = useState<any>(null);
  const [werte, setWerte] = useState<Record<string, string>>({});
  const [gespeichert, setGespeichert] = useState<Record<string, number | null>>({});
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [nurOffen, setNurOffen] = useState(false);
  const [ansicht, setAnsicht] = useState<"zaehlen" | "unterschiede">("zaehlen");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data: i, error: e1 } = await supabase.from("inventories").select("*").eq("id", id).maybeSingle();
    if (e1) return setErr(errText(e1));
    if (!i) return setErr("Inventur nicht gefunden.");
    let c: any[] = [];
    try {
      c = await fetchAll((f, t) =>
        supabase.from("inventory_counts").select("id,item_key,counted").eq("inventory_id", id).order("id").range(f, t)
      );
    } catch (e) {
      return setErr(errText(e));
    }
    setInv(i);
    const g: Record<string, number | null> = {};
    const w: Record<string, string> = {};
    for (const r of (c as any[]) || []) {
      g[r.item_key] = r.counted === null ? null : Number(r.counted);
      w[r.item_key] = r.counted === null ? "" : String(r.counted).replace(".", ",");
    }
    setGespeichert(g);
    setWerte((prev) => ({ ...w, ...prev }));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Nach Scan: ?artikel=… → nur diesen Artikel zeigen
  useEffect(() => {
    if (!ready || !lager) return;
    const a = qp.get("artikel");
    if (a) {
      const art = lager.articleById.get(a);
      if (art) setQ(art.article_no);
    }
  }, [ready, lager, qp]);

  const items: Item[] = useMemo(() => {
    if (!lager || !inv) return [];
    const out: Item[] = [];
    for (const a of lager.articles) {
      if (a.archived) continue;
      if (inv.category_id && a.category_id !== inv.category_id) continue;
      for (const v of a.variants) {
        const mitBestand = v.batches.filter((b) => b.stock > 0);
        if (a.isFilter && mitBestand.length > 0) {
          for (const b of mitBestand)
            out.push({ key: `${v.id}:${b.batch_id}`, article: a, variant: v, batchId: b.batch_id, expiry: b.expiry_date, system: b.stock });
          const ohneCharge = v.stock - mitBestand.reduce((s, b) => s + b.stock, 0);
          if (Math.abs(ohneCharge) > 0.0001)
            out.push({ key: `${v.id}:-`, article: a, variant: v, batchId: null, expiry: null, system: ohneCharge });
        } else {
          out.push({ key: `${v.id}:-`, article: a, variant: v, batchId: null, expiry: null, system: v.stock });
        }
      }
    }
    return out;
  }, [lager, inv]);

  const gezaehlt = items.filter((i) => gespeichert[i.key] !== undefined && gespeichert[i.key] !== null);
  const diffs = gezaehlt.filter((i) => Math.abs((gespeichert[i.key] as number) - i.system) > 0.0001);

  const sichtbar = useMemo(() => {
    const t = q.trim().toLowerCase();
    return items.filter((i) => {
      if (nurOffen && gespeichert[i.key] !== undefined && gespeichert[i.key] !== null) return false;
      if (!t) return true;
      return `${i.article.article_no} ${i.article.name} ${i.article.location || ""}`.toLowerCase().includes(t);
    });
  }, [items, q, nurOffen, gespeichert]);

  async function speichern(it: Item) {
    const raw = werte[it.key] ?? "";
    const n = raw.trim() === "" ? null : parseNum(raw);
    if (raw.trim() !== "" && (n === null || n < 0)) return setErr("Bitte eine gültige Zahl (0 oder mehr) eingeben.");
    if ((gespeichert[it.key] ?? null) === n) return;
    setErr(null);
    const { error } = await supabase.rpc("inventur_zaehlen", {
      p_inventory_id: id,
      p_variant_id: it.variant.id,
      p_batch_id: it.batchId,
      p_counted: n,
    });
    if (error) return setErr(errText(error));
    setGespeichert((prev) => ({ ...prev, [it.key]: n }));
  }

  async function abschliessen() {
    if (!window.confirm(`${diffs.length} Unterschiede als Bestandskorrektur buchen und Inventur abschließen?`)) return;
    setBusy(true);
    setErr(null);
    const { data, error } = await supabase.rpc("inventur_abschliessen", { p_inventory_id: id });
    setBusy(false);
    if (error) return setErr(errText(error));
    setOk(`Inventur abgeschlossen – ${data} Korrekturen gebucht.`);
    await reload();
    load();
  }

  async function verwerfen() {
    if (!window.confirm("Inventur verwerfen? Es wird nichts gebucht.")) return;
    const { error } = await supabase.rpc("inventur_verwerfen", { p_inventory_id: id });
    if (error) return setErr(errText(error));
    router.push("/inventur");
  }

  if (!inv || !lager) return err ? <ErrorBox text={err} /> : <Loading />;

  const scope = inv.category_id ? lager.categories.find((c) => c.id === inv.category_id)?.name : "Ganzes Lager";
  const offen = inv.status === "offen";

  // Gruppiert nach Artikel
  const gruppen: { article: Article; items: Item[] }[] = [];
  for (const it of sichtbar) {
    const last = gruppen[gruppen.length - 1];
    if (last && last.article.id === it.article.id) last.items.push(it);
    else gruppen.push({ article: it.article, items: [it] });
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle
        title={`Inventur: ${scope}`}
        sub={`Begonnen ${fmtDateTime(inv.started_at)} von ${inv.started_by_name}${offen ? "" : ` · ${inv.status}`}`}
        back="/inventur"
      />
      <OkBox text={ok} />
      <ErrorBox text={err} />

      {/* Fortschritt */}
      <div className="card mb-4">
        <div className="flex items-center justify-between font-bold">
          <span>
            {gezaehlt.length} von {items.length} gezählt
          </span>
          <span className={diffs.length ? "text-a-orange" : "text-a-ok"}>{diffs.length} Unterschiede</span>
        </div>
        <div className="mt-2 h-3 overflow-hidden rounded-full bg-gray-200">
          <div className="h-full bg-blau" style={{ width: `${items.length ? (gezaehlt.length / items.length) * 100 : 0}%` }} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button className="pick" aria-pressed={ansicht === "zaehlen"} onClick={() => setAnsicht("zaehlen")}>
            Zählen
          </button>
          <button className="pick" aria-pressed={ansicht === "unterschiede"} onClick={() => setAnsicht("unterschiede")}>
            Unterschiede ({diffs.length})
          </button>
        </div>
      </div>

      {ansicht === "zaehlen" && (
        <>
          <div className="mb-3 flex gap-2">
            <input
              className="input"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="🔍 Artikel suchen …"
            />
            {offen && (
              <Link href={`/scannen?zurueck=/inventur/${id}`} className="btn btn-secondary shrink-0">
                📷
              </Link>
            )}
          </div>
          <button className="pick mb-3 !min-h-[44px] text-base" aria-pressed={nurOffen} onClick={() => setNurOffen(!nurOffen)}>
            Nur noch nicht gezählte
          </button>
          <p className="hint mb-3">Gezählte Menge eintippen – wird sofort gespeichert. Du kannst jederzeit unterbrechen und später weitermachen.</p>

          <div className="space-y-3">
            {gruppen.map((g) => (
              <div key={g.article.id} className="card">
                <div className="mb-2">
                  <div className="text-lg font-extrabold text-vw">{g.article.name}</div>
                  <div className="hint">
                    Nr. {g.article.article_no}
                    {g.article.location ? ` · ${g.article.location}` : ""} · {g.article.unit.name}
                  </div>
                </div>
                <div className="space-y-2">
                  {g.items.map((it) => {
                    const saved = gespeichert[it.key];
                    const label = [variantLabel(it.variant), it.expiry ? `Ablauf ${fmtDay(it.expiry)}` : it.article.isFilter && it.batchId === null && it.variant.batches.length ? "ohne Charge" : ""]
                      .filter(Boolean)
                      .join(" · ");
                    return (
                      <div key={it.key} className="flex items-center justify-between gap-2 rounded-xl border border-gray-200 p-2">
                        <div className="min-w-0">
                          <div className="font-bold">{label || "Menge"}</div>
                          <div className="hint">System: {fmtNum(it.system)}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            className="input !w-24 text-center text-xl font-bold"
                            inputMode="decimal"
                            disabled={!offen}
                            value={werte[it.key] ?? ""}
                            placeholder="?"
                            onChange={(e) => setWerte({ ...werte, [it.key]: e.target.value })}
                            onBlur={() => speichern(it)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                            }}
                            aria-label="Gezählte Menge"
                          />
                          <span className="w-6 text-xl">{saved !== undefined && saved !== null ? "✓" : ""}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
            {gruppen.length === 0 && <p className="hint">Keine Artikel gefunden.</p>}
          </div>
        </>
      )}

      {ansicht === "unterschiede" && (
        <div className="card">
          {diffs.length === 0 ? (
            <p className="font-semibold">Keine Unterschiede bei den gezählten Artikeln.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Artikel</th>
                    <th className="text-right">System</th>
                    <th className="text-right">Gezählt</th>
                    <th className="text-right">Differenz</th>
                  </tr>
                </thead>
                <tbody>
                  {diffs.map((it) => {
                    const c = gespeichert[it.key] as number;
                    const d = c - it.system;
                    return (
                      <tr key={it.key}>
                        <td>
                          <b>{it.article.name}</b>
                          <div className="hint">
                            {[variantLabel(it.variant), it.expiry ? `Ablauf ${fmtDay(it.expiry)}` : ""].filter(Boolean).join(" · ")}
                          </div>
                        </td>
                        <td className="text-right">{fmtNum(it.system)}</td>
                        <td className="text-right font-bold">{fmtNum(c)}</td>
                        <td className={`text-right font-extrabold ${d < 0 ? "text-a-rot" : "text-vw"}`}>
                          {d > 0 ? "+" : ""}
                          {fmtNum(d)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="hint mt-3">
            {items.length - gezaehlt.length} Positionen wurden nicht gezählt – diese bleiben unverändert.
          </p>
        </div>
      )}

      {offen && (
        <div className="mt-6 grid gap-3">
          <button className="btn btn-primary btn-big" disabled={busy} onClick={abschliessen}>
            {diffs.length ? `Alle ${diffs.length} Unterschiede buchen & abschließen` : "Inventur abschließen"}
          </button>
          <p className="hint text-center">Begründung der Korrekturen: „Inventur {fmtDate(inv.started_at)}“</p>
          <button className="btn btn-danger" onClick={verwerfen}>
            Inventur verwerfen
          </button>
        </div>
      )}
    </div>
  );
}
