"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Back } from "./Icons";

/** Верхняя строка с «Назад». href — куда вести, если истории нет (открыли по ссылке). */
export function BackBar({ href, onBack, right }: { href?: string; onBack?: () => void; right?: ReactNode }) {
  const router = useRouter();
  return (
    <div className="topbar">
      {onBack ? (
        <button className="icon-btn" aria-label="Назад" onClick={onBack}><Back /></button>
      ) : (
        <Link
          href={href ?? "/"}
          className="icon-btn"
          aria-label="Назад"
          onClick={(e) => {
            if (window.history.length > 1 && document.referrer.startsWith(location.origin)) {
              e.preventDefault();
              router.back();
            }
          }}
        >
          <Back />
        </Link>
      )}
      {right}
    </div>
  );
}
