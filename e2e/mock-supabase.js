// Поддельный Supabase с состоянием в памяти: таблицы, rpc и вход. Только для проверки экранов оплаты.
const http = require("http");
const files = new Map(); // хранилище: "bucket/path" → { type, body }
const { randomUUID } = require("crypto");
const H = "00000000-0000-0000-0000-00000000000a", C = "00000000-0000-0000-0000-00000000000c", A = "00000000-0000-0000-0000-0000000000ad";
const db = {
  cities: [{ id: 1, name_ru: "Ариэль", name_he: "אריאל" }, { id: 2, name_ru: "Баркан", name_he: "ברקן" }],
  people: [
    { id: H, phone: "972501234567", name: "Даниэль", city_id: 1, photo_path: null, lang: "ru", is_adult: true, accepted_rules_at: "2026-11-01", banned: false, deleted_at: null, is_helper: true, area: null, about: null, accepting: true, onboarding_step: 5, onboarded_at: "2026-11-01", payout_status: "none", payout_account_id: null, payout_provider: null },
    { id: C, phone: "972509999999", name: null, city_id: null, photo_path: null, lang: "ru", is_adult: false, accepted_rules_at: null, banned: false, deleted_at: null, is_helper: false, area: null, about: null, accepting: true, onboarding_step: 0, onboarded_at: null, payout_status: "none" },
    { id: A, phone: "972500000009", name: "Админ", city_id: 1, photo_path: null, lang: "ru", is_adult: true, accepted_rules_at: "2026-11-01", banned: false, deleted_at: null, is_helper: false, onboarded_at: null, payout_status: "none", is_admin: true, created_at: "2026-11-01" },
  ],
  services: [{ id: "s1", helper_id: H, title: "Уборка", category: "clean", unit: "hour", price: 60, price_from: false, position: 0 }, { id: "s2", helper_id: H, title: "Обед на два дня", category: "cook", unit: "once", price: 120, price_from: true, position: 1 }],
  invoices: [], test_provider_sales: [], payment_events: [], audit_log: [], reviews: [], reports: [], works: [],
};
const uid = (req) => { const m = /Bearer tok-(.+)/.exec(req.headers.authorization || ""); return m ? m[1] : null; };
const json = (res, code, body) => { res.writeHead(code, { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" }); res.end(body === undefined ? "" : JSON.stringify(body)); };
function filter(rows, q) {
  for (const [k, v] of q) {
    if (["select", "order", "limit", "offset", "columns", "on_conflict"].includes(k)) continue;
    if (v.startsWith("eq.")) rows = rows.filter((r) => String(r[k]) === v.slice(3));
    else if (v.startsWith("in.(")) { const set = v.slice(4, -1).split(",").map((x) => x.replace(/"/g, "")); rows = rows.filter((r) => set.includes(String(r[k]))); }
    else if (v === "not.is.null") rows = rows.filter((r) => r[k] != null);
    else if (v === "is.null") rows = rows.filter((r) => r[k] == null);
    else if (v.startsWith("ilike.")) { const needle = v.slice(6).replace(/%/g, "").toLowerCase(); rows = rows.filter((r) => String(r[k] ?? "").toLowerCase().includes(needle)); }
  }
  return rows;
}
function publicReviews() {
  return db.reviews.filter((r) => r.published_at && !r.removed).map((r) => { const i = db.invoices.find((x) => x.id === r.invoice_id); const a = db.people.find((x) => x.id === r.author_id); const sub = db.people.find((x) => x.id === r.subject_id);
    return { id: r.id, invoice_id: r.invoice_id, author_id: r.author_id, subject_id: r.subject_id, rating: r.rating, body: r.body, reply: r.reply, visible_at: r.published_at, about_helper: r.subject_id === i.helper_id, author_name: a.name, author_deleted: false, author_city: "Ариэль", subject_name: sub.name, nth_payment: r.subject_id === i.helper_id ? 1 : null }; });
}
const stats = (hid) => { const paid = db.invoices.filter((i) => i.helper_id === hid && i.status === "paid"); return paid.length; };
const rpc = {
  get_invoice_public: (a, me) => { const i = db.invoices.find((x) => x.id === a.p_id); if (!i) return []; const p = db.people.find((x) => x.id === i.helper_id);
    const st = i.status === "pending" && new Date(i.expires_at) < new Date() ? "expired" : i.status;
    return [{ id: i.id, title: i.title, amount: i.amount, status: st, created_at: i.created_at, helper_id: p.id, helper_name: p.name, helper_photo: null, helper_paid_count: stats(p.id), helper_rating: null, is_own: i.helper_id === me, paid_by_me: !!me && i.client_id === me }]; },
  create_invoice: (a, me) => { const p = db.people.find((x) => x.id === me); if (p.payout_status === "none") throw "payouts_not_connected"; if (a.p_amount < 2000) throw "amount_too_small";
    const id = randomUUID(); db.invoices.push({ id, helper_id: me, client_id: null, title: a.p_title, amount: a.p_amount, status: "pending", fee: null, provider: null, provider_ref: null, created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 30 * 864e5).toISOString(), paid_at: null }); return id; },
  cancel_invoice: (a, me) => { const i = db.invoices.find((x) => x.id === a.p_id && x.helper_id === me && x.status === "pending"); if (!i) throw "cannot_cancel"; i.status = "cancelled"; return null; },
  apply_payment: (a) => { const i = db.invoices.find((x) => x.id === a.p_invoice && ["pending", "expired", "cancelled"].includes(x.status) && x.helper_id !== a.p_client); if (!i) return false;
    Object.assign(i, { status: "paid", client_id: a.p_client, provider: a.p_provider, provider_ref: a.p_ref, fee: a.p_fee, paid_at: new Date().toISOString() }); return true; },
  apply_refund: (a) => { const i = db.invoices.find((x) => x.id === a.p_invoice && x.status === "paid"); if (!i) return false; i.status = "refunded"; return true; },
  log_event: () => null,
  search_helpers: () => { const p = db.people.find((x) => x.id === H); if (p.banned) return [];
    return [{ id: H, name: p.name, photo_path: null, city_ru: "Ариэль", city_he: "אריאל", area: null, paid_count: stats(H), rating_avg: null, review_count: 0, same_city: true, distance_km: 0,
      services: db.services.filter((x) => x.helper_id === H).map(({ title, category, unit, price, price_from }) => ({ title, category, unit, price, price_from })) }]; },
  review_state: (a, me) => { const i = db.invoices.find((x) => x.id === a.p_invoice && x.status === "paid" && [x.client_id, x.helper_id].includes(me)); if (!i) return [];
    const otherId = i.client_id === me ? i.helper_id : i.client_id; const o = db.people.find((x) => x.id === otherId); const r = db.reviews.find((x) => x.invoice_id === i.id && x.author_id === me);
    return [{ role: i.client_id === me ? "client" : "helper", other_id: o.id, other_name: o.name, amount: i.amount, paid_at: i.paid_at, deadline: null, my_rating: r ? r.rating : null, can_write: !r }]; },
  submit_review_as: (a) => rpc.submit_review({ ...a, p_body: a.p_body, moderation: a.p_moderation }, a.p_author),
  reply_review_as: (a) => rpc.reply_review(a, a.p_author),
  admin_decide_report: (a) => { const r = db.reports.find((x) => x.id === a.p_report && !x.decision); if (!r) throw "not_found";
    if (a.p_decision === "removed" && r.target_review) db.reviews.find((x) => x.id === r.target_review).removed = true;
    if (a.p_decision === "banned") rpc.admin_ban({ p_person: r.target_person ?? db.reviews.find((x) => x.id === r.target_review).author_id, p_reason: a.p_reason });
    r.decision = a.p_decision; return null; },
  admin_ban: (a) => { const p = db.people.find((x) => x.id === a.p_person); p.banned = true; p.banned_reason = a.p_reason;
    db.invoices.filter((i) => i.helper_id === p.id && i.status === "pending").forEach((i) => (i.status = "cancelled")); return null; },
  admin_unban: (a) => { const p = db.people.find((x) => x.id === a.p_person); p.banned = false; return null; },
  admin_resolve_flag: () => null,
  submit_review: (a, me) => { const i = db.invoices.find((x) => x.id === a.p_invoice); if (db.reviews.some((x) => x.invoice_id === i.id && x.author_id === me)) throw "already_written";
    const other = i.client_id === me ? i.helper_id : i.client_id; db.reviews.push({ id: randomUUID(), invoice_id: i.id, author_id: me, subject_id: other, rating: a.p_rating, body: a.p_body || null, published_at: null, reply: null, created_at: new Date().toISOString() });
    if (db.reviews.some((x) => x.invoice_id === i.id && x.author_id === other)) { db.reviews.filter((x) => x.invoice_id === i.id).forEach((x) => (x.published_at = new Date().toISOString())); return "published"; } return "hidden"; },
  reply_review: (a, me) => { const r = db.reviews.find((x) => x.id === a.p_review && x.subject_id === me && !x.reply && x.published_at); if (!r) throw "cannot_reply"; r.reply = a.p_text; return null; },
  client_profile: (a) => { const p = db.people.find((x) => x.id === a.p_id); if (!p) return []; const paid = db.invoices.filter((x) => x.client_id === p.id && x.status === "paid");
    const about = publicReviews().filter((r) => r.subject_id === p.id && !r.about_helper);
    return [{ id: p.id, name: p.name, photo_path: null, city_ru: "Ариэль", paid_count: paid.length, helpers_count: new Set(paid.map((x) => x.helper_id)).size, rating_avg: about.length ? about.reduce((s, r) => s + r.rating, 0) / about.length : null, review_count: about.length, since: paid[0]?.paid_at ?? new Date().toISOString() }]; },
};
http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  let body = "";
  const chunks = [];
  req.on("data", (c) => { chunks.push(c); body += c; });
  req.on("end", () => {
    if (req.method === "OPTIONS") return json(res, 200, {});
    const p = u.pathname, me = uid(req), service = /service/.test(req.headers.authorization || "");
    const data = body && /json/.test(req.headers["content-type"] || "") ? JSON.parse(body) : null;
    // --- хранилище файлов
    if (p.startsWith("/storage/v1/object/list/")) {
      const bucket = p.slice(24); const { prefix = "", search = "" } = data || {};
      const names = [...files.keys()].filter((k) => k.startsWith(`${bucket}/${prefix}/`)).map((k) => k.split("/").pop()).filter((n) => n.includes(search));
      return json(res, 200, names.map((name) => ({ name, id: name })));
    }
    if (p.startsWith("/storage/v1/object/public/")) {
      const f = files.get(p.slice(26)); if (!f) return json(res, 404, {});
      res.writeHead(200, { "content-type": f.type, "content-length": f.body.length, "accept-ranges": "none", "access-control-allow-origin": "*" }); return res.end(f.body);
    }
    if (p.startsWith("/storage/v1/object/") && req.method === "POST") { files.set(p.slice(19), { type: req.headers["content-type"], body: Buffer.concat(chunks) }); return json(res, 200, { Key: p.slice(19) }); }
    if (p.startsWith("/storage/v1/object/") && req.method === "DELETE") { const { prefixes = [] } = data || {}; const bucket = p.slice(19); prefixes.forEach((x) => files.delete(`${bucket}/${x}`)); return json(res, 200, []); }
    if (p === "/auth/v1/user") { const person = db.people.find((x) => x.id === me); return person ? json(res, 200, { id: me, phone: person.phone, aud: "authenticated", role: "authenticated" }) : json(res, 401, { msg: "no" }); }
    if (p.startsWith("/rest/v1/rpc/")) {
      const fn = p.slice(13);
      try { return json(res, 200, rpc[fn](data || {}, me)); } catch (e) { return json(res, 400, { code: "P0001", message: String(e) }); }
    }
    const table = p.slice(9);
    if (table === "public_reviews") { let rows = publicReviews(); for (const [k, v] of u.searchParams) if (v.startsWith("eq.")) rows = rows.filter((r) => String(r[k]) === v.slice(3)); return json(res, 200, rows); }
    if (table === "public_helpers") { const p = db.people.find((x) => x.id === H);
      if (p.banned) return (req.headers.accept || "").includes("pgrst.object") ? json(res, 406, { code: "PGRST116" }) : json(res, 200, []); const rv = publicReviews().filter((r) => r.subject_id === H && r.about_helper);
      const h = { id: H, name: p.name, photo_path: null, city_ru: "Ариэль", city_he: "אריאל", area: null, about: null, accepting: true, phone: p.phone, paid_count: stats(H), regular_clients: 0, rating_avg: rv.length ? rv.reduce((s, r) => s + r.rating, 0) / rv.length : null, review_count: rv.length };
      return (req.headers.accept || "").includes("pgrst.object") ? json(res, 200, h) : json(res, 200, [h]); }
    if (table === "public_people") return json(res, 200, filter(db.people, u.searchParams).map((x) => ({ id: x.id, name: x.name, deleted: !!x.deleted_at })));
    if (!db[table]) return json(res, 404, { message: "no table " + table });
    let rows = filter(db[table], u.searchParams);
    if (!service && table === "people") rows = rows.filter((r) => r.id === me);
    if (!service && table === "works") rows = rows.filter((r) => r.helper_id === me || (r.status === "ready" && r.moderation !== "rejected"));
    if (!service && table === "reviews") rows = rows.filter((r) => r.author_id === me);
    if (!service && table === "invoices") rows = rows.filter((r) => r.helper_id === me || r.client_id === me);
    const single = (req.headers.accept || "").includes("pgrst.object");
    if (req.method === "HEAD" || (req.headers.prefer || "").includes("count=exact")) {
      res.writeHead(200, { "content-range": `0-0/${rows.length}`, "access-control-allow-origin": "*", "access-control-expose-headers": "*", "content-type": "application/json" }); return res.end(req.method === "HEAD" ? "" : JSON.stringify(rows));
    }
    if (req.method === "GET") {
      if (single) return rows.length ? json(res, 200, rows[0]) : json(res, 406, { code: "PGRST116", message: "0 rows" });
      return json(res, 200, rows);
    }
    if (req.method === "POST") {
      const items = Array.isArray(data) ? data : [data];
      if (table === "payment_events" && items.some((it) => db.payment_events.some((e) => e.provider === it.provider && e.event_id === it.event_id))) return json(res, 409, { code: "23505", message: "duplicate" });
      const created = items.map((it) => ({ status: table === "works" ? "uploading" : "initial", ...(table === "works" ? { moderation: "unchecked", caption: null, storage_path: null, created_at: new Date().toISOString() } : {}), id: randomUUID(), created_at: new Date().toISOString(), ...it, ...(table === "reports" ? { reporter_id: me, decision: null } : {}) }));
      db[table].push(...created);
      return json(res, 201, single ? created[0] : created);
    }
    if (req.method === "DELETE") { db[table] = db[table].filter((x) => !rows.includes(x)); return json(res, 200, []); }
    if (req.method === "PATCH") { rows.forEach((r) => Object.assign(r, data)); return json(res, 200, single ? rows[0] : rows); }
    json(res, 405, {});
  });
}).listen(54321, () => console.log("mock2 on 54321"));
