"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase, errText } from "@/lib/supabase";
import { useLager } from "@/lib/lager-context";
import { fmtDateTime } from "@/lib/format";
import { Empty, ErrorBox, Loading, PageTitle } from "@/components/ui";

type Inv = {
  id: string;
  category_id: string | null;
  status: string;
  started_at: string;
  started_by_name: string;
  finished_at: string | null;
  finished_by_name: string | null;
  booked_count: number | null;
};

export default function InventurListePage() {
  const router = useRouter();
  const { lager } = useLager();
  const [list, setList] = useState<Inv[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase
      .from("inventories")
      .select("*")
      .order("started_at", { ascending: false })
      .limit(30)
      .then(({ data, error }) => {
        if (error) setErr(errText(error));
        setList((data as Inv[]) || []);
      });
  }, []);

  const scope = (cid: string | null) =>
    cid ? lager?.categories.find((c) => c.id === cid)?.name || "Kategorie" : "Ganzes Lager";

  async function start(cid: string | null) {
    setBusy(true);
    setErr(null);
    const { data, error } = await supabase.rpc("inventur_starten", { p_category_id: cid });
    setBusy(false);
    if (error) return setErr(errText(error));
    router.push(`/inventur/${data}`);
  }

  const offen = (list || []).filter((i) => i.status === "offen");
  const fertig = (list || []).filter((i) => i.status !== "offen");

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle
        title="Inventur"
        sub="Artikel für Artikel zählen. Am Ende werden alle Unterschiede als Korrektur gebucht. Auch ideal für die Erstübernahme von den Zetteln."
      />
      <ErrorBox text={err} />
      {list === null && <Loading />}

      {offen.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 text-lg font-extrabold text-vw">Offene Inventur – weitermachen</h2>
          <div className="space-y-2">
            {offen.map((i) => (
              <Link key={i.id} href={`/inventur/${i.id}`} className="card flex items-center justify-between hover:border-blau">
                <div>
                  <div className="font-extrabold text-vw">{scope(i.category_id)}</div>
                  <div className="hint">
                    Begonnen {fmtDateTime(i.started_at)} von {i.started_by_name}
                  </div>
                </div>
                <span className="btn btn-primary btn-small">Weiter →</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="card mb-6">
        <h2 className="mb-3 text-lg font-extrabold text-vw">Neue Inventur starten</h2>
        <div className="grid gap-2">
          <button className="btn btn-primary" disabled={busy} onClick={() => start(null)}>
            Ganzes Lager
          </button>
          <div className="grid grid-cols-2 gap-2">
            {lager?.categories
              .filter((c) => !c.archived)
              .map((c) => (
                <button key={c.id} className="btn btn-secondary" disabled={busy} onClick={() => start(c.id)}>
                  {c.name}
                </button>
              ))}
          </div>
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-extrabold text-vw">Frühere Inventuren</h2>
        {list && fertig.length === 0 && <Empty text="Noch keine abgeschlossenen Inventuren." />}
        <div className="space-y-2">
          {fertig.map((i) => (
            <div key={i.id} className="card">
              <div className="font-bold text-vw">
                {scope(i.category_id)} · {i.status === "abgeschlossen" ? "abgeschlossen" : "verworfen"}
              </div>
              <div className="hint">
                {fmtDateTime(i.started_at)} ({i.started_by_name})
                {i.finished_at ? ` → ${fmtDateTime(i.finished_at)} (${i.finished_by_name})` : ""}
                {i.status === "abgeschlossen" ? ` · ${i.booked_count ?? 0} Korrekturen gebucht` : ""}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
