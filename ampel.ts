export type Ampel = "rot" | "orange" | "gelb" | "ok";

/**
 * Ampel aus Bestand und Mindestbestand:
 *  Rot    = Bestand 0 (Dringend – leer)
 *  Orange = Bestand ≤ Hälfte des Mindestbestands (Jetzt bestellen)
 *  Gelb   = Bestand ≤ Mindestbestand (Bald bestellen)
 * Mindestbestand 0 = keine Bestell-Warnung für diesen Artikel.
 */
export function ampelFor(stock: number, min: number): Ampel {
  const s = Number(stock || 0);
  const m = Number(min || 0);
  if (m <= 0) return "ok";
  if (s <= 0) return "rot";
  if (s <= m / 2) return "orange";
  if (s <= m) return "gelb";
  return "ok";
}

export const AMPEL_RANG: Record<Ampel, number> = { rot: 3, orange: 2, gelb: 1, ok: 0 };

export const AMPEL_TEXT: Record<Ampel, string> = {
  rot: "Dringend – leer",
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
