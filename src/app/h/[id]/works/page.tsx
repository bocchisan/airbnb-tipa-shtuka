/* eslint-disable @next/next/no-img-element */
import { notFound } from "next/navigation";
import { BackBar } from "@/components/BackBar";
import { plural, publicUrl } from "@/lib/format";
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
          <div className="muted" style={{ fontSize: 15 }}>{works.length} {plural(works.length, ["фото", "фото", "фото"])}</div>
        </div>
        {first && <Figure src={publicUrl("works", first.storage_path)} caption={first.caption} height={210} />}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "14px 10px" }}>
          {rest.map((w) => <Figure key={w.id} src={publicUrl("works", w.storage_path)} caption={w.caption} height={130} />)}
        </div>
      </div>
    </main>
  );
}

function Figure({ src, caption, height }: { src: string | null; caption: string | null; height: number }) {
  return (
    <figure style={{ margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
      {src ? <img src={src} alt={caption || "Фото работы"} style={{ width: "100%", height, objectFit: "cover", borderRadius: 14, background: "#ededed" }} /> : <div style={{ height, borderRadius: 14, background: "#ededed" }} />}
      {caption && <figcaption style={{ fontSize: 14 }}>{caption}</figcaption>}
    </figure>
  );
}
