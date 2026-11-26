"use client";
import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Person } from "@/lib/types";

const COLS =
  "id,phone,name,city_id,photo_path,lang,is_adult,accepted_rules_at,banned,is_helper,area,about,accepting,onboarding_step,onboarded_at,payout_status,is_admin";

/** Текущий человек. undefined — ещё грузится, null — не вошёл. */
export function useMe() {
  const [me, setMe] = useState<Person | null | undefined>(undefined);
  const reload = useCallback(async () => {
    const sb = supabaseBrowser();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return setMe(null);
    const { data } = await sb.from("people").select(COLS).eq("id", user.id).maybeSingle();
    setMe((data as Person) ?? null);
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  return { me, setMe, reload };
}

/** Для защищённых страниц: если не вошёл — на вход и обратно сюда. */
export function useRequireMe() {
  const r = useMe();
  useEffect(() => {
    if (r.me === null) location.replace(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
  }, [r.me]);
  return r;
}
