import { NextResponse } from "next/server";
import { currentUserId, fail } from "@/lib/api";
import { checkText, stored } from "@/lib/moderation";
import { supabaseAdmin } from "@/lib/supabase/server";

/** «О себе» — после модерации. */
export async function POST(req: Request) {
  const me = await currentUserId();
  if (!me) return fail("not_signed_in", 401);
  const { about } = (await req.json()) as { about: string | null };
  const text = about?.trim().slice(0, 600) || null;
  const verdict = await checkText(text);
  if (verdict === "rejected") return fail("violates_rules", 422);
  const { error } = await supabaseAdmin().from("people").update({ about: text, about_moderation: stored(verdict) }).eq("id", me);
  if (error) return fail("failed", 500);
  return NextResponse.json({ ok: true });
}
