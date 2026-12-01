"use client";

import { useState } from "react";

/** Liste von Werten (z. B. Farben, Größen) mit Hinzufügen/Entfernen */
export function ChipInput({
  label,
  values,
  onChange,
  placeholder,
  suggestions = [],
  inputMode,
}: {
  label: string;
  values: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  suggestions?: string[];
  inputMode?: "text" | "numeric";
}) {
  const [text, setText] = useState("");
  const add = (raw: string) => {
    const parts = raw
      .split(/[,;]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const next = [...values];
    for (const p of parts) if (!next.some((x) => x.toLowerCase() === p.toLowerCase())) next.push(p);
    onChange(next);
    setText("");
  };
  const offen = suggestions.filter((s) => !values.some((v) => v.toLowerCase() === s.toLowerCase()));
  return (
    <div>
      <span className="label">{label}</span>
      <div className="flex gap-2">
        <input
          className="input"
          value={text}
          placeholder={placeholder}
          inputMode={inputMode === "numeric" ? "text" : undefined}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (text.trim()) add(text);
            }
          }}
        />
        <button type="button" className="btn btn-secondary shrink-0" onClick={() => text.trim() && add(text)}>
          + Dazu
        </button>
      </div>
      {values.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {values.map((v) => (
            <span key={v} className="inline-flex items-center gap-1 rounded-full bg-vw px-3 py-1.5 font-bold text-white">
              {v}
              <button
                type="button"
                className="ml-1 inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/20"
                onClick={() => onChange(values.filter((x) => x !== v))}
                aria-label={`${v} entfernen`}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      {offen.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          <span className="hint w-full">Schnell wählen:</span>
          {offen.map((s) => (
            <button
              key={s}
              type="button"
              className="rounded-full border-2 border-gray-300 bg-white px-3 py-1.5 text-sm font-bold text-vw"
              onClick={() => add(s)}
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
