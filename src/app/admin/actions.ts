"use server";
import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/server";
import { adminId } from "./auth";

async function run(fn: string, args: Record<string, unknown>) {
  const admin = await adminId();
  if (!admin) throw new Error("not_admin");
  const { error } = await supabaseAdmin().rpc(fn, { p_admin: admin, ...args });
  if (error) throw new Error(error.message);
  revalidatePath("/admin");
}

export async function decideReport(form: FormData) {
  await run("admin_decide_report", { p_report: form.get("id"), p_decision: form.get("decision"), p_reason: form.get("reason") || null });
}

export async function resolveFlag(form: FormData) {
  await run("admin_resolve_flag", { p_kind: form.get("kind"), p_id: form.get("id"), p_keep: form.get("keep") === "1" });
}

export async function ban(form: FormData) {
  const reason = String(form.get("reason") ?? "").trim();
  if (!reason) throw new Error("reason_required");
  await run("admin_ban", { p_person: form.get("id"), p_reason: reason, p_hide_reviews: form.get("fake") === "1" });
}

export async function unban(form: FormData) {
  await run("admin_unban", { p_person: form.get("id") });
}
