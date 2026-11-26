import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { isTestPayments } from "@/lib/payments";
import { TEST_CARD_DECLINE, TEST_CARD_OK } from "@/lib/payments/test-cards";
import { signTestPayload } from "@/lib/payments/test-provider";
import { supabaseAdmin } from "@/lib/supabase/server";


/**
 * Тестовая платёжка «списывает» деньги или отклоняет карту, затем, как настоящая,
 * присылает подписанный сигнал на /api/payments/webhook. Сайт отмечает счёт только по этому сигналу.
 * action=refund|chargeback — имитация возврата и отзыва платежа банком.
 */
export async function POST(req: Request, { params }: { params: Promise<{ ref: string }> }) {
  if (!isTestPayments()) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const { ref } = await params;
  const { card, action } = (await req.json()) as { card?: string; action?: "pay" | "refund" | "chargeback" };
  const db = supabaseAdmin();
  const { data: sale } = await db.from("test_provider_sales").select("ref,status").eq("ref", ref).maybeSingle();
  if (!sale) return NextResponse.json({ error: "not_found" }, { status: 404 });

  let status: string;
  let type: string;
  if (action === "refund" || action === "chargeback") {
    if (sale.status !== "completed") return NextResponse.json({ error: "not_paid" }, { status: 400 });
    status = action === "refund" ? "refunded" : "chargeback";
    type = action;
  } else {
    if (sale.status === "completed") return NextResponse.json({ error: "already_paid" }, { status: 400 });
    const digits = (card ?? "").replace(/\D/g, "");
    if (digits !== TEST_CARD_OK && digits !== TEST_CARD_DECLINE) {
      return NextResponse.json({ error: "unknown_test_card" }, { status: 400 });
    }
    status = digits === TEST_CARD_OK ? "completed" : "failed";
    type = status === "completed" ? "sale-complete" : "sale-failure";
  }
  await db.from("test_provider_sales").update({ status }).eq("ref", ref);

  const body = JSON.stringify({ event_id: randomUUID(), type, ref });
  const hook = await fetch(new URL("/api/payments/webhook", req.url), {
    method: "POST", headers: { "content-type": "application/json", "x-test-signature": signTestPayload(body) }, body,
  });
  return NextResponse.json({ ok: status !== "failed", status, webhook: hook.status });
}
