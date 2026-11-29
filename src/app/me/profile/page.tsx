"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Chevron } from "@/components/Icons";
import { errorText } from "@/components/Offline";
import { Switch } from "@/components/Switch";
import { TabBar } from "@/components/TabBar";
import { useToast } from "@/components/Toast";
import { useRequireMe } from "@/components/useMe";
import { useT } from "@/i18n/client";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function ProfileTab() {
  const { me, setMe } = useRequireMe();
  const toast = useToast();
  const t = useT("account");
  const [counts, setCounts] = useState<{ works: number; services: number } | null>(null);

  useEffect(() => {
    if (!me) return;
    if (!me.onboarded_at) return void location.replace("/join");
    const sb = supabaseBrowser();
    Promise.all([
      sb.from("works").select("id", { count: "exact", head: true }).eq("helper_id", me.id),
      sb.from("services").select("id", { count: "exact", head: true }).eq("helper_id", me.id),
    ]).then(([w, s]) => setCounts({ works: w.count ?? 0, services: s.count ?? 0 }));
  }, [me]);

  if (!me) return <main className="screen" />;

  const toggle = async () => {
    const accepting = !me.accepting;
    setMe({ ...me, accepting });
    const { error } = await supabaseBrowser().from("people").update({ accepting }).eq("id", me.id);
    if (error) {
      setMe({ ...me });
      toast.show(errorText(error));
    }
  };

  const share = async () => {
    const link = `${location.origin}/h/${me.id}`;
    try {
      if (navigator.share) await navigator.share({ title: me.name ?? "", url: link });
      else {
        await navigator.clipboard.writeText(link);
        toast.show(t.linkCopied);
      }
    } catch {}
  };

  return (
    <main className="screen">
      <div style={{ padding: "32px 20px 0", display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <Avatar id={me.id} name={me.name} path={me.photo_path} size={72} />
          <div style={{ display: "flex", flexDirection: "column", gap: 2, flexGrow: 1 }}>
            <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700, letterSpacing: -0.4 }}>{me.name}</h1>
            <Link href={`/h/${me.id}`} style={{ fontSize: 15, fontWeight: 500, textDecoration: "none", padding: "8px 0" }}>{t.howClientsSee}</Link>
          </div>
        </div>
        <button className="btn" style={{ height: 54 }} onClick={share}>{t.shareProfile}</button>
      </div>
      <div style={{ flexGrow: 1, padding: "12px 20px 0", display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "14px 0", borderBottom: "1px solid var(--line)" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
            <div style={{ fontSize: 16, fontWeight: 600 }}>{t.accepting}</div>
            <div className="small muted">{me.accepting ? t.visible : t.hidden}</div>
          </div>
          <Switch on={me.accepting} onToggle={toggle} label={t.accepting} />
        </div>
        <Link href="/me/profile/edit" className="row-link"><span>{t.photoNameAbout}</span><Chevron /></Link>
        <Link href="/me/works" className="row-link">
          <span>{t.myWorks}</span>
          <span className="side">{counts ? t.worksCount(counts.works) : ""}<Chevron /></span>
        </Link>
        <Link href="/me/services" className="row-link">
          <span>{t.servicesAndPrices}</span>
          <span className="side">{counts ? t.servicesCount(counts.services) : ""}<Chevron /></span>
        </Link>
        <Link href="/settings" className="row-link" style={{ borderBottom: 0 }}><span>{t.settings}</span><Chevron /></Link>
      </div>
      {toast.node}
      <TabBar active="/me/profile" />
    </main>
  );
}
