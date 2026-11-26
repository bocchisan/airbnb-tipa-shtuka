import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { PaymentProvider, ProviderEvent, ProviderSale } from "./types";

/**
 * Тестовая платёжка. Ведёт себя как настоящая:
 * своя страница с формой карты, подписанный сигнал на /api/payments/webhook, перепроверка платежа.
 * Платежи хранит в таблице test_provider_sales. Деньги не списываются.
 */
const SECRET = () => process.env.PAYMENTS_TEST_SECRET || "dev-only-test-secret";

export function signTestPayload(body: string): string {
  return createHmac("sha256", SECRET()).update(body).digest("hex");
}

export const testProvider: PaymentProvider = {
  name: "test",

  async connectPayouts({ returnUrl }) {
    return { url: `/dev/payouts?return=${encodeURIComponent(returnUrl)}` };
  },

  async createCheckout({ invoiceId, clientId, amount, fee, returnUrl }) {
    const ref = "test_" + randomUUID();
    const { error } = await supabaseAdmin().from("test_provider_sales")
      .insert({ ref, invoice_id: invoiceId, client_id: clientId, amount, fee });
    if (error) throw error;
    return { ref, url: `/dev/checkout/${ref}?return=${encodeURIComponent(returnUrl)}` };
  },

  async parseWebhook(req) {
    const body = await req.text();
    const sig = req.headers.get("x-test-signature") ?? "";
    const want = signTestPayload(body);
    if (sig.length !== want.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
    const data = JSON.parse(body) as { event_id: string; type: ProviderEvent["type"]; ref: string };
    return { eventId: data.event_id, type: data.type, ref: data.ref, raw: data };
  },

  async getSale(ref) {
    const { data } = await supabaseAdmin().from("test_provider_sales")
      .select("ref,invoice_id,client_id,amount,fee,status").eq("ref", ref).maybeSingle();
    if (!data) return null;
    return {
      ref: data.ref, invoiceId: data.invoice_id, clientId: data.client_id,
      amount: data.amount, fee: data.fee, status: data.status,
    } satisfies ProviderSale;
  },
};
