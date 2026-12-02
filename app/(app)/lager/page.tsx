"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useLager } from "@/lib/lager-context";
import { searchArticles, bestandText } from "@/lib/data";
import { fmtNum } from "@/lib/format";
import { AmpelBadge } from "@/components/Ampel";
import { VariantMatrix } from "@/components/VariantMatrix";
import { Empty, ErrorBox, Loading, PageTitle } from "@/components/ui";

export default function LagerPage() {
  const { lager, loading, error, reload } = useLager();
  const [cat, setCat] = useState<string>("alle");
  const [q, setQ] = useState("");
  const [nurWarn, setNurWarn] = useState(false);
  const [archiv, setArchiv] = useState(false);

  const list = useMemo(() => {
    if (!lager) return [];
    let l = q.trim() ? searchArticles(lager, q, archiv) : lager.articles.filter((a) => archiv || !a.archived);
    if (archiv) l = l.filter((a) => a.archived);
    if (cat !== "alle") l = l.filter((a) => a.category_id === cat);
    if (nurWarn) l = l.filter((a) => a.ampel !== "ok");
    return l;
  }, [lager, cat, q, nurWarn, archiv]);

  if (loading && !lager) return <Loading />;

  const groups = new Map<string, typeof list>();
  for (const a of list) {
    const g = groups.get(a.category.name) || [];
    g.push(a);
    groups.set(a.category.name, g);
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <PageTitle title="Lager-Übersicht" sub={`${list.length} Artikel`} />
        <Link href="/artikel/neu" className="btn btn-primary">
          ➕ Neuer Artikel
        </Link>
      </div>
      <ErrorBox text={error} onRetry={reload} />

      <div className="card mb-4 space-y-3">
        <input
          className="input"
          type="search"
          placeholder="🔍 Suchen: Nummer, Bezeichnung, Lagerplatz …"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          <button className="pick !min-h-[48px]" aria-pressed={cat === "alle"} onClick={() => setCat("alle")}>
            Alle
          </button>
          {lager?.categories
            .filter((c) => !c.archived)
            .map((c) => (
              <button key={c.id} className="pick !min-h-[48px]" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
                {c.name}
              </button>
            ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="pick !min-h-[48px] text-base" aria-pressed={nurWarn} onClick={() => setNurWarn(!nurWarn)}>
            Nur Warnungen
          </button>
          <button className="pick !min-h-[48px] text-base" aria-pressed={archiv} onClick={() => setArchiv(!archiv)}>
            Archivierte zeigen
          </button>
        </div>
      </div>

      {list.length === 0 && <Empty text="Keine Artikel gefunden." />}

      {Array.from(groups.entries()).map(([name, arts]) => (
        <section key={name} className="mb-6">
          <h2 className="mb-2 border-b-4 border-blau pb-1 text-xl font-extrabold text-vw">{name}</h2>
          <div className="grid gap-3 lg:grid-cols-2">
            {arts.map((a) => (
              <Link key={a.id} href={`/artikel/${a.id}`} className="card block hover:border-blau">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-lg font-extrabold text-vw">{a.name}</div>
                    <div className="hint">
                      Nr. {a.article_no}
                      {a.location ? ` · ${a.location}` : ""}
                      {a.archived ? " · archiviert" : ""}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-lg font-extrabold">
                      {bestandText(a, a.stock).gross}
                      {bestandText(a, a.stock).klein && (
                        <div className="hint font-normal">{bestandText(a, a.stock).klein}</div>
                      )}
                    </div>
                    {!a.has_colors && !a.has_sizes && a.variants[0] && (
                      <div className="hint">Min. {fmtNum(a.variants[0].min_stock)}</div>
                    )}
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <AmpelBadge ampel={a.ampel} />
                  {a.variants.some((v) => v.mark) && (
                    <span className="text-sm font-bold text-blau">🛒 bestellt</span>
                  )}
                </div>
                {(a.has_colors || a.has_sizes) && (
                  <div className="mt-3">
                    <VariantMatrix article={a} />
                  </div>
                )}
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
