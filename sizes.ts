const ORDER = ["XXXS", "XXS", "XS", "S", "M", "L", "XL", "XXL", "2XL", "XXXL", "3XL", "4XL", "5XL", "6XL"];

function key(s: string | null): [number, number, string] {
  if (!s) return [-1, 0, ""];
  const n = Number(s.replace(",", "."));
  if (!Number.isNaN(n)) return [0, n, s];
  const i = ORDER.indexOf(s.toUpperCase());
  if (i >= 0) return [1, i, s];
  return [2, 0, s.toLowerCase()];
}

/** Größen sinnvoll sortieren: 48, 50, 52 … und XS, S, M, L, XL … */
export function compareSize(a: string | null, b: string | null) {
  const ka = key(a);
  const kb = key(b);
  if (ka[0] !== kb[0]) return ka[0] - kb[0];
  if (ka[1] !== kb[1]) return ka[1] - kb[1];
  return ka[2].localeCompare(kb[2], "de");
}
export function compareColor(a: string | null, b: string | null) {
  return (a || "").localeCompare(b || "", "de");
}
export function uniqueSorted(values: (string | null)[], cmp: (a: string | null, b: string | null) => number) {
  const seen = new Map<string, string>();
  for (const v of values) {
    if (!v) continue;
    const k = v.toLowerCase();
    if (!seen.has(k)) seen.set(k, v);
  }
  return Array.from(seen.values()).sort(cmp);
}
