"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabase, errText } from "@/lib/supabase";
import { useLager } from "@/lib/lager-context";
import { variantLabel } from "@/lib/data";
import { fmtDateTime, fmtNum } from "@/lib/format";
import { loadRequests, Req, STATUS_STYLE, STATUS_TEXT } from "@/lib/requests";
import { Empty, ErrorBox, Loading, PageTitle } from "@/components/ui";

export default function MeineBestellungenPage() {
  const { lager } = useLager();
  const [list, setList] = useState<Req[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setList(await loadRequests({ limit: 50 }));
      setErr(null);
    } catch (e) {
      setErr(errText(e));
    }
  }, []);

  useEffect(() => {
    load();
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    const t = setInterval(load, 60000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(t);
    };
  }, [load]);

  async function zurueckziehen(id: number) {
    if (!window.confirm(`Bestellung Nr. ${id} wirklich zurückziehen?`)) return;
    const { error } = await supabase.rpc("anforderung_stornieren", { p_request_id: id });
    if (error) setErr(errText(error));
    load();
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-start justify-between gap-2">
        <PageTitle title="Meine Bestellungen" sub="Hier siehst du, was das Lager schon rausgegeben hat." />
        <button className="btn btn-secondary btn-small" onClick={load}>
          ↻ Aktualisieren
        </button>
      </div>
      <ErrorBox text={err} />
      {!list && !err && <Loading />}
      {list && list.length === 0 && <Empty text="Noch keine Bestellungen." />}
      <div className="space-y-3">
        {list?.map((r) => {
          const alleOffen = r.request_items.every((i) => i.status === "offen");
          const offen = r.request_items.filter((i) => i.status === "offen").length;
          return (
            <div key={r.id} className="card">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-extrabold text-vw">Bestellung Nr. {r.id}</div>
                  <div className="hint">{fmtDateTime(r.created_at)}</div>
                </div>
                <span
                  className={`rounded-full border-2 px-2.5 py-0.5 text-sm font-bold ${
                    offen ? STATUS_STYLE.offen : STATUS_STYLE.ausgegeben
                  }`}
                >
                  {offen ? `${offen} offen` : "erledigt"}
                </span>
              </div>
              {r.note && <p className="mb-2 text-sm text-gray-700">Notiz: {r.note}</p>}
              <div className="space-y-2">
                {r.request_items.map((i) => {
                  const v = lager?.variantById.get(i.variant_id);
                  const a = v ? lager?.articleById.get(v.article_id) : null;
                  return (
                    <div key={i.id} className="rounded-xl border border-gray-200 p-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-vw">
                            {a?.name ?? "Artikel"}
                            {v && variantLabel(v) && <span className="text-gray-700"> · {variantLabel(v)}</span>}
                          </div>
                          <div className="hint">
                            bestellt: {fmtNum(i.quantity)} {a?.unit.name}
                          </div>
                        </div>
                        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-sm font-bold ${STATUS_STYLE[i.status]}`}>
                          {STATUS_TEXT[i.status]}
                        </span>
                      </div>
                      {i.status === "ausgegeben" && (
                        <div className="mt-1 text-sm font-semibold text-[#14532d]">
                          ✓ {fmtNum(i.issued_quantity)} {a?.unit.name} ausgegeben am {fmtDateTime(i.handled_at)} von {i.handled_by_name}
                        </div>
                      )}
                      {i.status === "abgelehnt" && (
                        <div className="mt-1 text-sm font-semibold text-[#7d1414]">
                          Abgelehnt von {i.handled_by_name}: {i.handled_note}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              {alleOffen && !r.cancelled_at && (
                <button className="btn btn-danger btn-small mt-3" onClick={() => zurueckziehen(r.id)}>
                  Bestellung zurückziehen
                </button>
              )}
            </div>
          );
        })}
      </div>
      <Link href="/bestellen" className="btn btn-primary mt-5 w-full">
        🛒 Neue Bestellung
      </Link>
    </div>
  );
}
