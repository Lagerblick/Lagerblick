"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase, errText } from "@/lib/supabase";
import { useLager } from "@/lib/lager-context";
import { variantLabel, inPacks } from "@/lib/data";
import { fmtDateTime, fmtNum, parseNum } from "@/lib/format";
import { loadRequests, Req, ReqItem, STATUS_STYLE, STATUS_TEXT } from "@/lib/requests";
import { AmpelBadge } from "@/components/Ampel";
import { Empty, ErrorBox, Loading, OkBox, PageTitle } from "@/components/ui";

export default function AnfragenPage() {
  const { lager, reload } = useLager();
  const [offen, setOffen] = useState<Req[] | null>(null);
  const [erledigt, setErledigt] = useState<Req[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const alle = await loadRequests({ seitTagen: 30, limit: 200 });
      setOffen(alle.filter((r) => r.request_items.some((i) => i.status === "offen")).reverse());
      setErledigt(alle.filter((r) => !r.request_items.some((i) => i.status === "offen")).slice(0, 20));
      setErr(null);
    } catch (e) {
      setErr(errText(e));
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);

  async function fertig(text: string) {
    setOk(text);
    await Promise.all([load(), reload()]);
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex items-start justify-between gap-2">
        <PageTitle title="Anfragen" sub="Bestellungen von Lackebene und NEO. „Ausgegeben“ bucht automatisch die Ausgabe." />
        <button className="btn btn-secondary btn-small" onClick={load}>
          ↻ Aktualisieren
        </button>
      </div>
      <OkBox text={ok} />
      <ErrorBox text={err} />
      {!offen && !err && <Loading />}
      {offen && offen.length === 0 && <Empty text="Keine offenen Bestellungen. ✓" />}

      <div className="space-y-4">
        {offen?.map((r) => (
          <div key={r.id} className="card border-2 border-blau">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-lg font-extrabold text-vw">
                  {r.requested_by_name} · Nr. {r.id}
                </div>
                <div className="hint">{fmtDateTime(r.created_at)}</div>
              </div>
            </div>
            {r.note && <p className="mb-2 rounded-lg bg-vw-3 p-2 font-semibold text-vw">Notiz: {r.note}</p>}
            <div className="space-y-2">
              {r.request_items.map((i) => (
                <Position key={i.id} item={i} wer={r.requested_by_name} onDone={fertig} onError={setErr} />
              ))}
            </div>
          </div>
        ))}
      </div>

      {erledigt.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-lg font-extrabold text-vw">Erledigt (letzte 30 Tage)</h2>
          <div className="space-y-2">
            {erledigt.map((r) => (
              <div key={r.id} className="card">
                <div className="font-bold text-vw">
                  {r.requested_by_name} · Nr. {r.id} <span className="hint font-normal">· {fmtDateTime(r.created_at)}</span>
                </div>
                <ul className="mt-1 space-y-0.5 text-sm">
                  {r.request_items.map((i) => {
                    const v = lager?.variantById.get(i.variant_id);
                    const a = v ? lager?.articleById.get(v.article_id) : null;
                    return (
                      <li key={i.id}>
                        {a?.name ?? "?"}
                        {v && variantLabel(v) ? ` · ${variantLabel(v)}` : ""}: {fmtNum(i.issued_quantity ?? i.quantity)} {a?.unit.name} –{" "}
                        <span className="font-semibold">{STATUS_TEXT[i.status]}</span>
                        {i.handled_by_name ? ` (${i.handled_by_name})` : ""}
                        {i.handled_note ? ` – ${i.handled_note}` : ""}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Position({
  item,
  wer,
  onDone,
  onError,
}: {
  item: ReqItem;
  wer: string;
  onDone: (t: string) => Promise<void>;
  onError: (t: string | null) => void;
}) {
  const { lager } = useLager();
  const v = lager?.variantById.get(item.variant_id);
  const a = v ? lager?.articleById.get(v.article_id) : null;
  const bestand = v?.stock ?? 0;
  const [menge, setMenge] = useState(String(Math.min(item.quantity, Math.max(0, bestand))).replace(".", ","));
  const [ablehnen, setAblehnen] = useState(false);
  const [grund, setGrund] = useState("");
  const [busy, setBusy] = useState(false);

  if (item.status !== "offen") {
    return (
      <div className="flex items-center justify-between gap-2 rounded-xl border border-gray-200 p-2 opacity-70">
        <span>
          {a?.name}
          {v && variantLabel(v) ? ` · ${variantLabel(v)}` : ""}: {fmtNum(item.issued_quantity ?? item.quantity)} {a?.unit.name}
        </span>
        <span className={`rounded-full border px-2 py-0.5 text-sm font-bold ${STATUS_STYLE[item.status]}`}>{STATUS_TEXT[item.status]}</span>
      </div>
    );
  }

  const m = parseNum(menge);

  async function ausgeben() {
    if (!m || m <= 0) return onError("Bitte eine Menge größer als 0 eingeben.");
    setBusy(true);
    onError(null);
    const { error } = await supabase.rpc("anforderung_ausgeben", { p_item_id: item.id, p_menge: m, p_schicht: null });
    setBusy(false);
    if (error) return onError(errText(error));
    await onDone(`${fmtNum(m)} ${a?.unit.name} ${a?.name} an ${wer} ausgegeben und gebucht.`);
  }

  async function abgelehnt() {
    if (!grund.trim()) return onError("Bitte einen Grund angeben.");
    setBusy(true);
    onError(null);
    const { error } = await supabase.rpc("anforderung_ablehnen", { p_item_id: item.id, p_grund: grund.trim() });
    setBusy(false);
    if (error) return onError(errText(error));
    await onDone(`Position abgelehnt.`);
  }

  return (
    <div className="rounded-xl border-2 border-gray-200 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-lg font-bold text-vw">
            {a?.name ?? "Artikel"}
            {v && variantLabel(v) && <span className="text-gray-700"> · {variantLabel(v)}</span>}
          </div>
          <div className="hint">
            Nr. {a?.article_no}
            {a?.location ? ` · ${a.location}` : ""}
          </div>
          <div className="mt-1 font-semibold">
            Bestellt: {fmtNum(item.quantity)} {a?.unit.name}
            {a?.pack_size ? ` (${inPacks(a, item.quantity)})` : ""}
          </div>
          <div className="hint">
            Im Lager: {fmtNum(bestand)} {a?.unit.name}
          </div>
        </div>
        {v && v.ampel !== "ok" && <AmpelBadge ampel={v.ampel} short />}
      </div>

      {!ablehnen ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            className="input !w-24 text-center text-lg font-bold"
            inputMode="decimal"
            value={menge}
            onChange={(e) => setMenge(e.target.value)}
            aria-label="Ausgegebene Menge"
          />
          <span>{a?.unit.name}</span>
          <button className="btn btn-primary flex-1" disabled={busy || bestand <= 0} onClick={ausgeben}>
            ✓ Ausgegeben
          </button>
          <button className="btn btn-secondary" disabled={busy} onClick={() => setAblehnen(true)}>
            Ablehnen
          </button>
          {bestand <= 0 && <p className="w-full font-semibold text-a-rot">Bestand 0 – nicht vorrätig.</p>}
          {m !== null && m > bestand && bestand > 0 && (
            <p className="w-full font-semibold text-[#7d1414]">Nur {fmtNum(bestand)} vorhanden.</p>
          )}
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          <input className="input" autoFocus value={grund} onChange={(e) => setGrund(e.target.value)} placeholder="Grund, z. B. nicht vorrätig – ist bestellt" />
          <div className="flex gap-2">
            <button className="btn btn-danger flex-1" disabled={busy} onClick={abgelehnt}>
              Ablehnen
            </button>
            <button className="btn btn-secondary" onClick={() => setAblehnen(false)}>
              Abbrechen
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
