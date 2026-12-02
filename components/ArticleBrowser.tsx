"use client";

import { useMemo, useState } from "react";
import { Article, searchArticles } from "@/lib/data";
import { useLager } from "@/lib/lager-context";
import { ArticleRow } from "./ArticleSearch";

/** Suche + Kategorie-Auswahl + scrollbare Liste aller Artikel (Handy und PC) */
export function ArticleBrowser({ onPick, hideStock = false }: { onPick: (a: Article) => void; hideStock?: boolean }) {
  const { lager } = useLager();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("alle");

  const list = useMemo(() => {
    if (!lager) return [];
    let l = q.trim() ? searchArticles(lager, q) : lager.articles.filter((a) => !a.archived);
    if (cat !== "alle") l = l.filter((a) => a.category_id === cat);
    return l;
  }, [lager, q, cat]);

  return (
    <div className="space-y-3">
      <div className="relative">
        <input
          className="input pl-11"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Artikelnummer oder Bezeichnung …"
          autoCorrect="off"
          aria-label="Artikel suchen"
        />
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xl">🔍</span>
      </div>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        <button className="pick !min-h-[44px] shrink-0 text-base" aria-pressed={cat === "alle"} onClick={() => setCat("alle")}>
          Alle
        </button>
        {lager?.categories
          .filter((c) => !c.archived)
          .map((c) => (
            <button
              key={c.id}
              className="pick !min-h-[44px] shrink-0 text-base"
              aria-pressed={cat === c.id}
              onClick={() => setCat(c.id)}
            >
              {c.name}
            </button>
          ))}
      </div>
      <div className="hint">{list.length} Artikel</div>
      <div className="space-y-2">
        {list.length === 0 && <p className="hint p-2">Nichts gefunden.</p>}
        {list.map((a) => (
          <ArticleRow key={a.id} a={a} hideStock={hideStock} onClick={() => onPick(a)} />
        ))}
      </div>
    </div>
  );
}
