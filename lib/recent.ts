import { supabase } from "./supabase";

/** Zuletzt und am häufigsten gebuchte Artikel des eingeloggten Benutzers */
export async function loadRecent(userId: string, kind?: "eingang" | "ausgabe") {
  let q = supabase
    .from("v_buchungen")
    .select("article_id, created_at, kind")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(400);
  if (kind) q = q.eq("kind", kind);
  else q = q.in("kind", ["eingang", "ausgabe"]);
  const { data, error } = await q;
  if (error || !data) return { zuletzt: [] as string[], haeufig: [] as string[] };
  const zuletzt: string[] = [];
  const count = new Map<string, number>();
  for (const r of data as any[]) {
    if (!zuletzt.includes(r.article_id) && zuletzt.length < 6) zuletzt.push(r.article_id);
    count.set(r.article_id, (count.get(r.article_id) || 0) + 1);
  }
  const haeufig = Array.from(count.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id)
    .filter((id) => !zuletzt.includes(id))
    .slice(0, 6);
  return { zuletzt, haeufig };
}
