import { NextResponse } from "next/server";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";

/**
 * Удаление аккаунта. Сначала база стирает имя, фото, телефон, работы, услуги и отзывы о человеке
 * (anonymize_my_account), потом удаляем файлы и сам вход. Запись в people остаётся без данных:
 * на неё ссылаются счета и отзывы о других.
 */
export async function POST() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "not_signed_in" }, { status: 401 });

  const { error } = await sb.rpc("anonymize_my_account");
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const admin = supabaseAdmin();
  for (const bucket of ["avatars", "works"]) {
    const { data: files } = await admin.storage.from(bucket).list(user.id, { limit: 1000 });
    if (files?.length) await admin.storage.from(bucket).remove(files.map((f) => `${user.id}/${f.name}`));
  }
  const del = await admin.auth.admin.deleteUser(user.id);
  if (del.error) return NextResponse.json({ error: "auth_delete_failed" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
