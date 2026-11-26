import { NextResponse } from "next/server";
import { currentUserId, fail } from "@/lib/api";
import { publicUrl } from "@/lib/format";
import { checkImage, type Verdict } from "@/lib/moderation";
import { supabaseAdmin } from "@/lib/supabase/server";
import { videoProvider } from "@/lib/video";
import { MAX_VIDEO_SECONDS } from "@/lib/video/types";

const RANK: Record<Verdict, number> = { ok: 0, unchecked: 1, flagged: 2, rejected: 3 };

/**
 * Фото работы загружено в хранилище — проверяем и публикуем.
 * Явное нарушение: удаляем фото и запись, человек видит «Это нарушает правила».
 * Сомнительное: публикуем и кладём пометку в админку.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await currentUserId();
  if (!me) return fail("not_signed_in", 401);
  const { id } = await params;
  const db = supabaseAdmin();
  const { data: work } = await db.from("works").select("id,helper_id,status,kind,video_uid,duration_sec").eq("id", id).maybeSingle();
  if (!work || work.helper_id !== me) return fail("not_found", 404);
  if (work.kind === "video") return publishVideo(work, me);
  // Путь задаёт сервер: файл должен лежать в папке этого человека.
  const path = `${me}/${id}.jpg`;
  const { data: files } = await db.storage.from("works").list(me, { search: `${id}.jpg` });
  if (!files?.some((f) => f.name === `${id}.jpg`)) return fail("file_missing");

  const verdict = await checkImage(publicUrl("works", path)!);
  if (verdict === "rejected") {
    await db.storage.from("works").remove([path]);
    await db.from("works").delete().eq("id", id);
    await db.from("audit_log").insert({ actor_id: me, action: "work_rejected", details: { work: id } });
    return fail("violates_rules", 422);
  }
  const { error } = await db.from("works").update({
    storage_path: path, status: "ready", moderation: verdict === "unchecked" ? "unchecked" : verdict,
  }).eq("id", id);
  if (error) return fail("failed", 500);
  return NextResponse.json({ ok: true, path });
}

/**
 * Видео: ждём, пока сервис его обработает (телефон повторяет запрос), проверяем длину,
 * отправляем кадры в модерацию (она не умеет смотреть видео целиком) и публикуем.
 */
async function publishVideo(work: { id: string; video_uid: string | null; duration_sec: number | null }, me: string) {
  const db = supabaseAdmin();
  const provider = videoProvider();
  const ref = { uid: work.video_uid ?? work.id, helperId: me, workId: work.id };
  const drop = async (reason: string) => {
    await provider.deleteVideo(ref).catch(() => {});
    await db.from("works").delete().eq("id", work.id);
    await db.from("audit_log").insert({ actor_id: me, action: "video_rejected", details: { work: work.id, reason } });
  };

  const info = await provider.getVideo(ref);
  if (info.state === "processing") return NextResponse.json({ pending: true });
  if (info.state === "error" || !info.playUrl) {
    await drop("processing_error");
    return fail("video_failed", 422);
  }
  const duration = info.duration ?? work.duration_sec ?? 0;
  if (duration > MAX_VIDEO_SECONDS + 0.5) {
    await drop("too_long");
    return fail("too_long", 422);
  }
  let verdict: Verdict = info.frameUrls.length ? "ok" : "unchecked";
  for (const url of info.frameUrls) {
    const v = await checkImage(url);
    if (RANK[v] > RANK[verdict]) verdict = v;
    if (v === "rejected") break;
  }
  if (verdict === "rejected") {
    await drop("moderation");
    return fail("violates_rules", 422);
  }
  const { error } = await db.from("works").update({
    status: "ready", play_url: info.playUrl, play_kind: info.playKind, poster_url: info.posterUrl,
    duration_sec: Math.round(duration), moderation: verdict,
  }).eq("id", work.id);
  if (error) return fail("failed", 500);
  return NextResponse.json({ ok: true });
}
