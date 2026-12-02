"use client";

import Link from "next/link";
import { AblaufWarnung, Warnung, variantLabel, bestandText } from "@/lib/data";
import { fmtDay, fmtNum, fmtShort } from "@/lib/format";
import { AmpelBadge, BestelltIcon } from "./Ampel";

export function WarnRow({ w }: { w: Warnung }) {
  const vl = variantLabel(w.variant);
  return (
    <Link
      href={`/artikel/${w.article.id}`}
      className="flex items-center justify-between gap-3 rounded-xl border-2 border-gray-200 bg-white p-3 hover:border-blau"
    >
      <div className="min-w-0">
        <div className="font-bold text-vw">
          {w.article.name}
          {vl && <span className="text-gray-700"> · {vl}</span>}
        </div>
        <div className="hint">
          Bestand {bestandText(w.article, w.variant.stock).gross} · Mindestbestand {fmtNum(w.variant.min_stock)} {w.article.unit.name}
        </div>
        {w.variant.mark && (
          <div className="mt-1 text-sm font-semibold text-blau">
            Bestellt am {fmtShort(w.variant.mark.marked_at)} von {w.variant.mark.marked_by_name}
          </div>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <AmpelBadge ampel={w.ampel} />
        {w.variant.mark && <BestelltIcon />}
      </div>
    </Link>
  );
}

export function AblaufRow({ w }: { w: AblaufWarnung }) {
  const vl = variantLabel(w.variant);
  return (
    <Link
      href={`/artikel/${w.article.id}`}
      className={`flex items-center justify-between gap-3 rounded-xl border-2 p-3 ${
        w.abgelaufen ? "border-a-rot bg-[#fdf1f1]" : "border-[#c9a400] bg-[#fffbe6]"
      }`}
    >
      <div className="min-w-0">
        <div className="font-bold text-vw">
          {w.article.name}
          {vl && <span className="text-gray-700"> · {vl}</span>}
        </div>
        <div className="hint">
          Charge Ablauf {fmtDay(w.batch.expiry_date)} · {fmtNum(w.batch.stock)} {w.article.unit.name}
        </div>
      </div>
      <span
        className={`shrink-0 rounded-full px-2.5 py-0.5 text-sm font-bold ${
          w.abgelaufen ? "bg-a-rot text-white" : "bg-a-gelb text-black"
        }`}
      >
        {w.abgelaufen ? "⛔ abgelaufen" : "⏳ läuft bald ab"}
      </span>
    </Link>
  );
}
