"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase, errText } from "@/lib/supabase";
import { useLager } from "@/lib/lager-context";
import { parseNum, fmtDay, fmtNum } from "@/lib/format";
import { compareColor, compareSize, uniqueSorted } from "@/lib/sizes";
import { ChipInput } from "@/components/ChipInput";
import { QuickAdd } from "@/components/QuickAdd";
import { ErrorBox, Field, Loading, PageTitle } from "@/components/ui";

type Row = { key: string; color: string | null; size: string | null; min: string; anfang: string; aktiv: boolean };

export default function NeuerArtikelPage() {
  const router = useRouter();
  const { lager, loading, reload } = useLager();

  const [nr, setNr] = useState("");
  const [name, setName] = useState("");
  const [catId, setCatId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [hasColors, setHasColors] = useState(false);
  const [hasSizes, setHasSizes] = useState(false);
  const [colors, setColors] = useState<string[]>([]);
  const [sizes, setSizes] = useState<string[]>([]);
  const [location, setLocation] = useState("");
  const [price, setPrice] = useState("");
  const [supplier, setSupplier] = useState("");
  const [supplierNo, setSupplierNo] = useState("");
  const [note, setNote] = useState("");
  const [packName, setPackName] = useState("Karton");
  const [packSize, setPackSize] = useState("");
  const [min, setMin] = useState("");
  const [anfang, setAnfang] = useState("");
  const [orange, setOrange] = useState("");
  const [rot, setRot] = useState("");
  const [ablauf, setAblauf] = useState("");
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [alleMin, setAlleMin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cat = lager?.categories.find((c) => c.id === catId);
  const isFilter = !!cat?.has_expiry;

  // Vorschläge aus vorhandenen Artikeln
  const colorSugg = useMemo(
    () => uniqueSorted(lager ? Array.from(lager.variantById.values()).map((v) => v.color) : [], compareColor).slice(0, 12),
    [lager]
  );
  const sizeSugg = useMemo(
    () => uniqueSorted(lager ? Array.from(lager.variantById.values()).map((v) => v.size) : [], compareSize).slice(0, 20),
    [lager]
  );

  // Alle Kombinationen Farbe × Größe
  const combos = useMemo(() => {
    if (!hasColors && !hasSizes) return [];
    const cs = hasColors ? colors : [null];
    const ss = hasSizes ? [...sizes].sort(compareSize) : [null];
    const out: Row[] = [];
    for (const c of cs)
      for (const s of ss) {
        const key = `${c ?? ""}|${s ?? ""}`;
        out.push(rows[key] || { key, color: c, size: s, min: "", anfang: "", aktiv: true });
      }
    return out;
  }, [hasColors, hasSizes, colors, sizes, rows]);

  const setRow = (r: Row, patch: Partial<Row>) => setRows((prev) => ({ ...prev, [r.key]: { ...r, ...patch } }));

  async function save() {
    setError(null);
    if (!nr.trim()) return setError("Bitte eine Artikelnummer eingeben.");
    if (!name.trim()) return setError("Bitte einen Klartext eingeben.");
    if (!catId) return setError("Bitte eine Kategorie wählen.");
    if (!unitId) return setError("Bitte eine Einheit wählen.");
    if (price.trim() && parseNum(price) === null) return setError("Der Preis ist keine gültige Zahl.");
    if (packSize.trim() && !((parseNum(packSize) ?? 0) > 0)) return setError("Der Inhalt pro Verpackung muss größer als 0 sein.");

    let variants: any[];
    if (!hasColors && !hasSizes) {
      const m0 = parseNum(min) ?? 0;
      const o0 = orange.trim() ? parseNum(orange) : null;
      const r0 = rot.trim() ? parseNum(rot) : null;
      if ((orange.trim() && o0 === null) || (rot.trim() && r0 === null)) return setError("Ampel-Grenzen müssen Zahlen sein.");
      if ((r0 ?? 0) > (o0 ?? m0 / 2) || (o0 ?? m0 / 2) > m0)
        return setError("Die Grenzen müssen so sein: Rot ≤ Orange ≤ Gelb (z. B. Gelb 250, Orange 150, Rot 100).");
      variants = [{ min_stock: m0, warn_orange: o0, warn_rot: r0, anfang: parseNum(anfang) ?? 0, ablauf: ablauf || null }];
    } else {
      if (hasColors && colors.length === 0) return setError("Bitte mindestens eine Farbe eintragen.");
      if (hasSizes && sizes.length === 0) return setError("Bitte mindestens eine Größe eintragen.");
      variants = combos
        .filter((r) => r.aktiv)
        .map((r) => ({
          color: r.color,
          size: r.size,
          min_stock: parseNum(r.min) ?? 0,
          anfang: parseNum(r.anfang) ?? 0,
          ablauf: ablauf || null,
        }));
      if (variants.length === 0) return setError("Bitte mindestens eine Farbe/Größe auswählen.");
    }
    if (isFilter && variants.some((v) => v.anfang > 0) && !ablauf)
      return setError("Für den Anfangsbestand von Filtern bitte das Ablaufdatum eingeben.");
    if (variants.some((v) => v.anfang < 0 || v.min_stock < 0)) return setError("Zahlen dürfen nicht negativ sein.");

    setBusy(true);
    const { data, error } = await supabase.rpc("artikel_anlegen", {
      p: {
        article_no: nr.trim(),
        name: name.trim(),
        category_id: catId,
        unit_id: unitId,
        has_colors: hasColors,
        has_sizes: hasSizes,
        location,
        price: price.trim() ? parseNum(price) : null,
        supplier,
        supplier_no: supplierNo,
        pack_size: packSize.trim() ? parseNum(packSize) : null,
        pack_name: packSize.trim() ? packName.trim() || "Karton" : null,
        note,
        variants,
      },
    });
    setBusy(false);
    if (error) return setError(errText(error));
    await reload();
    router.replace(`/artikel/${data}`);
  }

  if (loading && !lager) return <Loading />;

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Neuer Artikel" back="/lager" />
      <div className="space-y-5">
        <div className="card space-y-4">
          <Field label="Artikelnummer *">
            <input className="input" value={nr} onChange={(e) => setNr(e.target.value)} autoCapitalize="characters" />
          </Field>
          <Field label="Klartext (Bezeichnung) *" hint="z. B. Gewebeklebeband 50 mm silber">
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>

          <div>
            <span className="label">Kategorie *</span>
            <div className="flex flex-wrap gap-2">
              {lager?.categories
                .filter((c) => !c.archived)
                .map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="pick !min-h-[52px]"
                    aria-pressed={catId === c.id}
                    onClick={() => {
                      setCatId(c.id);
                      if (c.name.toLowerCase() === "kleidung") setHasSizes(true);
                    }}
                  >
                    {c.name}
                  </button>
                ))}
            </div>
            <QuickAdd
              table="categories"
              label="Neue Kategorie"
              onDone={async (id) => {
                await reload();
                setCatId(id);
              }}
            />
            {isFilter && <p className="hint mt-1">Bei dieser Kategorie wird bei jedem Eingang ein Ablaufdatum abgefragt.</p>}
          </div>

          <div>
            <span className="label">Einheit *</span>
            <div className="flex flex-wrap gap-2">
              {lager?.units
                .filter((u) => !u.archived)
                .map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    className="pick !min-h-[52px]"
                    aria-pressed={unitId === u.id}
                    onClick={() => setUnitId(u.id)}
                  >
                    {u.name}
                  </button>
                ))}
            </div>
            <QuickAdd
              table="units"
              label="Neue Einheit"
              onDone={async (id) => {
                await reload();
                setUnitId(id);
              }}
            />
          </div>
        </div>

        {/* Farben / Größen */}
        <div className="card space-y-4">
          <span className="label">Hat dieser Artikel Farben und/oder Größen?</span>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="pick" aria-pressed={hasColors} onClick={() => setHasColors(!hasColors)}>
              {hasColors ? "✓ " : ""}Farben
            </button>
            <button type="button" className="pick" aria-pressed={hasSizes} onClick={() => setHasSizes(!hasSizes)}>
              {hasSizes ? "✓ " : ""}Größen
            </button>
          </div>

          {hasColors && (
            <ChipInput label="Farben" values={colors} onChange={setColors} placeholder="z. B. blau" suggestions={colorSugg} />
          )}
          {hasSizes && (
            <ChipInput
              label="Größen"
              values={sizes}
              onChange={setSizes}
              placeholder="z. B. 52 oder XL (mehrere mit Komma)"
              suggestions={sizeSugg}
            />
          )}

          {!hasColors && !hasSizes && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Mindestbestand (Gelb ab)" hint="0 = keine Bestell-Warnung">
                <input className="input" inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} />
              </Field>
              <Field label="Anfangsbestand" hint="Was jetzt im Lager liegt">
                <input className="input" inputMode="decimal" value={anfang} onChange={(e) => setAnfang(e.target.value)} />
              </Field>
              <Field label="Orange ab (freiwillig)" hint={`leer = Hälfte: ${fmtNum((parseNum(min) ?? 0) / 2)}`}>
                <input className="input" inputMode="decimal" value={orange} onChange={(e) => setOrange(e.target.value)} />
              </Field>
              <Field label="Rot ab (freiwillig)" hint="leer = erst bei 0">
                <input className="input" inputMode="decimal" value={rot} onChange={(e) => setRot(e.target.value)} />
              </Field>
            </div>
          )}

          {combos.length > 0 && (
            <div>
              <div className="mb-2 flex flex-wrap items-end gap-2">
                <Field label="Mindestbestand für alle setzen">
                  <input className="input w-32" inputMode="decimal" value={alleMin} onChange={(e) => setAlleMin(e.target.value)} />
                </Field>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    const next = { ...rows };
                    for (const r of combos) next[r.key] = { ...r, min: alleMin };
                    setRows(next);
                  }}
                >
                  Übernehmen
                </button>
              </div>
              <p className="hint mb-2">Pro Farbe/Größe: Mindestbestand und Anfangsbestand. Nicht vorhandene Kombinationen abwählen.</p>
              <div className="space-y-2">
                {combos.map((r) => (
                  <div
                    key={r.key}
                    className={`grid grid-cols-[1fr_88px_88px] items-center gap-2 rounded-xl border-2 p-2 ${
                      r.aktiv ? "border-gray-200 bg-white" : "border-dashed border-gray-300 bg-gray-50 opacity-60"
                    }`}
                  >
                    <button
                      type="button"
                      className="flex min-h-[48px] items-center gap-2 text-left font-bold text-vw"
                      onClick={() => setRow(r, { aktiv: !r.aktiv })}
                    >
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border-2 border-vw">
                        {r.aktiv ? "✓" : ""}
                      </span>
                      {[r.color, r.size ? `Gr. ${r.size}` : null].filter(Boolean).join(" · ")}
                    </button>
                    <input
                      className="input !min-h-[48px] text-center"
                      inputMode="decimal"
                      placeholder="Min."
                      aria-label="Mindestbestand"
                      value={r.min}
                      disabled={!r.aktiv}
                      onChange={(e) => setRow(r, { min: e.target.value })}
                    />
                    <input
                      className="input !min-h-[48px] text-center"
                      inputMode="decimal"
                      placeholder="Bestand"
                      aria-label="Anfangsbestand"
                      value={r.anfang}
                      disabled={!r.aktiv}
                      onChange={(e) => setRow(r, { anfang: e.target.value })}
                    />
                  </div>
                ))}
              </div>
              <div className="hint mt-1 grid grid-cols-[1fr_88px_88px] gap-2 px-2 text-center">
                <span />
                <span>Mindest</span>
                <span>Anfang</span>
              </div>
            </div>
          )}

          {isFilter && (
            <Field label="Ablaufdatum des Anfangsbestands" hint={ablauf ? `Ablauf: ${fmtDay(ablauf)}` : "Pflicht, wenn ein Anfangsbestand eingetragen ist"}>
              <input type="date" className="input" value={ablauf} onChange={(e) => setAblauf(e.target.value)} />
            </Field>
          )}
        </div>

        {/* Optionale Angaben */}
        <div className="card space-y-4">
          <span className="label">Weitere Angaben (freiwillig)</span>
          <Field label="Lagerplatz" hint="z. B. Regal 3, Fach B">
            <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} />
          </Field>
          <div>
            <span className="label">Verpackung (z. B. Karton)</span>
            <div className="grid grid-cols-2 gap-3">
              <input className="input" value={packName} onChange={(e) => setPackName(e.target.value)} placeholder="Karton" aria-label="Name der Verpackung" />
              <input className="input" inputMode="decimal" value={packSize} onChange={(e) => setPackSize(e.target.value)} placeholder="Inhalt, z. B. 50" aria-label="Inhalt pro Verpackung" />
            </div>
            <span className="hint mt-1 block">
              {parseNum(packSize)
                ? `1 ${packName || "Karton"} = ${fmtNum(parseNum(packSize))} ${lager?.units.find((u) => u.id === unitId)?.name || "Einheiten"}. Beim Eingang kann man dann einfach in ${packName || "Karton"} buchen.`
                : "Leer lassen, wenn es keine feste Verpackungsgröße gibt."}
            </span>
          </div>
          <Field label="Preis pro Einheit (€)">
            <input className="input" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="z. B. 3,49" />
          </Field>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Lieferant">
              <input className="input" value={supplier} onChange={(e) => setSupplier(e.target.value)} />
            </Field>
            <Field label="Bestellnummer beim Lieferanten">
              <input className="input" value={supplierNo} onChange={(e) => setSupplierNo(e.target.value)} />
            </Field>
          </div>
          <Field label="Notiz">
            <textarea className="input" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>

        <ErrorBox text={error} />
        <button className="btn btn-primary btn-big w-full" disabled={busy} onClick={save}>
          {busy ? "Wird gespeichert …" : "Artikel anlegen"}
        </button>
      </div>
    </div>
  );
}
