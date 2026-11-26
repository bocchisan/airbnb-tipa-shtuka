import { NextResponse } from "next/server";
import { currentUserId, fail } from "@/lib/api";
import { checkText, stored } from "@/lib/moderation";
import { supabaseAdmin } from "@/lib/supabase/server";

/** Подпись к работе — после модерации. Отмеченная подпись ставит пометку на всю работу. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await currentUserId();
  if (!me) return fail("not_signed_in", 401);
  const { id } = await params;
  const { caption } = (await req.json()) as { caption: string | null };
  const text = caption?.trim().slice(0, 120) || null;
  const verdict = await checkText(text);
  if (verdict === "rejected") return fail("violates_rules", 422);
  const db = supabaseAdmin();
  const update: Record<string, unknown> = { caption: text };
  if (stored(verdict) === "flagged") update.moderation = "flagged";
  const { data, error } = await db.from("works").update(update).eq("id", id).eq("helper_id", me).select("id");
  if (error) return fail("failed", 500);
  if (!data?.length) return fail("not_found", 404);
  return NextResponse.json({ ok: true });
}
