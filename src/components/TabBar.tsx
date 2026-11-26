import Link from "next/link";
import { Chart, Receipt, User } from "./Icons";

const TABS = [
  ["/me/invoices", "Счета", Receipt],
  ["/me/earnings", "Заработок", Chart],
  ["/me/profile", "Профиль", User],
] as const;

export function TabBar({ active }: { active: "/me/invoices" | "/me/earnings" | "/me/profile" }) {
  return (
    <nav aria-label="Разделы" className="tabbar">
      {TABS.map(([href, label, Icon]) => (
        <Link key={href} href={href} aria-current={href === active ? "page" : undefined}>
          <Icon />
          {label}
        </Link>
      ))}
    </nav>
  );
}
