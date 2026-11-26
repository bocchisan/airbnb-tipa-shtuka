/* eslint-disable @next/next/no-img-element */
import { publicUrl, tint } from "@/lib/format";

export function Avatar({ id, name, path, size }: { id: string; name: string | null; path: string | null; size: number }) {
  const url = publicUrl("avatars", path);
  const style = { width: size, height: size, fontSize: Math.round(size * 0.37) };
  if (url) return <img src={url} alt="" className="avatar" style={style} />;
  const { bg, fg } = tint(id);
  return (
    <span aria-hidden="true" className="avatar" style={{ ...style, background: bg, color: fg }}>
      {(name || "?").trim().charAt(0).toUpperCase()}
    </span>
  );
}
