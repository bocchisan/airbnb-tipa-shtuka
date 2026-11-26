import "server-only";
import { currentUserId } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/server";

/** id админа или null. Админ — отметка is_admin в базе, ставится вручную (см. README). */
export async function adminId(): Promise<string | null> {
  const me = await currentUserId();
  if (!me) return null;
  const { data } = await supabaseAdmin().from("people").select("is_admin,banned").eq("id", me).maybeSingle();
  return data?.is_admin && !data.banned ? me : null;
}
