"use client";

import Link from "next/link";
import { useState } from "react";
import { useLager } from "@/lib/lager-context";
import { getAblaufWarnungen, getWarnungen } from "@/lib/data";
import { ArticleSearch } from "@/components/ArticleSearch";
import { AblaufRow, WarnRow } from "@/components/WarnList";
import { AmpelIcon } from "@/components/Ampel";
import { ErrorBox, Loading } from "@/components/ui";

export default function StartPage() {
  const { lager, loading, error, reload } = useLager();
  const [alle, setAlle] = useState(false);
  const warn = getWarnungen(lager);
  const ablauf = getAblaufWarnungen(lager);
  const anzahl = { rot: 0, orange: 0, gelb: 0 } as Record<string, number>;
  for (const w of warn) anzahl[w.ampel]++;
  const sichtbar = alle ? warn : warn.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Offene Bestellungen von Lackebene / NEO */}
      {lager && lager.offeneAnfragen > 0 && (
        <Link
          href="/anfragen"
          className="flex items-center justify-between gap-3 rounded-2xl border-4 border-blau bg-white p-4 hover:bg-vw-3"
        >
          <div>
            <div className="text-xl font-extrabold text-vw">📥 {lager.offeneAnfragen} offene Bestellung{lager.offeneAnfragen === 1 ? "" : "en"}</div>
            <div className="hint">von Lackebene / NEO – bitte rausgeben</div>
          </div>
          <span className="btn btn-primary btn-small">Ansehen →</span>
        </Link>
      )}

      {/* Große Knöpfe */}
      <section className="grid grid-cols-2 gap-3">
        <Link href="/eingang" className="btn btn-big btn-eingang">
          <span className="text-3xl">⬇</span> Eingang
        </Link>
        <Link href="/ausgabe" className="btn btn-big btn-ausgabe">
          <span className="text-3xl">⬆</span> Ausgabe
        </Link>
        <Link href="/scannen" className="btn btn-secondary col-span-2 min-h-[64px] text-lg">
          📷 QR-Code scannen
        </Link>
      </section>

      {/* Suche */}
      <section>
        <ArticleSearch linkTo={(a) => `/artikel/${a.id}`} />
      </section>

      {/* Warnungen */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-vw">Warnungen</h2>
          <Link href="/bestellliste" className="btn btn-secondary btn-small">
            🛒 Bestellliste
          </Link>
        </div>
        <ErrorBox text={error} onRetry={reload} />
        {loading && !lager ? (
          <Loading />
        ) : (
          <>
            <div className="mb-3 grid grid-cols-3 gap-2 text-center">
              <Zaehler ampel="rot" n={anzahl.rot} text="Dringend" />
              <Zaehler ampel="orange" n={anzahl.orange} text="Jetzt bestellen" />
              <Zaehler ampel="gelb" n={anzahl.gelb} text="Bald bestellen" />
            </div>
            {ablauf.length > 0 && (
              <div className="mb-3 space-y-2">
                <h3 className="font-extrabold text-vw">Filter – Ablaufdatum</h3>
                {ablauf.map((w) => (
                  <AblaufRow key={w.batch.batch_id} w={w} />
                ))}
              </div>
            )}
            {warn.length === 0 && ablauf.length === 0 && (
              <div className="rounded-xl border-2 border-[#9cc9aa] bg-[#eef8f1] p-4 text-lg font-bold text-[#14532d]">
                ✓ Alles im grünen Bereich – nichts zu bestellen.
              </div>
            )}
            <div className="space-y-2">
              {sichtbar.map((w) => (
                <WarnRow key={w.variant.id} w={w} />
              ))}
            </div>
            {warn.length > 6 && (
              <button className="btn btn-secondary mt-3 w-full" onClick={() => setAlle(!alle)}>
                {alle ? "Weniger anzeigen" : `Alle ${warn.length} Warnungen anzeigen`}
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function Zaehler({ ampel, n, text }: { ampel: "rot" | "orange" | "gelb"; n: number; text: string }) {
  const cls =
    ampel === "rot"
      ? "bg-a-rot text-white"
      : ampel === "orange"
        ? "bg-a-orange text-white"
        : "bg-a-gelb text-black";
  return (
    <div className={`rounded-xl p-2 ${n ? cls : "border-2 border-gray-200 bg-white text-gray-400"}`}>
      <div className="flex items-center justify-center gap-1.5 text-2xl font-extrabold">
        <AmpelIcon ampel={ampel} size={20} /> {n}
      </div>
      <div className="text-xs font-bold leading-tight">{text}</div>
    </div>
  );
}
