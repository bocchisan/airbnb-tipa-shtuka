// Сценарий оплаты: помощник выставляет счёт, клиент платит тестовой картой, помощник видит заработок.
const { chromium } = require("playwright");
const out = process.argv[2];
const H = "00000000-0000-0000-0000-00000000000a", C = "00000000-0000-0000-0000-00000000000c";
const session = (id, phone) => "base64-" + Buffer.from(JSON.stringify({
  access_token: "tok-" + id, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
  refresh_token: "r", user: { id, phone, aud: "authenticated", role: "authenticated" },
})).toString("base64url");
const check = (c, m) => console.log((c ? "OK   " : "FAIL ") + m);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/wa\.me|whatsapp/, (r) => r.fulfill({ body: "whatsapp", contentType: "text/plain" }));
  const errors = [];
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  const login = (id, phone) => ctx.addCookies([{ name: "sb-localhost-auth-token", value: session(id, phone), domain: "localhost", path: "/" }]);
  globalThis.pg = page;
  const shot = (n) => page.screenshot({ path: `${out}/p-${n}.png` });

  // 1. Помощник: первый счёт → подключение выплат → шторка
  await login(H, "972501234567");
  await page.goto("http://localhost:3000/me/invoices");
  await page.getByText("Счетов пока нет").waitFor();
  await page.getByRole("button", { name: "Выставить счёт" }).click();
  await page.waitForURL(/\/dev\/payouts/);
  check(true, "первый счёт → подключение выплат");
  await shot("1-payouts");
  await page.getByRole("button", { name: "Подключить: документы на проверке" }).click();
  await page.waitForURL(/\/me\/invoices\?new=1/);
  await page.getByRole("dialog", { name: "Новый счёт" }).getByText("Новый счёт").waitFor();
  check(await page.getByText(/Платёжка проверяет ваши документы/).isVisible(), "плашка «документы на проверке»");
  const dlg = page.getByRole("dialog", { name: "Новый счёт" });
  await dlg.getByRole("button", { name: "Уборка" }).click();
  await dlg.getByPlaceholder("0").fill("15");
  check(await dlg.getByRole("button", { name: "Отправить в WhatsApp" }).isDisabled(), "меньше 20 ₪ — кнопка неактивна");
  await dlg.getByPlaceholder("0").fill("180");
  await shot("2-sheet");
  const [popup] = await Promise.all([page.waitForEvent("popup"), dlg.getByRole("button", { name: "Отправить в WhatsApp" }).click()]);
  await popup.waitForURL(/wa\.me/, { timeout: 5000 }).catch(() => {});
  const wa = decodeURIComponent(popup.url());
  const invId = /\/i\/([0-9a-f-]{36})/.exec(wa)?.[1];
  check(!!invId && wa.includes("180 ₪"), "WhatsApp со ссылкой на счёт: " + wa.slice(0, 110));
  await popup.close();
  await page.getByText("Ждут оплаты").waitFor();
  check(await page.getByRole("button", { name: "Напомнить" }).isVisible(), "счёт в «Ждут оплаты» с «Напомнить»");
  await shot("3-invoices");

  // 2. Помощник открывает свой счёт — оплатить нельзя
  await page.goto(`http://localhost:3000/i/${invId}`);
  await page.getByText(/Это ваш счёт/).waitFor({ timeout: 8000 }).then(async () => check(!(await page.getByRole("button", { name: /Оплатить/ }).count()), "свой счёт: кнопки оплаты нет"), () => check(false, "свой счёт оплатить нельзя"));

  // 3. Клиент: ссылка без входа
  await ctx.clearCookies();
  await page.goto(`http://localhost:3000/i/${invId}`);
  await page.getByText("180 ₪").first().waitFor();
  await shot("4-invoice");
  await page.getByRole("button", { name: "Оплатить 180 ₪" }).click();
  await page.getByText("Ваш телефон").waitFor();
  check(await page.getByText("Даниэль · 180 ₪").isVisible(), "без входа → телефон, сверху «Даниэль · 180 ₪»");

  // Клиент вошёл (вход по SMS проверен раньше), первый раз: имя, город, галочки
  await login(C, "972509999999");
  await page.goto(`http://localhost:3000/i/${invId}`);
  await page.getByRole("button", { name: "Оплатить 180 ₪" }).click();
  await page.getByText("Как вас зовут?").waitFor();
  check(true, "первая оплата → имя и город");
  await page.getByLabel("Имя").fill("Нина");
  await page.getByLabel("Город").fill("Ари");
  await page.getByRole("option", { name: "Ариэль" }).click();
  await page.getByText("Мне есть 18 лет").click();
  await page.getByText("Принимаю").click();
  await shot("5-profile");
  await page.getByRole("button", { name: "Продолжить" }).click();
  await page.waitForURL(/\/dev\/checkout\//);
  check(true, "→ форма карты платёжки");
  await page.getByLabel("Номер карты").fill("4000000000000002");
  await page.getByRole("button", { name: "Оплатить 180 ₪" }).click();
  await page.getByText(/Карта отклонена/).waitFor();
  check(true, "отклонённая карта: остаётся на форме, видит причину");
  await page.getByLabel("Номер карты").fill("4242 4242 4242 4242");
  await shot("6-card");
  await page.getByRole("button", { name: "Оплатить 180 ₪" }).click();
  await page.waitForURL(/\/i\/.*paid=1/);
  await page.getByText("Оплачено · 180 ₪").waitFor({ timeout: 10000 });
  check(true, "оплата прошла → «Оплачено · 180 ₪» (по сигналу от платёжки)");
  await shot("7-paid");
  await page.getByRole("link", { name: "Мои оплаты" }).click();
  await page.getByText("Уборка", { exact: false }).first().waitFor();
  check(await page.getByText("1 оплата").isVisible(), "«Мои оплаты»: Даниэль, 1 оплата");
  await shot("8-client-payments");

  // 4. Подделанный и повторный сигнал
  const bad = await page.request.post("http://localhost:3000/api/payments/webhook", { data: { event_id: "x", type: "sale-complete", ref: "test_x" }, headers: { "x-test-signature": "00" } });
  check(bad.status() === 401, "сигнал с чужой подписью отклонён: " + bad.status());

  // 5. Помощник видит оплату и заработок
  await login(H, "972501234567");
  await page.goto("http://localhost:3000/me/invoices");
  await page.getByText("Нина · 180 ₪").waitFor();
  check(true, "у помощника: «Нина · 180 ₪» в «Оплачены»");
  await page.goto("http://localhost:3000/me/earnings");
  await page.getByText("171 ₪").first().waitFor();
  check(await page.getByText("комиссия 9 ₪").isVisible(), "заработок: 171 ₪ и комиссия 9 ₪ (5%)");
  check(await page.getByText(/ждёт проверки документов/).isVisible(), "заработок: «ждёт проверки документов»");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Скачать отчёт за год" }).click()]);
  const csv = require("fs").readFileSync(await dl.path(), "utf8");
  check(csv.includes("Нина") && csv.includes(";\"Уборка\";180;9;171"), "отчёт за год: " + csv.split("\n")[1]);
  await shot("9-earnings");

  // 6. Оплаченный счёт по ссылке
  await ctx.clearCookies();
  await page.goto(`http://localhost:3000/i/${invId}`);
  await page.getByText("Счёт уже оплачен").waitFor({ timeout: 8000 }).then(() => check(true, "второй человек по ссылке: «Счёт уже оплачен»"), () => check(false, "второй человек по ссылке: «Счёт уже оплачен»"));
  console.log("ОШИБКИ НА СТРАНИЦАХ:", errors.length ? errors : "нет");
  await b.close();
})().catch(async (e) => { console.log("FAIL", e.message.split("\n").slice(0, 3).join(" / ")); await globalThis.pg.screenshot({ path: process.argv[2] + "/fail.png" }); process.exit(1); });
