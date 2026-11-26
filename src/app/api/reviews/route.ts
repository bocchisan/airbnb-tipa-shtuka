import { NextResponse } from "next/server";
import { currentUserId, dbError, fail } from "@/lib/api";
import { checkText, stored } from "@/lib/moderation";
import { supabaseAdmin } from "@/lib/supabase/server";

/** Отзыв после оплаты. Мат и угрозы не принимаем — человек переписывает. */
export async function POST(req: Request) {
  const me = await currentUserId();
  if (!me) return fail("not_signed_in", 401);
  const { invoiceId, rating, body } = (await req.json()) as { invoiceId: string; rating: number; body?: string };
  const verdict = await checkText(body);
  if (verdict === "rejected") return fail("violates_rules", 422);
  const { data, error } = await supabaseAdmin().rpc("submit_review_as", {
    p_author: me, p_invoice: invoiceId, p_rating: rating, p_body: body ?? "", p_moderation: stored(verdict),
  });
  if (error) return fail(dbError(error));
  return NextResponse.json({ result: data });
}
