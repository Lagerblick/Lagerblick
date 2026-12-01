"use client";

import { useState } from "react";

/** Einfaches Säulendiagramm (eine Reihe) mit Tooltip beim Antippen/Überfahren */
export function BarChart({
  data,
  format = (n) => String(n),
  height = 220,
  color = "#0b4a8f",
}: {
  data: { label: string; value: number }[];
  format?: (n: number) => string;
  height?: number;
  color?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const n = data.length || 1;
  const W = Math.max(320, n * 44);
  const top = 24;
  const bottom = 34;
  const left = 8;
  const plotH = height - top - bottom;
  const slot = (W - left * 2) / n;
  const barW = Math.min(36, slot * 0.6);
  const ticks = [0, 0.5, 1].map((t) => t * max);

  return (
    <div className="relative overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${height}`} width="100%" style={{ minWidth: Math.min(W, 640) }} role="img" aria-label="Diagramm">
        {ticks.map((t, i) => {
          const y = top + plotH - (t / max) * plotH;
          return (
            <g key={i}>
              <line x1={left} x2={W - left} y1={y} y2={y} stroke="#e3e7ee" strokeWidth={1} />
              <text x={W - left} y={y - 3} textAnchor="end" fontSize="10" fill="#6b7280">
                {format(t)}
              </text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = (d.value / max) * plotH;
          const x = left + i * slot + (slot - barW) / 2;
          const y = top + plotH - h;
          const r = Math.min(4, h / 2, barW / 2);
          const path =
            h <= 0
              ? ""
              : `M${x},${top + plotH} L${x},${y + r} Q${x},${y} ${x + r},${y} L${x + barW - r},${y} Q${x + barW},${y} ${x + barW},${y + r} L${x + barW},${top + plotH} Z`;
          return (
            <g
              key={i}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onClick={() => setHover(hover === i ? null : i)}
              style={{ cursor: "pointer" }}
            >
              <rect x={left + i * slot} y={top} width={slot} height={plotH} fill="transparent" />
              {path && <path d={path} fill={hover === i ? "#001e50" : color} />}
              <text x={left + i * slot + slot / 2} y={height - 14} textAnchor="middle" fontSize="10.5" fill="#374151">
                {d.label}
              </text>
            </g>
          );
        })}
        <line x1={left} x2={W - left} y1={top + plotH} y2={top + plotH} stroke="#9ca3af" strokeWidth={1} />
      </svg>
      {hover !== null && data[hover] && (
        <div className="pointer-events-none absolute left-2 top-0 rounded-lg bg-vw px-3 py-1.5 text-sm font-bold text-white shadow">
          {data[hover].label}: {format(data[hover].value)}
        </div>
      )}
    </div>
  );
}

/** Horizontale Balken für Ranglisten */
export function HBars({ data, format = (n) => String(n) }: { data: { label: string; value: number; sub?: string }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="space-y-2">
      {data.map((d, i) => (
        <div key={i}>
          <div className="flex justify-between gap-2 text-sm">
            <span className="truncate font-semibold">{d.label}</span>
            <span className="shrink-0 font-bold">{format(d.value)}</span>
          </div>
          <div className="mt-0.5 h-2.5 rounded-full bg-gray-100">
            <div className="h-full rounded-full bg-[#0b4a8f]" style={{ width: `${(d.value / max) * 100}%` }} />
          </div>
          {d.sub && <div className="hint text-xs">{d.sub}</div>}
        </div>
      ))}
    </div>
  );
}
