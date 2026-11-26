import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { PaymentProvider, ProviderEvent } from "./types";

/**
 * Обработка сигнала от платёжки. Правила из документа:
 * - оплате верим только после перепроверки у платёжки (getSale), не по тексту сигнала;
 * - один и тот же сигнал учитывается один раз (payment_events + идемпотентные функции в базе);
 * - сумма должна совпасть с суммой счёта.
 */
export async function handleProviderEvent(provider: PaymentProvider, event: ProviderEvent): Promise<string> {
  const db = supabaseAdmin();
  const sale = await provider.getSale(event.ref);
  if (!sale) return "unknown_sale";

  const { error: dup } = await db.from("payment_events").insert({
    provider: provider.name, event_id: event.eventId, type: event.type, invoice_id: sale.invoiceId, payload: event.raw,
  });
  if (dup) return dup.code === "23505" ? "duplicate" : Promise.reject(dup);

  const { data: invoice } = await db.from("invoices").select("id,amount,status").eq("id", sale.invoiceId).maybeSingle();
  if (!invoice) return "unknown_invoice";

  if (sale.status === "completed") {
    if (sale.amount !== invoice.amount) return "amount_mismatch";
    const { data, error } = await db.rpc("apply_payment", {
      p_invoice: invoice.id, p_client: sale.clientId, p_provider: provider.name, p_ref: sale.ref, p_fee: sale.fee,
    });
    if (error) throw error;
    return data ? "paid" : "already_paid";
  }
  if (sale.status === "refunded" || sale.status === "chargeback") {
    const { data, error } = await db.rpc("apply_refund", { p_invoice: invoice.id, p_kind: sale.status });
    if (error) throw error;
    return data ? "refunded" : "already_refunded";
  }
  return "ignored";
}
