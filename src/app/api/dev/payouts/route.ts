import { NextResponse } from "next/server";
import { isTestPayments } from "@/lib/payments";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";

// Только тестовая платёжка: «подключить выплаты» и «платёжка одобрила документы».
export async function POST(req: Request) {
  if (!isTestPayments()) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const { data: { user } } = await (await supabaseServer()).auth.getUser();
  if (!user) return NextResponse.json({ error: "not_signed_in" }, { status: 401 });
  const { approve } = (await req.json()) as { approve?: boolean };
  const { error } = await supabaseAdmin().from("people").update({
    payout_provider: "test", payout_account_id: "test_" + user.id, payout_status: approve ? "active" : "pending",
  }).eq("id", user.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
