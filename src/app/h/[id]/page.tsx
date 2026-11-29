import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { cityName, rating, SITE_NAME } from "@/lib/format";
import { loadHelper } from "./data";
import { ProfileView } from "./ProfileView";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await loadHelper((await params).id);
  if (!data) return { title: SITE_NAME };
  const { helper, services } = data;
  const { locale } = await getT("common");
  return {
    title: `${helper.name} · ${SITE_NAME}`,
    description: `${services.map((s) => s.title).join(", ")} · ${cityName(helper, locale)}`,
  };
}

export default async function HelperPage({ params }: Props) {
  const data = await loadHelper((await params).id);
  if (!data) notFound();
  const { helper } = data;
  const { t, locale } = await getT("common");
  const parts = [t.payments(helper.paid_count)];
  if (helper.regular_clients) parts.push(t.regulars(helper.regular_clients));
  if (helper.rating_avg != null) parts.push(`★ ${rating(helper.rating_avg, locale)}`);
  const stats = helper.paid_count ? parts.join(" · ") : t.newHelper;
  return <ProfileView {...data} stats={stats} />;
}
