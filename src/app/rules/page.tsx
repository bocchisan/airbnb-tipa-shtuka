import { BackBar } from "@/components/BackBar";
import { getT } from "@/i18n/server";
import { SITE_NAME } from "@/lib/format";

// Текст правил пишет владелец площадки (см. «Что решить и сделать до старта»).
export default async function RulesPage() {
  const { t } = await getT("account");
  const [a, b, c] = t.rulesText(SITE_NAME);
  return (
    <main className="screen">
      <BackBar href="/" />
      <div className="body" style={{ fontSize: 15, lineHeight: 1.55 }}>
        <h1 className="title">{t.rules}</h1>
        <p style={{ margin: 0 }}>{a}</p>
        <p style={{ margin: 0 }}>{b}</p>
        <p className="muted" style={{ margin: 0 }}>{c}</p>
      </div>
    </main>
  );
}
