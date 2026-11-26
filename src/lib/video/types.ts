/**
 * Сменный модуль видео. Сайт загружает и показывает видео только через этот интерфейс.
 * test — Supabase Storage (для разработки), cloudflare — Cloudflare Stream (в бою).
 */
export type UploadTarget =
  | { type: "storage"; bucket: "videos"; path: string; posterPath: string } // загрузить своим входом в Supabase
  | { type: "form"; url: string }; // одноразовая ссылка: POST multipart, поле file

export type VideoInfo = {
  state: "ready" | "processing" | "error";
  duration: number | null; // секунды
  playUrl: string | null;
  playKind: "file" | "iframe";
  posterUrl: string | null;
  frameUrls: string[]; // кадры для модерации
};

export interface VideoProvider {
  readonly name: string;
  createUpload(input: { workId: string; helperId: string; maxSeconds: number }): Promise<{ uid: string; upload: UploadTarget }>;
  getVideo(input: { uid: string; helperId: string; workId: string }): Promise<VideoInfo>;
  deleteVideo(input: { uid: string; helperId: string; workId: string }): Promise<void>;
}

export const MAX_VIDEO_SECONDS = 60;
