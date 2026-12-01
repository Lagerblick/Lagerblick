"use client";

import { Article, Variant } from "@/lib/data";
import { compareColor, compareSize, uniqueSorted } from "@/lib/sizes";
import { fmtNum } from "@/lib/format";
import { AmpelIcon } from "./Ampel";

/** Erst Farbe, dann Größe – große Knöpfe, ein Tipp pro Auswahl */
export function VariantPicker({
  article,
  color,
  variantId,
  onColor,
  onVariant,
  hideStock = false,
}: {
  article: Article;
  color: string | null;
  variantId: string | null;
  onColor: (c: string | null) => void;
  onVariant: (v: Variant | null) => void;
  hideStock?: boolean;
}) {
  const vars = article.variants;
  const colors = article.has_colors ? uniqueSorted(vars.map((v) => v.color), compareColor) : [];

  const forColor = (c: string | null) =>
    vars.filter((v) => (article.has_colors ? (v.color || "").toLowerCase() === (c || "").toLowerCase() : true));

  const colorStock = (c: string) => forColor(c).reduce((s, v) => s + v.stock, 0);
  const colorWorst = (c: string) => {
    const rank = { rot: 3, orange: 2, gelb: 1, ok: 0 } as const;
    let w: Variant["ampel"] = "ok";
    for (const v of forColor(c)) if (rank[v.ampel] > rank[w]) w = v.ampel;
    return w;
  };

  const sizeList = article.has_sizes
    ? forColor(color)
        .filter((v) => v.size)
        .sort((a, b) => compareSize(a.size, b.size))
    : [];

  return (
    <div className="space-y-4">
      {article.has_colors && (
        <div>
          <span className="label">1. Farbe wählen</span>
          <div className="flex flex-wrap gap-2">
            {colors.map((c) => {
              const pressed = (color || "").toLowerCase() === c.toLowerCase();
              const amp = colorWorst(c);
              return (
                <button
                  key={c}
                  type="button"
                  className="pick"
                  aria-pressed={pressed}
                  onClick={() => {
                    onColor(c);
                    const list = forColor(c);
                    if (!article.has_sizes && list.length === 1) onVariant(list[0]);
                    else onVariant(null);
                  }}
                >
                  <span>{c}</span>
                  {!hideStock && (
                    <span className="flex items-center gap-1 text-xs font-semibold opacity-80">
                      {amp !== "ok" && <AmpelIcon ampel={amp} size={12} />}
                      {fmtNum(colorStock(c))}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {article.has_sizes && (!article.has_colors || color) && (
        <div>
          <span className="label">{article.has_colors ? "2. Größe wählen" : "Größe wählen"}</span>
          <div className="flex flex-wrap gap-2">
            {sizeList.length === 0 && <span className="hint">Keine Größen vorhanden.</span>}
            {sizeList.map((v) => (
              <button
                key={v.id}
                type="button"
                className="pick"
                aria-pressed={variantId === v.id}
                onClick={() => onVariant(v)}
              >
                <span>{v.size}</span>
                {!hideStock && (
                  <span className="flex items-center gap-1 text-xs font-semibold opacity-80">
                    {v.ampel !== "ok" && <AmpelIcon ampel={v.ampel} size={12} />}
                    {fmtNum(v.stock)}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Wählt automatisch die einzige Variante, falls es keine Auswahl gibt */
export function autoVariant(article: Article): Variant | null {
  if (!article.has_colors && !article.has_sizes) return article.variants[0] || null;
  if (article.variants.length === 1 && !article.has_sizes) return article.variants[0];
  return null;
}
