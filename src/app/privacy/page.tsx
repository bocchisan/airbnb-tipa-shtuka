import { BackBar } from "@/components/BackBar";
import { getT } from "@/i18n/server";

export default async function PrivacyPage() {
  const { t } = await getT("account");
  const [a, b, c] = t.privacyText;
  return (
    <main className="screen">
      <BackBar href="/" />
      <div className="body" style={{ fontSize: 15, lineHeight: 1.55 }}>
        <h1 className="title">{t.privacy}</h1>
        <p style={{ margin: 0 }}>{a}</p>
        <p style={{ margin: 0 }}>{b}</p>
        <p className="muted" style={{ margin: 0 }}>{c}</p>
      </div>
    </main>
  );
}
