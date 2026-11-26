import { NextResponse } from "next/server";
import { currentUserId, fail } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/server";
import { videoProvider } from "@/lib/video";
import { MAX_VIDEO_SECONDS } from "@/lib/video/types";

/** Новое видео работы: запись в базе и адрес, куда телефону загрузить файл. */
export async function POST(req: Request) {
  const me = await currentUserId();
  if (!me) return fail("not_signed_in", 401);
  const { duration } = (await req.json()) as { duration: number };
  // Длину проверяет и телефон до загрузки, и сервис видео при обработке, и публикация.
  if (!(duration > 0) || duration > MAX_VIDEO_SECONDS + 0.5) return fail("too_long", 422);

  const db = supabaseAdmin();
  const { data: person } = await db.from("people").select("onboarded_at,banned").eq("id", me).maybeSingle();
  if (!person?.onboarded_at || person.banned) return fail("not_helper", 403);
  const { data: last } = await db.from("works").select("position").eq("helper_id", me).order("position", { ascending: false }).limit(1);
  const { data: work, error } = await db.from("works")
    .insert({ helper_id: me, kind: "video", position: (last?.[0]?.position ?? -1) + 1, duration_sec: Math.round(duration) })
    .select("id").single();
  if (error) return fail(/works_limit/.test(error.message) ? "works_limit" : "failed", /works_limit/.test(error.message) ? 422 : 500);

  try {
    const { uid, upload } = await videoProvider().createUpload({ workId: work.id, helperId: me, maxSeconds: MAX_VIDEO_SECONDS });
    await db.from("works").update({ video_uid: uid }).eq("id", work.id);
    return NextResponse.json({ workId: work.id, upload });
  } catch (e) {
    console.error("video upload", e);
    await db.from("works").delete().eq("id", work.id);
    return fail("video_service", 502);
  }
}
