"use client";
import { supabaseBrowser } from "./supabase/client";

/** Уменьшает фото до max по длинной стороне и пережимает в JPEG. Учитывает поворот из EXIF. */
export async function resizeImage(file: Blob, max = 1600, quality = 0.85): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("encode"))), "image/jpeg", quality));
}

/** Загрузка в хранилище с прогрессом (supabase-js прогресс не отдаёт, поэтому XHR). */
export async function uploadWithProgress(bucket: "avatars" | "works" | "videos", path: string, blob: Blob, onProgress?: (p: number) => void) {
  const { data } = await supabaseBrowser().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("not_signed_in");
  const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/${bucket}/${path}`;
  await new Promise<void>((ok, fail) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("apikey", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
    xhr.setRequestHeader("Content-Type", blob.type || "application/octet-stream");
    xhr.setRequestHeader("cache-control", "max-age=31536000");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => (xhr.status < 300 ? ok() : fail(new Error(`upload ${xhr.status}`)));
    xhr.onerror = () => fail(new Error("network"));
    xhr.send(blob);
  });
}

/** Новое фото профиля: загрузить, записать путь, удалить старое. Возвращает новый путь. */
export async function saveAvatar(userId: string, blob: Blob, oldPath: string | null): Promise<string> {
  const sb = supabaseBrowser();
  const path = `${userId}/${Date.now()}.jpg`;
  await uploadWithProgress("avatars", path, blob);
  const { error } = await sb.from("people").update({ photo_path: path }).eq("id", userId);
  if (error) throw error;
  if (oldPath) sb.storage.from("avatars").remove([oldPath]).then(() => {}, () => {});
  return path;
}

export async function removeAvatar(userId: string, oldPath: string | null) {
  const sb = supabaseBrowser();
  const { error } = await sb.from("people").update({ photo_path: null }).eq("id", userId);
  if (error) throw error;
  if (oldPath) await sb.storage.from("avatars").remove([oldPath]);
}
