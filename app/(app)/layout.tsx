"use client";

import { Suspense, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { configOk } from "@/lib/supabase";
import { LagerProvider } from "@/lib/lager-context";
import { Header, BottomNav } from "@/components/Nav";
import { AbteilungHeader, AbteilungBottomNav, ABTEILUNG_PFADE } from "@/components/AbteilungNav";
import { Loading } from "@/components/ui";
import { LogoFull } from "@/components/Logo";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { session, profile, loading, profileError, signOut, isAbteilung } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const abteilungErlaubt = ABTEILUNG_PFADE.includes(pathname);

  // Lackebene / NEO dürfen nur bestellen → alles andere umleiten
  useEffect(() => {
    if (!isAbteilung || abteilungErlaubt) return;
    const m = pathname.match(/^\/artikel\/([0-9a-f-]{36})/i);
    router.replace(m ? `/bestellen?artikel=${m[1]}` : "/bestellen");
  }, [isAbteilung, abteilungErlaubt, pathname, router]);

  useEffect(() => {
    if (!loading && !session && configOk) {
      const ziel = window.location.pathname + window.location.search;
      router.replace(ziel && ziel !== "/" ? `/login?weiter=${encodeURIComponent(ziel)}` : "/login");
    }
  }, [loading, session, router]);

  if (!configOk) {
    return (
      <Shell>
        <h1 className="text-2xl font-extrabold text-vw">Einrichtung nicht fertig</h1>
        <p className="mt-2">
          Die Supabase-Schlüssel fehlen. Bitte in Vercel unter „Environment Variables“ eintragen und danach neu
          veröffentlichen.
        </p>
      </Shell>
    );
  }
  if (loading || !session) {
    return (
      <Shell>
        <Loading />
      </Shell>
    );
  }
  if (!profile) {
    return (
      <Shell>
        <h1 className="text-2xl font-extrabold text-vw">Zugang unvollständig</h1>
        <p className="mt-2">{profileError || "Für diesen Zugang gibt es kein Profil."}</p>
        <button className="btn btn-secondary mt-4" onClick={signOut}>
          Abmelden
        </button>
      </Shell>
    );
  }

  if (isAbteilung) {
    if (!abteilungErlaubt)
      return (
        <Shell>
          <Loading />
        </Shell>
      );
    return (
      <LagerProvider>
        <div className="min-h-dvh pb-28 md:pb-10">
          <AbteilungHeader />
          <main className="mx-auto max-w-4xl px-3 py-4 md:px-6 md:py-6">
            <Suspense fallback={<Loading />}>{children}</Suspense>
          </main>
          <AbteilungBottomNav />
        </div>
      </LagerProvider>
    );
  }

  return (
    <LagerProvider>
      <div className="min-h-dvh pb-28 md:pb-10">
        <Header />
        <main className="mx-auto max-w-6xl px-3 py-4 md:px-6 md:py-6">
          <Suspense fallback={<Loading />}>{children}</Suspense>
        </main>
        <BottomNav />
      </div>
    </LagerProvider>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <div className="bg-vw px-4 py-3">
        <LogoFull />
      </div>
      <div className="stripes" />
      <div className="mx-auto max-w-lg p-5">{children}</div>
    </div>
  );
}
