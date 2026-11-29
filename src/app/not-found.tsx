import Link from "next/link";
import { getT } from "@/i18n/server";

export default async function NotFound() {
  const { t } = await getT("public");
  const { t: c } = await getT("common");
  return (
    <main className="screen">
      <div className="empty">
        <div className="head">{t.notFound}</div>
        <div className="text">{t.notFoundText}</div>
        <Link href="/" className="btn" style={{ marginTop: 12 }}>{c.home}</Link>
      </div>
    </main>
  );
}
