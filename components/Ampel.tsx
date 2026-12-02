import { Ampel, AMPEL_TEXT } from "@/lib/ampel";

/** Form-Symbol je Stufe – auch ohne Farbe erkennbar */
export function AmpelIcon({ ampel, size = 18 }: { ampel: Ampel; size?: number }) {
  if (ampel === "rot")
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
        <polygon points="7,1 17,1 23,7 23,17 17,23 7,23 1,17 1,7" fill="currentColor" />
        <path d="M8 8l8 8M16 8l-8 8" stroke="#8f1111" strokeWidth="3" strokeLinecap="round" className="ampel-x" />
      </svg>
    );
  if (ampel === "orange")
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
        <polygon points="12,1 23,22 1,22" fill="currentColor" />
        <rect x="10.6" y="8" width="2.8" height="7" rx="1" fill="#ef6c00" />
        <rect x="10.6" y="16.6" width="2.8" height="2.8" rx="1" fill="#ef6c00" />
      </svg>
    );
  if (ampel === "gelb")
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
        <circle cx="12" cy="12" r="11" fill="currentColor" />
        <rect x="10.6" y="5.5" width="2.8" height="8" rx="1" fill="#ffd100" />
        <rect x="10.6" y="15.5" width="2.8" height="2.8" rx="1" fill="#ffd100" />
      </svg>
    );
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="11" fill="currentColor" />
      <path d="M6.5 12.5l3.5 3.5 7.5-8" stroke="#1d7a3a" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );
}

const STYLE: Record<Ampel, string> = {
  rot: "bg-a-rot text-white border-a-rot",
  orange: "bg-a-orange text-white border-a-orange",
  gelb: "bg-a-gelb text-black border-[#c9a400]",
  ok: "bg-white text-a-ok border-[#9cc9aa]",
};

export function ampelClass(a: Ampel) {
  return STYLE[a];
}

export function AmpelBadge({ ampel, short = false }: { ampel: Ampel; short?: boolean }) {
  const text = short ? { rot: "Dringend", orange: "Bestellen", gelb: "Bald", ok: "OK" }[ampel] : AMPEL_TEXT[ampel];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-2.5 py-0.5 text-sm font-bold ${STYLE[ampel]}`}
    >
      <AmpelIcon ampel={ampel} size={16} />
      {text}
    </span>
  );
}

/** Kleines Symbol mit Bestellt-Hinweis */
export function BestelltIcon() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border-2 border-blau bg-white px-2 py-0.5 text-sm font-bold text-blau">
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
        <path d="M3 6h2l2.2 10.5h11.3L21 8H7" stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinejoin="round" />
        <circle cx="9" cy="20" r="1.8" fill="currentColor" />
        <circle cx="17" cy="20" r="1.8" fill="currentColor" />
      </svg>
      bestellt
    </span>
  );
}
