import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { cityName, statLine } from "@/lib/format";
import { loadHelper } from "../../data";
import { Player } from "./Player";

/** Просмотр видео работы во весь экран. */
export default async function VideoPage({ params }: { params: Promise<{ id: string; workId: string }> }) {
  const { id, workId } = await params;
  const data = await loadHelper(id);
  const work = data?.works.find((w) => w.id === workId && w.kind === "video");
  if (!data || !work?.play_url) notFound();
  const { helper } = data;
  const { locale } = await getT("common");
  return (
    <Player
      back={`/h/${id}`} src={work.play_url} kind={work.play_kind ?? "file"} poster={work.poster_url ?? null}
      caption={work.caption} duration={work.duration_sec ?? 0}
      name={helper.name} sub={`${helper.area || cityName(helper, locale)} · ${statLine(helper.paid_count, helper.rating_avg, locale)}`}
      phone={helper.phone}
    />
  );
}
