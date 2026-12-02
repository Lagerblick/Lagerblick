"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Article, searchArticles, bestandText } from "@/lib/data";
import { useLager } from "@/lib/lager-context";
import { fmtNum } from "@/lib/format";
import { AmpelBadge } from "./Ampel";

export function ArticleRow({ a, onClick, href, hideStock }: { a: Article; onClick?: () => void; href?: string; hideStock?: boolean }) {
  const inner = (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="truncate text-lg font-bold text-vw">{a.name}</div>
        <div className="hint truncate">
          Nr. {a.article_no} · {a.category.name}
          {a.location && !hideStock ? ` · ${a.location}` : ""}
          {a.archived ? " · archiviert" : ""}
        </div>
      </div>
      {!hideStock && (
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="font-bold">
          {bestandText(a, a.stock).gross}
        </span>
        {a.ampel !== "ok" && <AmpelBadge ampel={a.ampel} short />}
      </div>
      )}
    </div>
  );
  const cls = "block w-full rounded-xl border-2 border-gray-200 bg-white p-3 text-left hover:border-blau min-h-[64px]";
  if (href)
    return (
      <Link href={href} className={cls}>
        {inner}
      </Link>
    );
  return (
    <button type="button" className={cls} onClick={onClick}>
      {inner}
    </button>
  );
}

/** Suchfeld für Artikelnummer oder Klartext */
export function ArticleSearch({
  onPick,
  linkTo,
  autoFocus,
  placeholder = "Artikelnummer oder Bezeichnung …",
  includeArchived = false,
  hideStock = false,
}: {
  onPick?: (a: Article) => void;
  linkTo?: (a: Article) => string;
  autoFocus?: boolean;
  placeholder?: string;
  includeArchived?: boolean;
  hideStock?: boolean;
}) {
  const { lager } = useLager();
  const [q, setQ] = useState("");
  const hits = useMemo(() => searchArticles(lager, q, includeArchived).slice(0, 25), [lager, q, includeArchived]);

  return (
    <div>
      <div className="relative">
        <input
          className="input pl-11"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder}
          autoFocus={autoFocus}
          autoCorrect="off"
          aria-label="Artikel suchen"
        />
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xl">🔍</span>
      </div>
      {q.trim() && (
        <div className="mt-2 space-y-2">
          {hits.length === 0 && <p className="hint p-2">Nichts gefunden.</p>}
          {hits.map((a) => (
            <ArticleRow
              key={a.id}
              a={a}
              hideStock={hideStock}
              href={linkTo ? linkTo(a) : undefined}
              onClick={
                onPick
                  ? () => {
                      onPick(a);
                      setQ("");
                    }
                  : undefined
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
