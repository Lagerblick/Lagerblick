import { supabase, fetchAll } from "./supabase";
import { Ampel, ampelFor, worst, AMPEL_RANG } from "./ampel";
import { compareColor, compareSize } from "./sizes";
import { addMonthsDay, fmtNum, todayBerlin } from "./format";

export type Category = { id: string; name: string; has_expiry: boolean; sort: number; archived: boolean };
export type Unit = { id: string; name: string; archived: boolean };
export type OrderMark = { id: string; variant_id: string; marked_at: string; marked_by_name: string };
export type Batch = { batch_id: string; variant_id: string; expiry_date: string; stock: number };

export type Variant = {
  id: string;
  article_id: string;
  color: string | null;
  size: string | null;
  min_stock: number;
  /** eigene Orange-Grenze (leer = Hälfte des Mindestbestands) */
  warn_orange: number | null;
  /** eigene Rot-Grenze (leer = 0) */
  warn_rot: number | null;
  archived: boolean;
  stock: number;
  ampel: Ampel;
  mark: OrderMark | null;
  batches: Batch[];
};

export type Article = {
  id: string;
  article_no: string;
  name: string;
  category_id: string;
  unit_id: string;
  has_colors: boolean;
  has_sizes: boolean;
  location: string | null;
  price: number | null;
  supplier: string | null;
  supplier_no: string | null;
  note: string | null;
  /** Inhalt einer Verpackung (z. B. 50 Stück pro Karton) */
  pack_size: number | null;
  /** Name der Verpackung (z. B. Karton) */
  pack_name: string | null;
  archived: boolean;
  created_at: string;
  category: Category;
  unit: Unit;
  /** alle Varianten (auch archivierte) */
  allVariants: Variant[];
  /** nur aktive Varianten, sortiert */
  variants: Variant[];
  stock: number;
  ampel: Ampel;
  isFilter: boolean;
};

export type Lager = {
  categories: Category[];
  units: Unit[];
  articles: Article[];
  articleById: Map<string, Article>;
  variantById: Map<string, Variant>;
  ablaufMonate: number;
  /** offene Positionen aus Bestellungen von Lackebene/NEO */
  offeneAnfragen: number;
};

export type Warnung = { article: Article; variant: Variant; ampel: Ampel };
export type AblaufWarnung = { article: Article; variant: Variant; batch: Batch; abgelaufen: boolean };

export function sortVariants(list: Variant[]) {
  return [...list].sort((a, b) => compareColor(a.color, b.color) || compareSize(a.size, b.size));
}

export function variantLabel(v: { color: string | null; size: string | null }) {
  const parts: string[] = [];
  if (v.color) parts.push(v.color);
  if (v.size) parts.push(`Gr. ${v.size}`);
  return parts.join(" · ");
}

export function num(v: any) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export async function loadLager(): Promise<Lager> {
  const [cats, units, arts, vars, stocks, batches, marks, settings] = await Promise.all([
    fetchAll<any>((f, t) => supabase.from("categories").select("*").order("id").range(f, t)),
    fetchAll<any>((f, t) => supabase.from("units").select("*").order("id").range(f, t)),
    fetchAll<any>((f, t) => supabase.from("articles").select("*").order("id").range(f, t)),
    fetchAll<any>((f, t) => supabase.from("variants").select("*").order("id").range(f, t)),
    fetchAll<any>((f, t) => supabase.from("v_variant_stock").select("*").order("variant_id").range(f, t)),
    fetchAll<any>((f, t) => supabase.from("v_batch_stock").select("*").order("batch_id").range(f, t)),
    fetchAll<any>((f, t) =>
      supabase.from("order_marks").select("id,variant_id,marked_at,marked_by_name").is("cleared_at", null).order("id").range(f, t)
    ),
    fetchAll<any>((f, t) => supabase.from("settings").select("*").order("key").range(f, t)),
  ]);

  const categories: Category[] = cats
    .map((c) => ({ ...c, sort: num(c.sort) }))
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, "de"));
  const catById = new Map(categories.map((c) => [c.id, c]));
  const unitList: Unit[] = units.sort((a, b) => a.name.localeCompare(b.name, "de"));
  const unitById = new Map(unitList.map((u) => [u.id, u]));

  const stockBy = new Map<string, number>(stocks.map((s) => [s.variant_id, num(s.stock)]));
  const markBy = new Map<string, OrderMark>(marks.map((m) => [m.variant_id, m]));
  const batchesBy = new Map<string, Batch[]>();
  for (const b of batches) {
    const list = batchesBy.get(b.variant_id) || [];
    list.push({ batch_id: b.batch_id, variant_id: b.variant_id, expiry_date: b.expiry_date, stock: num(b.stock) });
    batchesBy.set(b.variant_id, list);
  }
  for (const list of batchesBy.values()) list.sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));

  const variantById = new Map<string, Variant>();
  const varsByArticle = new Map<string, Variant[]>();
  for (const v of vars) {
    const stock = stockBy.get(v.id) ?? 0;
    const min = num(v.min_stock);
    const wo = v.warn_orange === null || v.warn_orange === undefined ? null : num(v.warn_orange);
    const wr = v.warn_rot === null || v.warn_rot === undefined ? null : num(v.warn_rot);
    const variant: Variant = {
      id: v.id,
      article_id: v.article_id,
      color: v.color,
      size: v.size,
      min_stock: min,
      warn_orange: wo,
      warn_rot: wr,
      archived: !!v.archived,
      stock,
      ampel: ampelFor(stock, min, wo, wr),
      mark: markBy.get(v.id) || null,
      batches: batchesBy.get(v.id) || [],
    };
    variantById.set(v.id, variant);
    const list = varsByArticle.get(v.article_id) || [];
    list.push(variant);
    varsByArticle.set(v.article_id, list);
  }

  const articles: Article[] = arts.map((a) => {
    const all = sortVariants(varsByArticle.get(a.id) || []);
    const active = all.filter((v) => !v.archived);
    const category = catById.get(a.category_id) || { id: a.category_id, name: "?", has_expiry: false, sort: 999, archived: false };
    const art: Article = {
      ...a,
      price: a.price === null || a.price === undefined ? null : num(a.price),
      pack_size: a.pack_size === null || a.pack_size === undefined || num(a.pack_size) <= 0 ? null : num(a.pack_size),
      pack_name: a.pack_name || null,
      category,
      unit: unitById.get(a.unit_id) || { id: a.unit_id, name: "", archived: false },
      allVariants: all,
      variants: active,
      stock: active.reduce((s, v) => s + v.stock, 0),
      ampel: a.archived ? "ok" : worst(active.map((v) => v.ampel)),
      isFilter: !!category.has_expiry,
    };
    if (a.archived) for (const v of all) v.ampel = "ok";
    return art;
  });
  articles.sort(
    (a, b) =>
      a.category.sort - b.category.sort ||
      a.category.name.localeCompare(b.category.name, "de") ||
      a.name.localeCompare(b.name, "de")
  );

  const ablauf = settings.find((s) => s.key === "ablauf_warnung_monate");
  const { count: offeneAnfragen } = await supabase
    .from("request_items")
    .select("id", { count: "exact", head: true })
    .eq("status", "offen");
  return {
    categories,
    units: unitList,
    articles,
    articleById: new Map(articles.map((a) => [a.id, a])),
    variantById,
    ablaufMonate: ablauf ? num(ablauf.value) || 3 : 3,
    offeneAnfragen: offeneAnfragen || 0,
  };
}

/** Bestell-Warnungen, sortiert Rot → Orange → Gelb */
export function getWarnungen(lager: Lager | null): Warnung[] {
  if (!lager) return [];
  const out: Warnung[] = [];
  for (const a of lager.articles) {
    if (a.archived) continue;
    for (const v of a.variants) if (v.ampel !== "ok") out.push({ article: a, variant: v, ampel: v.ampel });
  }
  out.sort(
    (x, y) =>
      AMPEL_RANG[y.ampel] - AMPEL_RANG[x.ampel] ||
      x.article.name.localeCompare(y.article.name, "de") ||
      compareColor(x.variant.color, y.variant.color) ||
      compareSize(x.variant.size, y.variant.size)
  );
  return out;
}

/** Ablauf-Warnungen für Filter (abgelaufen zuerst) */
export function getAblaufWarnungen(lager: Lager | null): AblaufWarnung[] {
  if (!lager) return [];
  const heute = todayBerlin();
  const grenze = addMonthsDay(heute, lager.ablaufMonate);
  const out: AblaufWarnung[] = [];
  for (const a of lager.articles) {
    if (a.archived || !a.isFilter) continue;
    for (const v of a.variants)
      for (const b of v.batches) {
        if (b.stock <= 0) continue;
        if (b.expiry_date < heute) out.push({ article: a, variant: v, batch: b, abgelaufen: true });
        else if (b.expiry_date <= grenze) out.push({ article: a, variant: v, batch: b, abgelaufen: false });
      }
  }
  out.sort((x, y) => Number(y.abgelaufen) - Number(x.abgelaufen) || x.batch.expiry_date.localeCompare(y.batch.expiry_date));
  return out;
}

/** Suche nach Artikelnummer oder Klartext */
export function searchArticles(lager: Lager | null, q: string, includeArchived = false) {
  if (!lager) return [];
  const t = q.trim().toLowerCase();
  if (!t) return [];
  const words = t.split(/\s+/);
  const hits = lager.articles.filter((a) => {
    if (a.archived && !includeArchived) return false;
    const hay = `${a.article_no} ${a.name} ${a.location || ""} ${a.category.name}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
  hits.sort((a, b) => {
    const ax = a.article_no.toLowerCase() === t ? 0 : a.article_no.toLowerCase().startsWith(t) ? 1 : 2;
    const bx = b.article_no.toLowerCase() === t ? 0 : b.article_no.toLowerCase().startsWith(t) ? 1 : 2;
    return ax - bx || a.name.localeCompare(b.name, "de");
  });
  return hits;
}

export const ART_TEXT: Record<string, string> = {
  anfang: "Anfangsbestand",
  eingang: "Eingang",
  ausgabe: "Ausgabe",
  korrektur: "Korrektur",
};

/** Name der Verpackung, z. B. "Karton" */
export function packName(a: { pack_name: string | null }) {
  return a.pack_name || "Karton";
}

/** "Karton à 50 Stück" */
export function packLabel(a: Article) {
  if (!a.pack_size) return "";
  return `${packName(a)} à ${fmtNum(a.pack_size)} ${a.unit.name}`;
}

/** Menge in Verpackungen, z. B. "= 2 Karton" (leer, wenn keine Verpackung hinterlegt) */
export function inPacks(a: Article, qty: number) {
  if (!a.pack_size) return "";
  const n = Math.round((qty / a.pack_size) * 100) / 100;
  return `= ${fmtNum(n)} ${packName(a)}`;
}

/**
 * Bestand für die Anzeige: bei Artikeln mit Verpackung zuerst die Kartons groß,
 * darunter klein die Gesamtmenge in der Einheit.
 *  z. B. gross "72 Karton", klein "= 1.800 Rolle"
 *        gross "70 Karton + 12 Rolle", klein "= 1.762 Rolle gesamt"
 */
export function bestandText(a: Article, qty: number): { gross: string; klein: string | null } {
  const q = Number(qty || 0);
  if (!a.pack_size) return { gross: `${fmtNum(q)} ${a.unit.name}`, klein: null };
  const voll = Math.floor((q + 1e-9) / a.pack_size);
  const rest = Math.round((q - voll * a.pack_size) * 100) / 100;
  const name = packName(a);
  if (q <= 0) return { gross: `0 ${name}`, klein: `= 0 ${a.unit.name}` };
  if (rest <= 0) return { gross: `${fmtNum(voll)} ${name}`, klein: `= ${fmtNum(q)} ${a.unit.name}` };
  if (voll === 0) return { gross: `${fmtNum(rest)} ${a.unit.name}`, klein: `weniger als 1 ${name}` };
  return { gross: `${fmtNum(voll)} ${name} + ${fmtNum(rest)} ${a.unit.name}`, klein: `= ${fmtNum(q)} ${a.unit.name} gesamt` };
}

/** "Gelb ≤ 250 · Orange ≤ 150 · Rot ≤ 100" */
export function grenzenText(v: Variant) {
  const o = v.warn_orange ?? v.min_stock / 2;
  const r = v.warn_rot ?? 0;
  if (v.min_stock <= 0 && o <= 0 && r <= 0) return "keine Bestell-Warnung";
  return `Gelb ab ${fmtNum(v.min_stock)} · Orange ab ${fmtNum(o)} · Rot ab ${fmtNum(r)}`;
}

export function schichtText(s: number | null | undefined) {
  return s ? `Schicht ${s}` : "ohne Angabe";
}
