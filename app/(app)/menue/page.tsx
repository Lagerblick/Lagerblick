"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { ALL_PAGES } from "@/components/Nav";
import { PageTitle } from "@/components/ui";

export default function MenuePage() {
  const { isLeitung, profile, signOut } = useAuth();
  const pages = ALL_PAGES.filter((p) => !p.leitung);
  const leitung = ALL_PAGES.filter((p) => p.leitung);
  return (
    <div>
      <PageTitle title="Menü" sub={`Angemeldet als ${profile?.display_name ?? ""}`} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {pages.map((p) => (
          <Tile key={p.href} {...p} />
        ))}
      </div>
      {isLeitung && (
        <>
          <h2 className="mb-2 mt-6 text-lg font-extrabold text-vw">Nur Leitung</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {leitung.map((p) => (
              <Tile key={p.href} {...p} />
            ))}
          </div>
        </>
      )}
      <button className="btn btn-danger mt-8 w-full" onClick={signOut}>
        Abmelden
      </button>
    </div>
  );
}

function Tile({ href, label, icon, desc }: { href: string; label: string; icon: string; desc?: string }) {
  return (
    <Link href={href} className="card flex min-h-[96px] flex-col justify-center hover:border-blau">
      <span className="text-2xl">{icon}</span>
      <span className="mt-1 text-lg font-extrabold text-vw">{label}</span>
      {desc && <span className="hint">{desc}</span>}
    </Link>
  );
}
