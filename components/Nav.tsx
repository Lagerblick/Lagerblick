"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { useLager } from "@/lib/lager-context";
import { getWarnungen, getAblaufWarnungen } from "@/lib/data";
import { LogoFull } from "./Logo";

export type NavItem = { href: string; label: string; icon: string; leitung?: boolean; desc?: string };

export const ALL_PAGES: NavItem[] = [
  { href: "/", label: "Start", icon: "🏠", desc: "Warnungen, Eingang, Ausgabe" },
  { href: "/lager", label: "Lager", icon: "📦", desc: "Alle Artikel mit Bestand" },
  { href: "/eingang", label: "Eingang", icon: "⬇️", desc: "Ware kommt ins Lager" },
  { href: "/ausgabe", label: "Ausgabe", icon: "⬆️", desc: "Ware wird ausgegeben" },
  { href: "/scannen", label: "Scannen", icon: "📷", desc: "QR-Code am Regal scannen" },
  { href: "/bestellliste", label: "Bestellliste", icon: "🛒", desc: "Was muss bestellt werden?" },
  { href: "/anfragen", label: "Anfragen", icon: "📥", desc: "Bestellungen von Lackebene und NEO" },
  { href: "/artikel/neu", label: "Neuer Artikel", icon: "➕", desc: "Artikel anlegen" },
  { href: "/verlauf", label: "Verlauf", icon: "🕘", desc: "Alle Buchungen" },
  { href: "/inventur", label: "Inventur", icon: "📋", desc: "Bestand zählen" },
  { href: "/statistik", label: "Statistik", icon: "📊", desc: "Verbrauch auswerten" },
  { href: "/etiketten", label: "Etiketten", icon: "🏷️", desc: "QR-Etiketten drucken" },
  { href: "/verwaltung", label: "Verwaltung", icon: "⚙️", desc: "Kategorien, Einheiten, Passwort" },
  { href: "/leitung/kosten", label: "Kosten", icon: "💶", leitung: true, desc: "Kostenübersicht" },
  { href: "/leitung/export", label: "Export", icon: "📤", leitung: true, desc: "Excel & PDF" },
  { href: "/leitung/benutzer", label: "Benutzer", icon: "👥", leitung: true, desc: "Passwörter verwalten" },
];

function useWarnCount() {
  const { lager } = useLager();
  return getWarnungen(lager).filter((w) => !w.variant.mark).length + getAblaufWarnungen(lager).length;
}

function useAnfragenCount() {
  const { lager } = useLager();
  return lager?.offeneAnfragen || 0;
}

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

function Badge({ n }: { n: number }) {
  if (!n) return null;
  return (
    <span className="ml-1 inline-flex min-w-[22px] items-center justify-center rounded-full bg-rot px-1.5 text-xs font-extrabold text-white">
      {n > 99 ? "99+" : n}
    </span>
  );
}

export function Header() {
  const { profile, isLeitung, signOut } = useAuth();
  const pathname = usePathname();
  const warn = useWarnCount();
  const anfragen = useAnfragenCount();
  const items = ALL_PAGES.filter((p) => !p.leitung || isLeitung).filter((p) => p.href !== "/artikel/neu");

  return (
    <header className="no-print sticky top-0 z-30 bg-vw text-white shadow" style={{ paddingTop: "env(safe-area-inset-top)" }}>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-3 py-2 md:px-6">
        <Link href="/" aria-label="Startseite">
          <LogoFull />
        </Link>
        <div className="text-right text-sm leading-tight">
          <div className="text-white/70">Angemeldet:</div>
          <div className="font-bold">{profile?.display_name || "…"}</div>
          <button className="mt-0.5 text-white/80 underline hover:text-white" onClick={signOut}>
            Abmelden
          </button>
        </div>
      </div>
      <div className="stripes" />
      <nav className="hidden bg-white text-vw shadow-sm md:block">
        <div className="mx-auto flex max-w-6xl flex-wrap gap-1 px-4 py-1.5">
          {items.map((p) => (
            <Link
              key={p.href}
              href={p.href}
              className={`rounded-lg px-3 py-2 text-sm font-bold ${
                isActive(pathname, p.href) ? "bg-vw text-white" : "hover:bg-vw-3"
              }`}
            >
              {p.label}
              {p.href === "/bestellliste" && <Badge n={warn} />}
              {p.href === "/anfragen" && <Badge n={anfragen} />}
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
}

export function BottomNav() {
  const pathname = usePathname();
  const warn = useWarnCount();
  const anfragen = useAnfragenCount();
  const items = [
    { href: "/", label: "Start", icon: "🏠" },
    { href: "/lager", label: "Lager", icon: "📦" },
    { href: "/scannen", label: "Scannen", icon: "📷" },
    { href: "/bestellliste", label: "Bestellen", icon: "🛒" },
    { href: "/menue", label: "Menü", icon: "☰" },
  ];
  return (
    <nav
      className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-gray-300 bg-white md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="grid grid-cols-5">
        {items.map((it) => {
          const active = isActive(pathname, it.href);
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
              {it.href === "/menue" && anfragen > 0 && (
                <span className="absolute right-3 top-1.5 inline-flex min-w-[22px] items-center justify-center rounded-full bg-blau px-1.5 text-xs font-extrabold text-white">
                  {anfragen}
                </span>
              )}
              {it.href === "/bestellliste" && warn > 0 && (
                <span className="absolute right-3 top-1.5 inline-flex min-w-[22px] items-center justify-center rounded-full bg-rot px-1.5 text-xs font-extrabold text-white">
                  {warn > 99 ? "99+" : warn}
                </span>
              )}
              {active && <span className="absolute inset-x-3 top-0 h-1 rounded-b bg-blau" />}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
