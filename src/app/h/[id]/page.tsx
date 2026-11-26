import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { plural, rating, SITE_NAME } from "@/lib/format";
import { loadHelper } from "./data";
import { ProfileView } from "./ProfileView";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await loadHelper((await params).id);
  if (!data) return { title: SITE_NAME };
  const { helper, services } = data;
  return {
    title: `${helper.name} · ${SITE_NAME}`,
    description: `${services.map((s) => s.title).join(", ")} · ${helper.city_ru}`,
  };
}

export default async function HelperPage({ params }: Props) {
  const data = await loadHelper((await params).id);
  if (!data) notFound();
  const { helper } = data;
  const parts = [`${helper.paid_count} ${plural(helper.paid_count, ["оплата", "оплаты", "оплат"])}`];
  if (helper.regular_clients) parts.push(`${helper.regular_clients} ${plural(helper.regular_clients, ["постоянный клиент", "постоянных клиента", "постоянных клиентов"])}`);
  if (helper.rating_avg != null) parts.push(`★ ${rating(helper.rating_avg)}`);
  const stats = helper.paid_count ? parts.join(" · ") : "Новый помощник";
  return <ProfileView {...data} stats={stats} />;
}
