"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { LogoFull } from "./Logo";

const ITEMS = [
  { href: "/bestellen", label: "Bestellen", icon: "🛒" },
  { href: "/meine-bestellungen", label: "Meine Bestellungen", icon: "📋" },
];

/** Kopf und Navigation für Lackebene / NEO (nur bestellen) */
export function AbteilungHeader() {
  const { profile, signOut } = useAuth();
  const pathname = usePathname();
  return (
    <header className="no-print sticky top-0 z-30 bg-vw text-white shadow" style={{ paddingTop: "env(safe-area-inset-top)" }}>
      <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-3 py-2 md:px-6">
        <Link href="/bestellen" aria-label="Bestellen">
          <LogoFull />
        </Link>
        <div className="text-right text-sm leading-tight">
          <div className="font-bold">{profile?.display_name}</div>
          <button className="text-white/80 underline" onClick={signOut}>
            Abmelden
          </button>
        </div>
      </div>
      <div className="stripes" />
      <nav className="hidden bg-white text-vw shadow-sm md:block">
        <div className="mx-auto flex max-w-4xl gap-1 px-4 py-1.5">
          {ITEMS.map((it) => (
            <Link
              key={it.href}
              href={it.href}
              className={`rounded-lg px-3 py-2 text-sm font-bold ${pathname === it.href ? "bg-vw text-white" : "hover:bg-vw-3"}`}
            >
              {it.label}
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
}

export function AbteilungBottomNav() {
  const pathname = usePathname();
  return (
    <nav
      className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-gray-300 bg-white md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="grid grid-cols-2">
        {ITEMS.map((it) => {
          const active = pathname === it.href;
          return (
            <Link
              key={it.href}
              href={it.href}
              className={`relative flex min-h-[64px] flex-col items-center justify-center text-xs font-bold ${
                active ? "bg-vw-3 text-vw" : "text-gray-600"
              }`}
            >
              <span className="text-2xl leading-none">{it.icon}</span>
              <span className="mt-1">{it.label}</span>
              {active && <span className="absolute inset-x-6 top-0 h-1 rounded-b bg-blau" />}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export const ABTEILUNG_PFADE = ITEMS.map((i) => i.href);
