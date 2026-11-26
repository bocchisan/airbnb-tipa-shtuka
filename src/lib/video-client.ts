"use client";
import { apiCall } from "./format";
import { uploadWithProgress } from "./upload";

/** Длина видео и кадр-обложка — до загрузки, прямо на телефоне. */
export function probeVideo(file: File): Promise<{ duration: number; poster: Blob | null }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.playsInline = true;
    v.src = url;
    const done = (poster: Blob | null) => {
      URL.revokeObjectURL(url);
      resolve({ duration: v.duration, poster });
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("bad_video"));
    };
    v.onloadedmetadata = () => {
      if (!isFinite(v.duration)) return done(null);
      v.currentTime = Math.min(1, v.duration / 2);
    };
    v.onseeked = () => {
      const k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight, 1));
      const c = document.createElement("canvas");
      c.width = Math.round(v.videoWidth * k);
      c.height = Math.round(v.videoHeight * k);
      if (!c.width || !c.height) return done(null);
      c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
      c.toBlob((b) => done(b), "image/jpeg", 0.8);
    };
  });
}

type Upload = { type: "storage"; bucket: "videos"; path: string; posterPath: string } | { type: "form"; url: string };

/** Загрузить видео туда, куда сказал сервер, и дождаться публикации. */
export async function uploadVideo(file: File, onProgress: (p: number) => void): Promise<{ workId: string; error?: string }> {
  const { duration, poster } = await probeVideo(file);
  const created = await apiCall("/api/works/video", { duration });
  if (!created.ok) return { workId: "", error: created.error };
  const workId = created.data!.workId as string;
  const upload = created.data!.upload as Upload;

  if (upload.type === "storage") {
    if (poster) await uploadWithProgress("videos", upload.posterPath, poster);
    await uploadWithProgress("videos", upload.path, file, onProgress);
  } else {
    await new Promise<void>((ok, fail) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", upload.url);
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
      xhr.onload = () => (xhr.status < 300 ? ok() : fail(new Error(`upload ${xhr.status}`)));
      xhr.onerror = () => fail(new Error("network"));
      const form = new FormData();
      form.append("file", file);
      xhr.send(form);
    });
  }

  // Сервис видео сжимает файл. Ждём до 3 минут.
  for (let i = 0; i < 60; i++) {
    const r = await apiCall(`/api/works/${workId}/publish`, {});
    if (!r.ok) return { workId, error: r.error };
    if (!r.data?.pending) return { workId };
    await new Promise((t) => setTimeout(t, 3000));
  }
  return { workId, error: "still_processing" };
}
