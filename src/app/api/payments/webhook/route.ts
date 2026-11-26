import { NextResponse } from "next/server";
import { getProvider } from "@/lib/payments";
import { handleProviderEvent } from "@/lib/payments/handle";

// Сюда платёжка присылает сигналы. Отвечаем быстро; при ошибке 500 — платёжка повторит.
export async function POST(req: Request) {
  const provider = getProvider();
  const event = await provider.parseWebhook(req);
  if (!event) return NextResponse.json({ error: "bad_signature" }, { status: 401 });
  try {
    const result = await handleProviderEvent(provider, event);
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    console.error("webhook", e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
