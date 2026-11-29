"use client";
import Link from "next/link";
import { useT } from "@/i18n/client";
import { Chart, Receipt, User } from "./Icons";

const TABS = [
  ["/me/invoices", "invoices", Receipt],
  ["/me/earnings", "earnings", Chart],
  ["/me/profile", "profile", User],
] as const;

export function TabBar({ active }: { active: "/me/invoices" | "/me/earnings" | "/me/profile" }) {
  const t = useT("common");
  const c = useT("components");
  return (
    <nav aria-label={c.sections} className="tabbar">
      {TABS.map(([href, key, Icon]) => (
        <Link key={href} href={href} aria-current={href === active ? "page" : undefined}>
          <Icon />
          {t.tabs[key]}
        </Link>
      ))}
    </nav>
  );
}
