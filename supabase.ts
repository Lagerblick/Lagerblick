import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

/** true, wenn die Supabase-Schlüssel in Vercel eingetragen sind */
export const configOk = Boolean(url && key);

export const supabase = createClient(url || "https://fehlt.supabase.co", key || "fehlt", {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storageKey: "lagerblick-auth",
  },
});

/** Benutzername → interne Login-E-Mail (peter → peter@lagerblick.app) */
export const LOGIN_DOMAIN = "lagerblick.app";
export function usernameToEmail(username: string) {
  return `${username.trim().toLowerCase()}@${LOGIN_DOMAIN}`;
}

/** Fehlermeldungen verständlich auf Deutsch */
export function errText(e: any): string {
  const m: string = e?.message || e?.error_description || String(e ?? "Unbekannter Fehler");
  if (/Invalid login credentials/i.test(m)) return "Benutzername oder Passwort ist falsch.";
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return "Keine Verbindung. Bitte Internet prüfen und nochmal versuchen.";
  if (/duplicate key|unique/i.test(m)) return "Das gibt es schon – bitte einen anderen Namen/eine andere Nummer wählen.";
  if (/JWT expired|invalid JWT/i.test(m)) return "Anmeldung abgelaufen. Bitte neu einloggen.";
  if (/Password should be at least/i.test(m)) return "Das Passwort ist zu kurz (mindestens 8 Zeichen).";
  if (/permission denied|row-level security/i.test(m)) return "Dafür fehlt die Berechtigung.";
  return m;
}

/** Lädt alle Zeilen einer Abfrage in 1000er-Blöcken */
export async function fetchAll<T = any>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>
): Promise<T[]> {
  const size = 1000;
  let from = 0;
  const out: T[] = [];
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const { data, error } = await build(from, from + size - 1);
    if (error) throw error;
    const rows = data || [];
    out.push(...rows);
    if (rows.length < size) break;
    from += size;
  }
  return out;
}
