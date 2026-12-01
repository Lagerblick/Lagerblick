import { supabase } from "./supabase";

export type ReqItem = {
  id: number;
  request_id: number;
  variant_id: string;
  quantity: number;
  status: "offen" | "ausgegeben" | "abgelehnt" | "storniert";
  issued_quantity: number | null;
  handled_at: string | null;
  handled_by_name: string | null;
  handled_note: string | null;
};
export type Req = {
  id: number;
  created_at: string;
  requested_by: string;
  requested_by_name: string;
  note: string | null;
  cancelled_at: string | null;
  request_items: ReqItem[];
};

/** Bestellungen laden (RLS: Abteilung sieht nur eigene, Lager sieht alle) */
export async function loadRequests(opts: { nurOffen?: boolean; seitTagen?: number; limit?: number } = {}) {
  let q = supabase.from("requests").select("*, request_items(*)").order("created_at", { ascending: false });
  if (opts.seitTagen) q = q.gte("created_at", new Date(Date.now() - opts.seitTagen * 86400000).toISOString());
  q = q.limit(opts.limit ?? 100);
  const { data, error } = await q;
  if (error) throw error;
  const list = ((data as any[]) || []).map((r) => ({
    ...r,
    request_items: ((r.request_items as any[]) || [])
      .map((i) => ({
        ...i,
        quantity: Number(i.quantity),
        issued_quantity: i.issued_quantity === null ? null : Number(i.issued_quantity),
      }))
      .sort((a: ReqItem, b: ReqItem) => a.id - b.id),
  })) as Req[];
  return opts.nurOffen ? list.filter((r) => r.request_items.some((i) => i.status === "offen")) : list;
}

export const STATUS_TEXT: Record<ReqItem["status"], string> = {
  offen: "wartet",
  ausgegeben: "ausgegeben",
  abgelehnt: "abgelehnt",
  storniert: "zurückgezogen",
};
export const STATUS_STYLE: Record<ReqItem["status"], string> = {
  offen: "bg-[#eef1f6] text-vw border-[#b8c3d6]",
  ausgegeben: "bg-[#eef8f1] text-[#14532d] border-[#9cc9aa]",
  abgelehnt: "bg-[#fdf1f1] text-[#7d1414] border-[#e7b4b4]",
  storniert: "bg-gray-100 text-gray-600 border-gray-300",
};
