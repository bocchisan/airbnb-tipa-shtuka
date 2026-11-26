import "server-only";
import type { VideoInfo, VideoProvider } from "./types";

/**
 * Cloudflare Stream. Нужны CF_ACCOUNT_ID и CF_STREAM_TOKEN (API-токен с правом Stream: Edit).
 * Загрузка — одноразовая ссылка (direct creator upload), длина ограничена maxDurationSeconds:
 * https://developers.cloudflare.com/stream/uploading-videos/direct-creator-uploads/
 * Сжатие делает Cloudflare. Кадры для модерации — его же миниатюры в нескольких точках видео.
 */
function api(path: string, init?: RequestInit) {
  const account = process.env.CF_ACCOUNT_ID;
  const token = process.env.CF_STREAM_TOKEN;
  if (!account || !token) throw new Error("CF_ACCOUNT_ID и CF_STREAM_TOKEN не заданы");
  return fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/stream${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init?.headers ?? {}) },
  });
}

type CfVideo = {
  uid: string; readyToStream: boolean; status?: { state?: string }; duration?: number;
  thumbnail?: string; preview?: string;
};

export const cloudflareVideoProvider: VideoProvider = {
  name: "cloudflare",
  async createUpload({ workId, helperId, maxSeconds }) {
    const res = await api("/direct_upload", {
      method: "POST",
      body: JSON.stringify({ maxDurationSeconds: maxSeconds, meta: { work: workId, helper: helperId } }),
    });
    const data = (await res.json()) as { success: boolean; result?: { uploadURL: string; uid: string } };
    if (!data.success || !data.result) throw new Error(`stream direct_upload ${res.status}`);
    return { uid: data.result.uid, upload: { type: "form", url: data.result.uploadURL } };
  },
  async getVideo({ uid }): Promise<VideoInfo> {
    const res = await api(`/${uid}`);
    const data = (await res.json()) as { success: boolean; result?: CfVideo };
    const v = data.result;
    if (!data.success || !v) return { state: "error", duration: null, playUrl: null, playKind: "iframe", posterUrl: null, frameUrls: [] };
    const state = v.status?.state === "error" ? "error" : v.readyToStream ? "ready" : "processing";
    const duration = v.duration && v.duration > 0 ? v.duration : null;
    const thumb = (t: number) => v.thumbnail ? `${v.thumbnail.split("?")[0]}?time=${t}s&height=480` : null;
    const points = duration ? [0.15, 0.5, 0.85].map((k) => Math.max(0, Math.floor(duration * k))) : [1];
    return {
      state, duration, playKind: "iframe",
      // preview — страница просмотра …/<uid>/watch; встроенный плеер — …/<uid>/iframe
      playUrl: v.preview ? v.preview.replace(/\/watch$/, "/iframe") : null,
      posterUrl: thumb(points[0]),
      frameUrls: points.map(thumb).filter(Boolean) as string[],
    };
  },
  async deleteVideo({ uid }) {
    await api(`/${uid}`, { method: "DELETE" });
  },
};
