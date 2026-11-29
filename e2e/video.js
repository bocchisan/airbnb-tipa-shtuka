// Видео работ: загрузка, обложка, просмотр, отказ для видео длиннее минуты, удаление.
const { chromium } = require("playwright");
const [out, shortVideo, longVideo] = process.argv.slice(2);
const H = "00000000-0000-0000-0000-00000000000a";
const session = (id, phone) => "base64-" + Buffer.from(JSON.stringify({
  access_token: "tok-" + id, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
  refresh_token: "r", user: { id, phone, aud: "authenticated", role: "authenticated" },
})).toString("base64url");
const check = (c, m) => console.log((c ? "OK   " : "FAIL ") + m);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  // Сценарий проверяет русские тексты; сайт по умолчанию на иврите.
  const ru = () => ctx.addCookies([{ name: "lang", value: "ru", domain: "localhost", path: "/" }]);
  await ru();
  await ctx.addCookies([{ name: "sb-localhost-auth-token", value: session(H, "972501234567"), domain: "localhost", path: "/" }]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  globalThis.pg = page;

  await page.goto("http://localhost:3000/me/works");
  await page.getByRole("heading", { name: "Мои работы" }).waitFor();
  // Длинное видео отклоняется на телефоне, до загрузки
  await page.locator('input[type=file][multiple]').setInputFiles(longVideo);
  await page.getByText("Видео должно быть не длиннее минуты").waitFor();
  check(true, "видео 61 с отклонено ещё на телефоне");
  // Короткое — загружается и публикуется
  await page.locator('input[type=file][multiple]').setInputFiles(shortVideo);
  await page.getByText("▶ 0:05").waitFor({ timeout: 20000 });
  await page.getByRole("progressbar").waitFor({ state: "detached", timeout: 20000 });
  check(true, "видео 5 с загружено: плитка «▶ 0:05»");
  await page.getByLabel("Подпись").fill("Готовлю обед на два дня");
  await page.getByLabel("Подпись").blur();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/v-1-works.png` });

  // Сервер тоже не даёт обойти лимит
  const api = await page.request.post("http://localhost:3000/api/works/video", { data: { duration: 90 } });
  check(api.status() === 422, "сервер отклоняет видео 90 с: " + api.status());

  await page.goto(`http://localhost:3000/h/${H}`);
  await page.getByRole("link", { name: /Смотреть видео/ }).click();
  await page.waitForURL(/\/video\//);
  await page.locator("video").waitFor();
  await page.waitForFunction(() => { const v = document.querySelector("video"); return v && v.currentTime > 0.5; }, null, { timeout: 15000 });
  check(true, "плеер: видео играет");
  check(await page.getByText("Готовлю обед на два дня").isVisible(), "плеер: подпись и имя помощника");
  await page.screenshot({ path: `${out}/v-2-player.png` });
  await page.getByRole("button", { name: "Включить звук" }).click();
  check(await page.evaluate(() => !document.querySelector("video").muted), "кнопка звука включает звук");

  await page.goto(`http://localhost:3000/h/${H}/works`);
  await page.getByText("0:05").waitFor();
  check(true, "все работы: видео с длительностью");
  await page.screenshot({ path: `${out}/v-3-gallery.png` });

  await page.goto("http://localhost:3000/me/works");
  await page.getByText("▶ 0:05").waitFor();
  await page.getByRole("button", { name: "Удалить" }).click();
  await page.getByText("▶ 0:05").waitFor({ state: "detached" });
  const left = await page.request.post("http://localhost:54321/storage/v1/object/list/videos", { data: { prefix: H, search: "" }, headers: { authorization: "Bearer service" } });
  check((await left.json()).length === 0, "удаление стирает видео и обложку из хранилища");
  console.log("ОШИБКИ НА СТРАНИЦАХ:", errors.length ? errors : "нет");
  await b.close();
})().catch(async (e) => { console.log("FAIL", e.message.split("\n").slice(0, 3).join(" / ")); await globalThis.pg?.screenshot({ path: out + "/fail.png" }); process.exit(1); });
