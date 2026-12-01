"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/** Liest URL-Parameter (z. B. ?artikel=…) ohne Suspense-Probleme beim Bauen */
export function useQuery() {
  const pathname = usePathname();
  const [state, setState] = useState<{ params: URLSearchParams; ready: boolean }>({
    params: new URLSearchParams(),
    ready: false,
  });
  useEffect(() => {
    const update = () => setState({ params: new URLSearchParams(window.location.search), ready: true });
    update();
    window.addEventListener("popstate", update);
    return () => window.removeEventListener("popstate", update);
  }, [pathname]);
  return state;
}
