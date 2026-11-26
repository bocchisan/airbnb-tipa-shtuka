import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

/** Куда попадает человек после входа. */
export default async function MePage() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const { data: me } = await sb.from("people").select("is_helper,onboarded_at,onboarding_step").eq("id", user.id).maybeSingle();
  if (me?.onboarded_at) redirect("/me/profile");
  if (me?.is_helper || (me?.onboarding_step ?? 0) > 0) redirect("/join");
  redirect("/payments");
}
