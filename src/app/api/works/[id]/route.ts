import { NextResponse } from "next/server";
import { currentUserId, fail } from "@/lib/api";
import { checkText, stored } from "@/lib/moderation";
import { supabaseAdmin } from "@/lib/supabase/server";
import { videoProvider } from "@/lib/video";

/** Подпись к работе — после модерации. Отмеченная подпись ставит пометку на всю работу. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await currentUserId();
  if (!me) return fail("not_signed_in", 401);
  const { id } = await params;
  const { caption } = (await req.json()) as { caption: string | null };
  const text = caption?.trim().slice(0, 120) || null;
  const verdict = await checkText(text);
  if (verdict === "rejected") return fail("violates_rules", 422);
  const db = supabaseAdmin();
  const update: Record<string, unknown> = { caption: text };
  if (stored(verdict) === "flagged") update.moderation = "flagged";
  const { data, error } = await db.from("works").update(update).eq("id", id).eq("helper_id", me).select("id");
  if (error) return fail("failed", 500);
  if (!data?.length) return fail("not_found", 404);
  return NextResponse.json({ ok: true });
}

/** Удалить работу вместе с файлами (фото в хранилище или видео в сервисе видео). */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await currentUserId();
  if (!me) return fail("not_signed_in", 401);
  const { id } = await params;
  const db = supabaseAdmin();
  const { data: work } = await db.from("works").select("id,helper_id,kind,storage_path,video_uid").eq("id", id).maybeSingle();
  if (!work || work.helper_id !== me) return fail("not_found", 404);
  if (work.kind === "video") await videoProvider().deleteVideo({ uid: work.video_uid ?? id, helperId: me, workId: id }).catch(() => {});
  else if (work.storage_path) await db.storage.from("works").remove([work.storage_path]);
  await db.from("works").delete().eq("id", id);
  return NextResponse.json({ ok: true });
}
