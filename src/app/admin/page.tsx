/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { prettyPhone, publicUrl, shortDate } from "@/lib/format";
import { supabaseAdmin } from "@/lib/supabase/server";
import { ban, decideReport, resolveFlag, unban } from "./actions";

const REASONS: Record<string, string> = { abuse: "Мат или угрозы", fake: "Ненастоящее", fraud: "Мошенничество", other: "Другое" };
type Tab = "reports" | "flags" | "people";

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: Tab; q?: string }> }) {
  const { tab = "reports", q = "" } = await searchParams;
  const db = supabaseAdmin();
  const [{ count: reportCount }, flags] = await Promise.all([
    db.from("reports").select("id", { count: "exact", head: true }).is("decision", null),
    loadFlags(),
  ]);
  const flagCount = flags.reviews.length + flags.replies.length + flags.works.length + flags.about.length;

  return (
    <main className="screen" style={{ maxWidth: 760 }} lang="ru" dir="ltr">
      <div style={{ padding: "24px 20px 0", display: "flex", flexDirection: "column", gap: 16 }}>
        <h1 className="title">Админка</h1>
        <nav className="chips" aria-label="Разделы" style={{ margin: 0, padding: 0 }}>
          {([["reports", `Жалобы · ${reportCount ?? 0}`], ["flags", `Пометки · ${flagCount}`], ["people", "Люди"]] as const).map(([k, label]) => (
            <Link key={k} href={`/admin?tab=${k}`} className="chip" aria-pressed={tab === k} aria-current={tab === k ? "page" : undefined}
              style={{ display: "flex", alignItems: "center", textDecoration: "none", ...(tab === k ? { background: "var(--ink)", color: "#fff", borderColor: "var(--ink)" } : {}) }}>{label}</Link>
          ))}
        </nav>
      </div>
      <div className="body" style={{ paddingTop: 16 }}>
        {tab === "reports" && <Reports />}
        {tab === "flags" && <Flags flags={flags} />}
        {tab === "people" && <People q={q} />}
      </div>
    </main>
  );
}

// ---------------------------------------------------------------- Жалобы
async function Reports() {
  const db = supabaseAdmin();
  const { data } = await db.from("reports").select("id,reporter_id,target_person,target_review,target_work,reason,body,created_at").is("decision", null).order("created_at").limit(50);
  const reports = data ?? [];
  if (!reports.length) return <Empty text="Открытых жалоб нет" />;
  const reviews = await byId(db.from("reviews").select("id,body,rating,author_id,subject_id,removed").in("id", ids(reports.map((r) => r.target_review))));
  const works = await byId(db.from("works").select("id,storage_path,caption,helper_id").in("id", ids(reports.map((r) => r.target_work))));
  const people = await byId(db.from("people").select("id,name,phone,banned").in("id", ids([
    ...reports.flatMap((r) => [r.reporter_id, r.target_person]),
    ...Object.values(reviews).flatMap((v) => [v.author_id, v.subject_id]),
    ...Object.values(works).map((w) => w.helper_id),
  ])));
  const name = (id: string | null) => (id ? people[id]?.name ?? "Без имени" : "?");

  return reports.map((r) => {
    const rv = r.target_review ? reviews[r.target_review] : null;
    const wk = r.target_work ? works[r.target_work] : null;
    const who = r.target_person ?? rv?.author_id ?? wk?.helper_id ?? null;
    return (
      <Card key={r.id}>
        <div className="small muted">{shortDate(r.created_at, "ru")} · {REASONS[r.reason]} · пожаловался(ась) {name(r.reporter_id)}</div>
        {r.body && <div style={{ fontSize: 15 }}>«{r.body}»</div>}
        {rv && <Quote title={`Отзыв: ${name(rv.author_id)} → ${name(rv.subject_id)} · ★ ${rv.rating}`} text={rv.body ?? "(без текста)"} />}
        {wk && <div style={{ display: "flex", gap: 12, alignItems: "center" }}>{wk.storage_path && <img src={publicUrl("works", wk.storage_path)!} alt="" style={{ width: 96, height: 96, objectFit: "cover", borderRadius: 10 }} />}<span>Работа · {name(wk.helper_id)}: {wk.caption}</span></div>}
        {r.target_person && <div>Профиль: <PersonLink id={r.target_person} name={name(r.target_person)} /></div>}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {(rv || wk) && <ActionForm action={decideReport} fields={{ id: r.id, decision: "removed" }} label={rv ? "Удалить отзыв" : "Убрать работу"} danger />}
          {who && <ActionForm action={decideReport} fields={{ id: r.id, decision: "banned", reason: REASONS[r.reason] }} label={`Забанить: ${name(who)}`} danger />}
          <ActionForm action={decideReport} fields={{ id: r.id, decision: "dismissed" }} label="Отклонить жалобу" />
        </div>
      </Card>
    );
  });
}

// ---------------------------------------------------------------- Пометки модерации
async function loadFlags() {
  const db = supabaseAdmin();
  const [reviews, replies, works, about] = await Promise.all([
    db.from("reviews").select("id,body,rating,author_id").eq("moderation", "flagged").eq("removed", false).limit(50),
    db.from("reviews").select("id,reply,subject_id").eq("reply_moderation", "flagged").not("reply", "is", null).limit(50),
    db.from("works").select("id,storage_path,caption,helper_id").eq("moderation", "flagged").limit(50),
    db.from("people").select("id,name,about").eq("about_moderation", "flagged").not("about", "is", null).limit(50),
  ]);
  return { reviews: reviews.data ?? [], replies: replies.data ?? [], works: works.data ?? [], about: about.data ?? [] };
}

function Flags({ flags }: { flags: Awaited<ReturnType<typeof loadFlags>> }) {
  const total = flags.reviews.length + flags.replies.length + flags.works.length + flags.about.length;
  if (!total) return <Empty text="Сомнительного нет" />;
  const buttons = (kind: string, id: string) => (
    <div style={{ display: "flex", gap: 8 }}>
      <ActionForm action={resolveFlag} fields={{ kind, id, keep: "1" }} label="Оставить" />
      <ActionForm action={resolveFlag} fields={{ kind, id, keep: "0" }} label="Убрать" danger />
    </div>
  );
  return (
    <>
      <p className="small muted" style={{ margin: 0 }}>Это опубликовано, но модерация сочла сомнительным. Посмотрите и решите.</p>
      {flags.reviews.map((r) => <Card key={r.id}><Quote title={`Отзыв · ★ ${r.rating}`} text={r.body ?? ""} />{buttons("review", r.id)}</Card>)}
      {flags.replies.map((r) => <Card key={r.id}><Quote title="Ответ на отзыв" text={r.reply ?? ""} />{buttons("reply", r.id)}</Card>)}
      {flags.about.map((p) => <Card key={p.id}><Quote title={`«О себе» · ${p.name}`} text={p.about ?? ""} />{buttons("about", p.id)}</Card>)}
      {flags.works.map((w) => (
        <Card key={w.id}>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            {w.storage_path && <img src={publicUrl("works", w.storage_path)!} alt="" style={{ width: 120, height: 120, objectFit: "cover", borderRadius: 10 }} />}
            <span>{w.caption ?? "(без подписи)"}</span>
          </div>
          {buttons("work", w.id)}
        </Card>
      ))}
    </>
  );
}

// ---------------------------------------------------------------- Люди
async function People({ q }: { q: string }) {
  const db = supabaseAdmin();
  let query = db.from("people").select("id,name,phone,is_helper,onboarded_at,banned,banned_reason,deleted_at,created_at").is("deleted_at", null).order("created_at", { ascending: false }).limit(30);
  const digits = q.replace(/\D/g, "").replace(/^0/, "");
  if (digits.length >= 3) query = query.ilike("phone", `%${digits}%`);
  else if (q.trim()) query = query.ilike("name", `%${q.trim()}%`);
  const { data } = await query;
  return (
    <>
      <form style={{ display: "flex", gap: 8 }}>
        <input type="hidden" name="tab" value="people" />
        <input name="q" defaultValue={q} className="input" placeholder="Имя или телефон" aria-label="Поиск" />
        <button className="pill">Найти</button>
      </form>
      {(data ?? []).map((p) => (
        <Card key={p.id}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <div>
              <PersonLink id={p.id} name={p.name ?? "Без имени"} helper={!!p.onboarded_at} />
              <div className="small muted">{prettyPhone(p.phone)} · {p.onboarded_at ? "помощник" : "клиент"}{p.created_at ? ` · с ${shortDate(p.created_at, "ru")}` : ""}</div>
              {p.banned && <div className="small" style={{ color: "var(--danger)" }}>Забанен: {p.banned_reason}</div>}
            </div>
          </div>
          {p.banned ? (
            <ActionForm action={unban} fields={{ id: p.id }} label="Разбанить" />
          ) : (
            <form action={ban} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <input type="hidden" name="id" value={p.id} />
              <input name="reason" className="input" placeholder="Причина бана" aria-label="Причина бана" required style={{ flex: "1 1 200px", height: 44 }} />
              <label className="check" style={{ fontSize: 14 }}><input type="checkbox" name="fake" value="1" />за фейки: скрыть его отзывы</label>
              <button className="pill" style={{ borderColor: "var(--danger)", color: "var(--danger)" }}>Забанить</button>
            </form>
          )}
        </Card>
      ))}
    </>
  );
}

// ---------------------------------------------------------------- Мелочи
function Card({ children }: { children: React.ReactNode }) {
  return <div style={{ border: "1px solid var(--line)", borderRadius: 14, padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>{children}</div>;
}
function Quote({ title, text }: { title: string; text: string }) {
  return <div><div className="small muted">{title}</div><div style={{ fontSize: 15, lineHeight: 1.45 }}>{text}</div></div>;
}
function Empty({ text }: { text: string }) {
  return <div className="muted" style={{ padding: "24px 0" }}>{text}</div>;
}
function PersonLink({ id, name, helper = true }: { id: string; name: string; helper?: boolean }) {
  return <Link href={helper ? `/h/${id}` : `/c/${id}`} style={{ fontWeight: 600, textDecoration: "none" }}>{name}</Link>;
}
function ActionForm({ action, fields, label, danger }: { action: (f: FormData) => Promise<void>; fields: Record<string, string>; label: string; danger?: boolean }) {
  return (
    <form action={action}>
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button className="pill" style={danger ? { borderColor: "var(--danger)", color: "var(--danger)" } : undefined}>{label}</button>
    </form>
  );
}
function ids(list: (string | null)[]): string[] {
  return [...new Set(list.filter(Boolean))] as string[];
}
async function byId<T extends { id: string }>(q: PromiseLike<{ data: T[] | null }>): Promise<Record<string, T>> {
  const { data } = await q;
  return Object.fromEntries((data ?? []).map((x) => [x.id, x]));
}
