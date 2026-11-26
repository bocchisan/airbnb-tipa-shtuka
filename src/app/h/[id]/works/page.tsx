/* eslint-disable @next/next/no-img-element */
import { notFound } from "next/navigation";
import { BackBar } from "@/components/BackBar";
import Link from "next/link";
import { clock, plural, publicUrl } from "@/lib/format";
import type { Work } from "@/lib/types";
import { loadHelper } from "../data";

/** Все работы помощника. Первая — крупно, остальные сеткой. */
export default async function GalleryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadHelper(id);
  if (!data) notFound();
  const { helper, works } = data;
  const [first, ...rest] = works;
  const name = helper.name;
  return (
    <main className="screen">
      <BackBar href={`/h/${id}`} />
      <div className="body" style={{ gap: 14 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <h1 className="title">Работы: {name}</h1>
          <div className="muted" style={{ fontSize: 15 }}>{works.length} {plural(works.length, ["работа", "работы", "работ"])}</div>
        </div>
        {first && <Figure work={first} helperId={id} height={210} />}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "14px 10px" }}>
          {rest.map((w) => <Figure key={w.id} work={w} helperId={id} height={130} />)}
        </div>
      </div>
    </main>
  );
}

function Figure({ work, helperId, height }: { work: Work; helperId: string; height: number }) {
  const caption = work.caption;
  const src = work.kind === "video" ? work.poster_url : publicUrl("works", work.storage_path);
  const img = src
    ? <img src={src} alt={caption || (work.kind === "video" ? "Видео работы" : "Фото работы")} style={{ width: "100%", height, objectFit: "cover", borderRadius: 14, background: "#2b2b2b", display: "block" }} />
    : <div style={{ height, borderRadius: 14, background: "#2b2b2b" }} />;
  return (
    <figure style={{ margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
      {work.kind === "video" ? (
        <Link href={`/h/${helperId}/video/${work.id}`} aria-label={`Смотреть видео: ${caption ?? ""} ${clock(work.duration_sec)}`} style={{ position: "relative", display: "block" }}>
          {img}
          <span aria-hidden="true" style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: 48, height: 48, borderRadius: 24, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="#1A1A1A"><path d="M8 5v14l11-7z" /></svg>
          </span>
          <span style={{ position: "absolute", right: 8, bottom: 8, padding: "3px 7px", borderRadius: 7, background: "rgba(0,0,0,0.6)", color: "#fff", fontSize: 12, fontWeight: 600 }}>{clock(work.duration_sec)}</span>
        </Link>
      ) : img}
      {caption && <figcaption style={{ fontSize: 14 }}>{caption}</figcaption>}
    </figure>
  );
}
