export type Ampel = "rot" | "orange" | "gelb" | "ok";

/**
 * Ampel aus Bestand und Grenzen:
 *  Gelb   = Bestand ≤ Mindestbestand (Bald bestellen)
 *  Orange = Bestand ≤ Orange-Grenze (Standard: Hälfte des Mindestbestands)
 *  Rot    = Bestand ≤ Rot-Grenze (Standard: 0) – Dringend
 * Ohne Grenzen (alles 0/leer) = keine Bestell-Warnung für diesen Artikel.
 */
export function ampelFor(stock: number, min: number, orange?: number | null, rot?: number | null): Ampel {
  const s = Number(stock || 0);
  const m = Number(min || 0);
  const o = orange === null || orange === undefined ? m / 2 : Number(orange);
  const r = rot === null || rot === undefined ? 0 : Number(rot);
  if (m <= 0 && o <= 0 && r <= 0) return "ok";
  if (s <= 0 || s <= r) return "rot";
  if (s <= o) return "orange";
  if (s <= m) return "gelb";
  return "ok";
}

export const AMPEL_RANG: Record<Ampel, number> = { rot: 3, orange: 2, gelb: 1, ok: 0 };

export const AMPEL_TEXT: Record<Ampel, string> = {
  rot: "Dringend bestellen",
  orange: "Jetzt bestellen",
  gelb: "Bald bestellen",
  ok: "OK",
};

export function worst(list: Ampel[]): Ampel {
  let w: Ampel = "ok";
  for (const a of list) if (AMPEL_RANG[a] > AMPEL_RANG[w]) w = a;
  return w;
}

/** Bestellvorschlag: auffüllen bis zum Doppelten des Mindestbestands */
export function bestellVorschlag(stock: number, min: number) {
  const v = Math.ceil(2 * Number(min || 0) - Number(stock || 0));
  return Math.max(1, v);
}
