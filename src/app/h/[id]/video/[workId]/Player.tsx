"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { clock, SITE_NAME, whatsappLink } from "@/lib/format";

export function Player({ back, src, kind, poster, caption, duration, name, sub, phone }: {
  back: string; src: string; kind: "file" | "iframe"; poster: string | null; caption: string | null;
  duration: number; name: string; sub: string; phone: string;
}) {
  const t = useT("public");
  const c = useT("common");
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [time, setTime] = useState(0);
  const [len, setLen] = useState(duration);

  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };
  const toggleSound = () => {
    const v = ref.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  };
  const pill = { height: 44, padding: "0 14px", border: 0, borderRadius: 22, background: "rgba(255,255,255,0.14)", color: "#fff", fontSize: 14, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", textDecoration: "none" } as const;

  return (
    <main style={{ position: "fixed", inset: 0, background: "#161616", color: "#fff", display: "flex", flexDirection: "column" }}>
      <div style={{ maxWidth: "var(--page)", width: "100%", margin: "0 auto", flexGrow: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div style={{ padding: "12px 12px 0", display: "flex", justifyContent: "space-between", zIndex: 1 }}>
          <Link href={back} aria-label={c.close} style={{ ...pill, width: 44, padding: 0 }}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </Link>
          {kind === "file" && <button onClick={toggleSound} style={pill} aria-pressed={!muted}>{muted ? t.soundOn : t.soundOff}</button>}
        </div>

        <div style={{ flexGrow: 1, minHeight: 0, position: "relative", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {kind === "iframe" ? (
            <iframe src={`${src}?autoplay=true&muted=true&poster=${encodeURIComponent(poster ?? "")}`} title={caption ?? t.workVideo}
              allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture" allowFullScreen
              style={{ border: 0, width: "100%", height: "100%" }} />
          ) : (
            <>
              <video ref={ref} src={src} poster={poster ?? undefined} autoPlay muted playsInline loop
                onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
                onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
                onLoadedMetadata={(e) => isFinite(e.currentTarget.duration) && setLen(e.currentTarget.duration)}
                style={{ maxWidth: "100%", maxHeight: "100%" }} />
              <button onClick={toggle} aria-label={playing ? t.pause : t.watch} style={{ position: "absolute", inset: 0, border: 0, background: "transparent", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <span aria-hidden="true" style={{ width: 76, height: 76, borderRadius: 38, background: "rgba(255,255,255,0.92)", display: "flex", alignItems: "center", justifyContent: "center", opacity: playing ? 0 : 1, transition: "opacity 0.2s ease" }}>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="#1A1A1A"><path d="M8 5v14l11-7z" /></svg>
                </span>
              </button>
            </>
          )}
        </div>

        <div style={{ padding: "12px 20px 24px", display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {caption && <div style={{ fontSize: 15, marginBottom: 6 }}>{caption}</div>}
            <div style={{ fontSize: 18, fontWeight: 700 }}>{name}</div>
            <div style={{ fontSize: 14, color: "#c4c4c4" }}>{sub}</div>
          </div>
          {kind === "file" && (
            <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13, fontWeight: 500, color: "#c4c4c4" }}>
              <span>{clock(time)}</span>
              <div aria-hidden="true" style={{ flexGrow: 1, height: 4, borderRadius: 2, background: "rgba(255,255,255,0.25)" }}>
                <div style={{ width: `${len ? Math.min(100, (time / len) * 100) : 0}%`, height: 4, borderRadius: 2, background: "#fff" }} />
              </div>
              <span>{clock(len)}</span>
            </div>
          )}
          <a href={whatsappLink(phone, c.whatsappFirst(name, SITE_NAME))} target="_blank" rel="noopener noreferrer" className="btn" style={{ background: "#fff", color: "var(--ink)", height: 54 }}>{t.writeWhatsApp}</a>
        </div>
      </div>
    </main>
  );
}
