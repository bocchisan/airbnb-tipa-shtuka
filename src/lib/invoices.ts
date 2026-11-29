"use client";
import { pageLocale } from "@/i18n/client";
import common from "@/i18n/dict/common";
import money from "@/i18n/dict/money";
import { supabaseBrowser } from "./supabase/client";

export type InvoiceRow = {
  id: string; title: string; amount: number; fee: number | null;
  status: "pending" | "paid" | "cancelled" | "expired" | "refunded";
  created_at: string; paid_at: string | null; expires_at: string; client_id: string | null; helper_id: string;
};

export const INVOICE_COLS = "id,title,amount,fee,status,created_at,paid_at,expires_at,client_id,helper_id";

/** Просроченный счёт в базе остаётся pending: срок проверяем здесь. */
export function effectiveStatus(i: InvoiceRow): InvoiceRow["status"] {
  return i.status === "pending" && new Date(i.expires_at) < new Date() ? "expired" : i.status;
}

/** Имена людей по id (только публичные поля). */
export async function namesFor(ids: (string | null)[]): Promise<Record<string, string>> {
  const uniq = [...new Set(ids.filter(Boolean))] as string[];
  if (!uniq.length) return {};
  const { data } = await supabaseBrowser().from("public_people").select("id,name,deleted").in("id", uniq);
  const l = pageLocale();
  return Object.fromEntries((data ?? []).map((p) => [p.id, p.deleted ? common[l].deletedUser : p.name ?? money[l].noName]));
}

/** Номер оплаты от этого клиента: «11-я оплата от Нины». */
export function nthByClient(list: InvoiceRow[]): Record<string, number> {
  const paid = list.filter((i) => i.status === "paid" && i.client_id).sort((a, b) => a.paid_at!.localeCompare(b.paid_at!));
  const seen: Record<string, number> = {};
  const out: Record<string, number> = {};
  for (const i of paid) {
    seen[i.client_id!] = (seen[i.client_id!] ?? 0) + 1;
    out[i.id] = seen[i.client_id!];
  }
  return out;
}

const REVIEW_DAYS = 14;

/** Мои оценки по счетам: { invoiceId: rating }. */
export async function myRatings(me: string): Promise<Record<string, number>> {
  const { data } = await supabaseBrowser().from("reviews").select("invoice_id,rating").eq("author_id", me);
  return Object.fromEntries((data ?? []).map((r) => [r.invoice_id, r.rating]));
}

/** Можно ли ещё оставить отзыв по оплаченному счёту. */
export function reviewOpen(i: InvoiceRow): boolean {
  return i.status === "paid" && !!i.paid_at && Date.now() < new Date(i.paid_at).getTime() + REVIEW_DAYS * 864e5;
}
