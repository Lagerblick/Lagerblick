"use client";

import Link from "next/link";

export function PageTitle({ title, sub, back }: { title: string; sub?: string; back?: string }) {
  return (
    <div className="mb-4">
      {back && (
        <Link href={back} className="mb-1 inline-flex min-h-[44px] items-center text-base font-semibold text-blau">
          ← Zurück
        </Link>
      )}
      <h1 className="text-2xl font-extrabold text-vw md:text-3xl">{title}</h1>
      {sub && <p className="hint mt-1">{sub}</p>}
    </div>
  );
}

export function Loading({ text = "Lädt …" }: { text?: string }) {
  return (
    <div className="flex items-center gap-3 py-10 text-lg text-gray-600">
      <span className="inline-block h-6 w-6 animate-spin rounded-full border-4 border-vw-3 border-t-vw" />
      {text}
    </div>
  );
}

export function ErrorBox({ text, onRetry }: { text: string | null; onRetry?: () => void }) {
  if (!text) return null;
  return (
    <div role="alert" className="my-3 rounded-xl border-2 border-[#d9a3a3] bg-[#fdf1f1] p-3 font-semibold text-[#7d1414]">
      ⚠ {text}
      {onRetry && (
        <button className="btn btn-secondary btn-small ml-3" onClick={onRetry}>
          Nochmal versuchen
        </button>
      )}
    </div>
  );
}

export function OkBox({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <div role="status" className="my-3 rounded-xl border-2 border-[#9cc9aa] bg-[#eef8f1] p-3 font-semibold text-[#14532d]">
      ✓ {text}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="hint mt-1 block">{hint}</span>}
    </label>
  );
}

/** Mengen-Eingabe mit großen − / + Knöpfen */
export function MengeInput({
  value,
  onChange,
  unit,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  unit?: string;
  autoFocus?: boolean;
}) {
  const n = Number(String(value).replace(",", ".")) || 0;
  const set = (x: number) => onChange(String(Math.max(0, Math.round(x * 100) / 100)).replace(".", ","));
  return (
    <div className="flex items-stretch gap-2">
      <button type="button" className="btn btn-secondary w-16 text-3xl" onClick={() => set(n - 1)} aria-label="weniger">
        −
      </button>
      <div className="relative flex-1">
        <input
          className="input h-full text-center text-2xl font-bold"
          inputMode="decimal"
          value={value}
          autoFocus={autoFocus}
          onChange={(e) => onChange(e.target.value.replace(/[^0-9,.]/g, ""))}
          onFocus={(e) => e.target.select()}
          aria-label="Menge"
        />
        {unit && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">{unit}</span>}
      </div>
      <button type="button" className="btn btn-secondary w-16 text-3xl" onClick={() => set(n + 1)} aria-label="mehr">
        +
      </button>
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return <p className="rounded-xl border-2 border-dashed border-gray-300 p-6 text-center text-gray-500">{text}</p>;
}
