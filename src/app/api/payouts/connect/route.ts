import { NextResponse } from "next/server";
import { getProvider } from "@/lib/payments";
import { PaymentsNotConfigured } from "@/lib/payments/types";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { safeNext } from "@/lib/format";

/** Помощник подключает выплаты: отправляем его на страницу платёжки. */
export async function POST(req: Request) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "not_signed_in" }, { status: 401 });
  const { data: me } = await supabaseAdmin().from("people").select("id,phone,name,onboarded_at,banned").eq("id", user.id).maybeSingle();
  if (!me || !me.onboarded_at || me.banned) return NextResponse.json({ error: "not_helper" }, { status: 403 });
  const { next } = (await req.json().catch(() => ({}))) as { next?: string };
  try {
    const origin = new URL(req.url).origin;
    const { url } = await getProvider().connectPayouts({ personId: me.id, phone: me.phone, name: me.name, returnUrl: origin + safeNext(next, "/me/invoices") });
    return NextResponse.json({ url });
  } catch (e) {
    if (e instanceof PaymentsNotConfigured) return NextResponse.json({ error: "payments_not_configured" }, { status: 503 });
    throw e;
  }
}
