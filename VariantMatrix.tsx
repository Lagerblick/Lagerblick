"use client";

import { Article, Variant } from "@/lib/data";
import { compareColor, compareSize, uniqueSorted } from "@/lib/sizes";
import { fmtNum } from "@/lib/format";
import { AmpelIcon, ampelClass } from "./Ampel";

function Cell({ v, onClick }: { v?: Variant; onClick?: (v: Variant) => void }) {
  if (!v) return <td className="border border-gray-200 bg-gray-50 p-1.5 text-center text-gray-300">–</td>;
  const cls = v.ampel === "ok" ? "bg-white text-gray-900" : ampelClass(v.ampel);
  const inner = (
    <>
      {v.ampel !== "ok" && <AmpelIcon ampel={v.ampel} size={13} />}
      {fmtNum(v.stock)}
      {v.mark && <span title="bestellt">🛒</span>}
    </>
  );
  return (
    <td className={`border border-gray-200 p-0 text-center ${cls}`}>
      {onClick ? (
        <button
          type="button"
          onClick={() => onClick(v)}
          className="flex min-h-[44px] w-full items-center justify-center gap-1 px-2 font-bold"
          title={`Mindestbestand ${fmtNum(v.min_stock)}`}
        >
          {inner}
        </button>
      ) : (
        <div className="flex min-h-[40px] items-center justify-center gap-1 px-2 font-bold" title={`Mindestbestand ${fmtNum(v.min_stock)}`}>
          {inner}
        </div>
      )}
    </td>
  );
}

/** Tabelle Farben × Größen mit Bestand und Ampel */
export function VariantMatrix({ article, onCell }: { article: Article; onCell?: (v: Variant) => void }) {
  const vars = article.variants;
  if (!article.has_colors && !article.has_sizes) return null;
  const colors = article.has_colors ? uniqueSorted(vars.map((v) => v.color), compareColor) : [null];
  const sizes = article.has_sizes ? uniqueSorted(vars.map((v) => v.size), compareSize) : [null];
  const find = (c: string | null, s: string | null) =>
    vars.find(
      (v) =>
        (v.color || "").toLowerCase() === (c || "").toLowerCase() && (v.size || "").toLowerCase() === (s || "").toLowerCase()
    );

  if (vars.length === 0) return <p className="hint">Noch keine Farben/Größen angelegt.</p>;

  return (
    <div className="overflow-x-auto">
      <table className="border-collapse text-sm">
        <thead>
          <tr>
            {article.has_colors && <th className="border border-gray-200 bg-[#eef1f6] p-1.5 text-left">Farbe</th>}
            {sizes.map((s) => (
              <th key={s ?? "-"} className="border border-gray-200 bg-[#eef1f6] p-1.5 text-center">
                {s ?? "Bestand"}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {colors.map((c) => (
            <tr key={c ?? "-"}>
              {article.has_colors && <th className="border border-gray-200 bg-[#f7f8fb] p-1.5 text-left font-bold">{c}</th>}
              {sizes.map((s) => (
                <Cell key={s ?? "-"} v={find(c, s)} onClick={onCell} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
