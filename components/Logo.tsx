/** Schlichtes 53B-Logo: schwarze „53B“ mit blauem und rotem Streifen */
export function Logo53B({ size = 44, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size * 1.5}
      height={size}
      viewBox="0 0 120 80"
      className={className}
      role="img"
      aria-label="Halle 53B"
    >
      <rect x="0" y="0" width="120" height="80" rx="12" fill="#fff" />
      <text
        x="60"
        y="47"
        textAnchor="middle"
        fontFamily="'Arial Black', 'Segoe UI Black', Arial, sans-serif"
        fontWeight="900"
        fontSize="42"
        fill="#000"
        letterSpacing="1"
      >
        53B
      </text>
      <rect x="14" y="55" width="92" height="7" fill="#0072ce" />
      <rect x="14" y="65" width="92" height="7" fill="#e30613" />
    </svg>
  );
}

export function LogoFull({ dark = true }: { dark?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <Logo53B size={40} />
      <div className={dark ? "text-white" : "text-vw"}>
        <div className="text-xl font-extrabold leading-none tracking-tight">LagerBlick</div>
        <div className={`text-xs ${dark ? "text-white/70" : "text-gray-500"}`}>Halle 53B · Kunststofflackiererei</div>
      </div>
    </div>
  );
}
