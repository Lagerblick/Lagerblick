import { supabase, errText } from "./supabase";

export async function markBestellt(variantId: string) {
  const { error } = await supabase.rpc("bestellt_markieren", { p_variant_id: variantId });
  return error ? errText(error) : null;
}
export async function unmarkBestellt(variantId: string) {
  const { error } = await supabase.rpc("bestellt_zuruecknehmen", { p_variant_id: variantId });
  return error ? errText(error) : null;
}
