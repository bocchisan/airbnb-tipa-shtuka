import { NextResponse } from "next/server";
import { getProvider, platformFee } from "@/lib/payments";
import { PaymentsNotConfigured } from "@/lib/payments/types";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Клиент нажал «Оплатить»: проверяем всё и отправляем на форму карты платёжки. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return fail("not_signed_in", 401);

  const db = supabaseAdmin();
  const { data: me } = await db.from("people").select("id,name,city_id,is_adult,accepted_rules_at,banned,deleted_at").eq("id", user.id).maybeSingle();
  if (!me || me.banned || me.deleted_at) return fail("banned", 403);
  if (!me.name || !me.city_id || !me.is_adult || !me.accepted_rules_at) return fail("profile_incomplete");

  const { data: inv } = await db.from("invoices").select("id,helper_id,title,amount,status,expires_at").eq("id", id).maybeSingle();
  if (!inv) return fail("not_found", 404);
  if (inv.helper_id === user.id) return fail("own_invoice");
  if (inv.status === "paid") return fail("already_paid");
  if (inv.status === "cancelled") return fail("cancelled");
  if (inv.status !== "pending" || new Date(inv.expires_at) < new Date()) return fail("expired");

  const { data: helper } = await db.from("people").select("payout_account_id,banned,deleted_at").eq("id", inv.helper_id).single();
  if (!helper || helper.banned || helper.deleted_at) return fail("not_found", 404);

  try {
    const origin = new URL(req.url).origin;
    const { url } = await getProvider().createCheckout({
      invoiceId: inv.id, helperAccountId: helper.payout_account_id, clientId: user.id,
      amount: inv.amount, fee: platformFee(inv.amount), title: inv.title,
      returnUrl: `${origin}/i/${inv.id}?paid=1`, callbackUrl: `${origin}/api/payments/webhook`,
    });
    return NextResponse.json({ url });
  } catch (e) {
    if (e instanceof PaymentsNotConfigured) return fail("payments_not_configured", 503);
    console.error("checkout", e);
    return fail("provider_error", 502);
  }
}
