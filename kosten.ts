import { supabase, fetchAll } from "./supabase";
import { Lager } from "./data";
import { dayEndExclusiveIso, dayStartIso, monthKey, monthsBetween } from "./format";

export type BuchungVoll = {
  id: number;
  created_at: string;
  kind: string;
  quantity: number;
  unit_price: number | null;
  preis: number | null;
  shift: number | null;
  note: string | null;
  reason: string | null;
  user_name: string;
  variant_id: string;
  color: string | null;
  size: string | null;
  article_id: string;
  article_no: string;
  article_name: string;
  category_id: string;
  category_name: string;
  unit_name: string;
  expiry_date: string | null;
};

export async function loadBuchungen(von: string, bis: string, kinds?: string[]) {
  const rows = await fetchAll<BuchungVoll>((f, t) => {
    let q = supabase
      .from("v_buchungen")
      .select("*")
      .gte("created_at", dayStartIso(von))
      .lt("created_at", dayEndExclusiveIso(bis));
    if (kinds) q = q.in("kind", kinds);
    return q.order("created_at").order("id").range(f, t);
  });
  return rows.map((r) => ({
    ...r,
    quantity: Number(r.quantity),
    preis: r.preis === null ? null : Number(r.preis),
    unit_price: r.unit_price === null ? null : Number(r.unit_price),
  }));
}

export type Kosten = {
  proMonat: { key: string; wert: number }[];
  proKategorie: { name: string; wert: number }[];
  proSchicht: { name: string; wert: number }[];
  gesamtVerbrauch: number;
  ausgabenOhnePreis: number;
  lagerwert: number;
  ohnePreis: { name: string; article_no: string; stock: number; unit: string }[];
};

/** Kosten = Verbrauch (Ausgaben) × Preis pro Einheit */
export function berechneKosten(rows: BuchungVoll[], lager: Lager, von: string, bis: string): Kosten {
  const ausgaben = rows.filter((r) => r.kind === "ausgabe");
  const monate = new Map<string, number>(monthsBetween(von.slice(0, 7), bis.slice(0, 7)).map((k) => [k, 0]));
  const kat = new Map<string, number>();
  const schicht = new Map<string, number>([
    ["Schicht 1", 0],
    ["Schicht 2", 0],
    ["Schicht 3", 0],
    ["ohne Angabe", 0],
  ]);
  let gesamt = 0;
  let ohne = 0;
  for (const r of ausgaben) {
    if (r.preis === null) {
      ohne++;
      continue;
    }
    const w = -r.quantity * r.preis;
    gesamt += w;
    const mk = monthKey(r.created_at);
    monate.set(mk, (monate.get(mk) || 0) + w);
    kat.set(r.category_name, (kat.get(r.category_name) || 0) + w);
    const s = r.shift ? `Schicht ${r.shift}` : "ohne Angabe";
    schicht.set(s, (schicht.get(s) || 0) + w);
  }
  let lagerwert = 0;
  const ohnePreis: Kosten["ohnePreis"] = [];
  for (const a of lager.articles) {
    if (a.archived) continue;
    if (a.price === null) {
      if (a.stock > 0) ohnePreis.push({ name: a.name, article_no: a.article_no, stock: a.stock, unit: a.unit.name });
      continue;
    }
    lagerwert += Math.max(0, a.stock) * a.price;
  }
  return {
    proMonat: Array.from(monate.entries()).map(([key, wert]) => ({ key, wert })),
    proKategorie: Array.from(kat.entries())
      .map(([name, wert]) => ({ name, wert }))
      .sort((a, b) => b.wert - a.wert),
    proSchicht: Array.from(schicht.entries()).map(([name, wert]) => ({ name, wert })),
    gesamtVerbrauch: gesamt,
    ausgabenOhnePreis: ohne,
    lagerwert,
    ohnePreis,
  };
}
