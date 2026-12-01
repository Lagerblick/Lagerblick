"use client";

import Link from "next/link";
import { ART_TEXT, variantLabel } from "@/lib/data";
import { fmtDateTime, fmtDay, fmtNum } from "@/lib/format";

export type Buchung = {
  id: number;
  created_at: string;
  kind: string;
  quantity: number;
  preis: number | null;
  shift: number | null;
  note: string | null;
  reason: string | null;
  user_name: string;
  color: string | null;
  size: string | null;
  article_id: string;
  article_no: string;
  article_name: string;
  category_name: string;
  unit_name: string;
  expiry_date: string | null;
  abteilung?: string | null;
};

const ART_STYLE: Record<string, string> = {
  eingang: "bg-[#e6f0fb] text-vw border-[#9fc3ea]",
  anfang: "bg-[#e6f0fb] text-vw border-[#9fc3ea]",
  ausgabe: "bg-[#f1f3f6] text-gray-800 border-gray-300",
  korrektur: "bg-[#fff6e0] text-[#7a4b00] border-[#e8c46a]",
};

export function BuchungList({ rows, showArticle = true }: { rows: Buchung[]; showArticle?: boolean }) {
  return (
    <div className="space-y-2">
      {rows.map((b) => {
        const q = Number(b.quantity);
        const vl = variantLabel(b);
        return (
          <div key={b.id} className="rounded-xl border border-gray-200 bg-white p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-md border px-2 py-0.5 text-sm font-bold ${ART_STYLE[b.kind] || ""}`}>
                    {ART_TEXT[b.kind] || b.kind}
                  </span>
                  <span className="text-sm text-gray-600">{fmtDateTime(b.created_at)}</span>
                </div>
                {showArticle && (
                  <Link href={`/artikel/${b.article_id}`} className="mt-1 block font-bold text-vw">
                    {b.article_name}
                    {vl && <span className="text-gray-700"> · {vl}</span>}
                    <span className="hint font-normal"> · Nr. {b.article_no}</span>
                  </Link>
                )}
                {!showArticle && vl && <div className="mt-1 font-bold text-vw">{vl}</div>}
                <div className="hint mt-0.5">
                  von <b className="text-gray-800">{b.user_name}</b>
                  {b.shift ? ` · Schicht ${b.shift}` : ""}
                  {b.abteilung ? ` · für ${b.abteilung}` : ""}
                  {b.expiry_date ? ` · Charge ${fmtDay(b.expiry_date)}` : ""}
                </div>
                {b.reason && <div className="mt-0.5 text-sm font-semibold text-[#7a4b00]">Begründung: {b.reason}</div>}
                {b.note && <div className="mt-0.5 text-sm text-gray-700">Notiz: {b.note}</div>}
              </div>
              <div className={`shrink-0 text-xl font-extrabold ${q < 0 ? "text-gray-900" : "text-vw"}`}>
                {q > 0 ? "+" : ""}
                {fmtNum(q)}
                <div className="text-right text-xs font-semibold text-gray-500">{b.unit_name}</div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
