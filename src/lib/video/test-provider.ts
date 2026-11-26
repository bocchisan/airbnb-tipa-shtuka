import "server-only";
import { publicUrl } from "@/lib/format";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { VideoProvider } from "./types";

/**
 * Тестовое видео: файл и кадр-обложку человек загружает в Supabase Storage (бакет videos, своя папка).
 * Сервер не умеет вынимать кадры, поэтому обложку снимает телефон, и она же идёт в модерацию.
 */
export const testVideoProvider: VideoProvider = {
  name: "test",
  async createUpload({ workId, helperId }) {
    return { uid: workId, upload: { type: "storage", bucket: "videos", path: `${helperId}/${workId}.mp4`, posterPath: `${helperId}/${workId}.jpg` } };
  },
  async getVideo({ helperId, workId }) {
    const { data } = await supabaseAdmin().storage.from("videos").list(helperId, { search: workId });
    const names = new Set((data ?? []).map((f) => f.name));
    if (!names.has(`${workId}.mp4`)) return { state: "processing", duration: null, playUrl: null, playKind: "file", posterUrl: null, frameUrls: [] };
    const poster = names.has(`${workId}.jpg`) ? publicUrl("videos", `${helperId}/${workId}.jpg`) : null;
    return {
      state: "ready", duration: null, playKind: "file",
      playUrl: publicUrl("videos", `${helperId}/${workId}.mp4`), posterUrl: poster, frameUrls: poster ? [poster] : [],
    };
  },
  async deleteVideo({ helperId, workId }) {
    await supabaseAdmin().storage.from("videos").remove([`${helperId}/${workId}.mp4`, `${helperId}/${workId}.jpg`]);
  },
};
