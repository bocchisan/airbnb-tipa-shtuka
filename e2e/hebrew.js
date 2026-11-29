// Иврит: язык по умолчанию, зеркальная вёрстка, переключение на русский и обратно.
const { chromium } = require("playwright");
const out = process.argv[2];
const H = "00000000-0000-0000-0000-00000000000a";
const check = (c, m) => console.log((c ? "OK   " : "FAIL ") + m);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: "he-IL" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  globalThis.pg = page;

  await page.goto("http://localhost:3000/");
  check(await page.evaluate(() => document.documentElement.dir === "rtl" && document.documentElement.lang === "he"), "по умолчанию иврит и dir=rtl");
  await page.getByText("להצטרף כעוזר/ת").waitFor();
  check(await page.getByRole("button", { name: "ניקיון" }).isVisible(), "фильтры на иврите");
  await page.getByText("עוזר/ת חדש/ה").waitFor().then(() => check(true, "список помощников: «עוזר/ת חדש/ה», «עוזר/ת אחד/ת»"), () => check(false, "список помощников на иврите"));
  check(await page.getByText("עוזר/ת אחד/ת").isVisible(), "счётчик найденных на иврите");
  await page.screenshot({ path: `${out}/he-1-search.png` });

  await page.goto(`http://localhost:3000/h/${H}`);
  await page.getByRole("link", { name: "לכתוב בוואטסאפ" }).waitFor();
  check(await page.getByText("אריאל").first().isVisible(), "город на иврите");
  check(await page.getByText("החל מ־120 ₪").isVisible(), "цена «от» на иврите");
  const wa = decodeURIComponent(await page.getByRole("link", { name: "לכתוב בוואטסאפ" }).getAttribute("href"));
  check(wa.includes("שלום Даниэль!"), "первая фраза WhatsApp на иврите");
  // Кнопка «назад» стоит справа (в начале строки на иврите)
  const back = await page.getByRole("link", { name: "חזרה" }).boundingBox();
  check(back.x > 300, "кнопка «назад» справа: x=" + Math.round(back.x));
  await page.screenshot({ path: `${out}/he-2-profile.png` });

  await page.goto("http://localhost:3000/login");
  await page.getByText("מספר הטלפון שלך").waitFor();
  check(await page.getByLabel("טלפון").evaluate((el) => el.getAttribute("dir") === "ltr"), "номер телефона вводится слева направо");
  await page.screenshot({ path: `${out}/he-3-login.png` });

  // Переключение на русский и обратно
  await page.goto("http://localhost:3000/");
  await page.getByRole("button", { name: "Русский" }).click();
  await page.getByText("Стать помощником").waitFor();
  check(await page.evaluate(() => document.documentElement.dir === "ltr" && document.documentElement.lang === "ru"), "переключение на русский: dir=ltr");
  await page.getByRole("button", { name: "עברית" }).click();
  await page.getByText("להצטרף כעוזר/ת").waitFor();
  check(true, "и обратно на иврит");

  console.log("ОШИБКИ НА СТРАНИЦАХ:", errors.length ? errors : "нет");
  await b.close();
})().catch(async (e) => { console.log("FAIL", e.message.split("\n").slice(0, 3).join(" / ")); await globalThis.pg?.screenshot({ path: out + "/fail.png" }); process.exit(1); });
