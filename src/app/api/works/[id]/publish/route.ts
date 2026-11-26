import { NextResponse } from "next/server";
import { currentUserId, fail } from "@/lib/api";
import { publicUrl } from "@/lib/format";
import { checkImage } from "@/lib/moderation";
import { supabaseAdmin } from "@/lib/supabase/server";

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
  const { data: work } = await db.from("works").select("id,helper_id,status,kind").eq("id", id).maybeSingle();
  if (!work || work.helper_id !== me) return fail("not_found", 404);
  if (work.kind !== "photo") return fail("bad_kind");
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
