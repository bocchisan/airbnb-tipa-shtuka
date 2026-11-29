import { notFound } from "next/navigation";
import { isTestPayments } from "@/lib/payments";

// Страницы тестовой платёжки. Когда включена настоящая платёжка, их нет.
// Проверяем при каждом запросе, а не при сборке.
export const dynamic = "force-dynamic";
export default function DevLayout({ children }: { children: React.ReactNode }) {
  if (!isTestPayments()) notFound();
  return (
    <div lang="ru" dir="ltr">
      <div style={{ background: "#f9eeda", color: "#5c3d00", fontSize: 13, fontWeight: 600, textAlign: "center", padding: "8px 12px" }}>
        Тестовая платёжка: деньги не списываются
      </div>
      {children}
    </div>
  );
}
