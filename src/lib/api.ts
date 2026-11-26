import "server-only";
import { NextResponse } from "next/server";
import { supabaseServer } from "./supabase/server";

export const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Текущий вошедший человек (по куке сессии) или null. */
export async function currentUserId(): Promise<string | null> {
  const { data: { user } } = await (await supabaseServer()).auth.getUser();
  return user?.id ?? null;
}

/** Ошибка из функции базы (raise exception 'код') → код. */
export function dbError(e: { message?: string } | null): string {
  return e?.message && /^[a-z_]+$/.test(e.message) ? e.message : "failed";
}
