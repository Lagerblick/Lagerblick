"use client";

import { useAuth } from "@/lib/auth";

export function LeitungOnly({ children }: { children: React.ReactNode }) {
  const { isLeitung } = useAuth();
  if (!isLeitung)
    return (
      <div className="card text-center">
        <div className="text-4xl">🔒</div>
        <p className="mt-2 text-lg font-bold text-vw">Dieser Bereich ist nur für die Leitung.</p>
      </div>
    );
  return <>{children}</>;
}
