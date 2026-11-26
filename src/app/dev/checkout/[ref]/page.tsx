import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/server";
import { CheckoutForm } from "./CheckoutForm";

/** Вместо формы карты настоящей платёжки. */
export default async function TestCheckout({ params, searchParams }: {
  params: Promise<{ ref: string }>; searchParams: Promise<{ return?: string }>;
}) {
  const { ref } = await params;
  const db = supabaseAdmin();
  const { data: sale } = await db.from("test_provider_sales").select("ref,invoice_id,amount,status").eq("ref", ref).maybeSingle();
  if (!sale) notFound();
  const { data: inv } = await db.from("invoices").select("title,helper_id").eq("id", sale.invoice_id).maybeSingle();
  if (!inv) notFound();
  const { data: helper } = await db.from("people").select("name").eq("id", inv.helper_id).maybeSingle();
  return (
    <CheckoutForm refId={ref} amount={sale.amount} title={inv.title} helper={helper?.name ?? ""}
      paid={sale.status === "completed"} back={(await searchParams).return ?? `/i/${sale.invoice_id}`} />
  );
}
