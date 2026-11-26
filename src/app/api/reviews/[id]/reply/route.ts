import { NextResponse } from "next/server";
import { currentUserId, dbError, fail } from "@/lib/api";
import { checkText, stored } from "@/lib/moderation";
import { supabaseAdmin } from "@/lib/supabase/server";

/** Ответ на отзыв о себе: один раз, после модерации. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await currentUserId();
  if (!me) return fail("not_signed_in", 401);
  const { id } = await params;
  const { text } = (await req.json()) as { text: string };
  const verdict = await checkText(text);
  if (verdict === "rejected") return fail("violates_rules", 422);
  const { error } = await supabaseAdmin().rpc("reply_review_as", { p_author: me, p_review: id, p_text: text, p_moderation: stored(verdict) });
  if (error) return fail(dbError(error));
  return NextResponse.json({ ok: true });
}
