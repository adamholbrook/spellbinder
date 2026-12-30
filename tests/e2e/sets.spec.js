// Set view and the set browser.
const { test, expect } = require("@playwright/test");
const { FakeScryfall, world, openApp } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

const setCards = Array.from({ length: 6 }, (_, i) => sfCard({ name: `GN ${i + 1}`, set: "gnt", set_name: "Game Night", num: i + 1, eur: i + 1, rarity: i === 5 ? "mythic" : "common" }));
const sets = [{ code: "gnt", name: "Game Night", size: 6, released: "2018-11-16" }, { code: "nau", name: "Nauctis", size: 0, released: "2099-02-20" }];

test.beforeEach(async ({ page }) => {
  await world(page, { scryfall: new FakeScryfall({ cards: setCards, sets }) });
  await openApp(page, { items: [item(setCards[0], { qty: 2 }), item(setCards[1])] });
});

test("Set view shows completion, and upcoming sets are browsable", async ({ page }) => {
  await page.selectOption("#view", "sets");
  await expect(page.locator('.srow[data-code="gnt"]')).toContainText("33%");
  await expect(page.locator('.srow[data-code="gnt"]')).toContainText("2 / 6");
  await page.click('[data-s="all"]');
  await expect(page.locator('.srow[data-code="nau"]')).toContainText("Upcoming · out 20 Feb 2099");
  await page.click('.srow[data-code="nau"]');
  await expect(page.locator("#setDlg")).toBeVisible();
  await expect(page.locator("#sdName")).toHaveText("Nauctis");
});

test("the set browser marks what you own and sorts by value", async ({ page }) => {
  await page.evaluate(() => openSet("gnt", "Game Night"));
  await expect(page.locator(".sgrid button")).toHaveCount(6);
  await expect(page.locator("#sdCount")).toContainText("You have 2 of 6 printings");
  await expect(page.locator(".sgrid .have .own").first()).toHaveText("×2");

  await page.selectOption("#sdSort", "hi");
  await expect(page.locator(".sgrid .nm").first()).toHaveText("GN 6");
  await page.click('[data-sh="miss"]');
  await expect(page.locator(".sgrid button")).toHaveCount(4);
});

test("a set you own nothing from shows its size, not an empty bar", async ({ page }) => {
  await page.selectOption("#view", "sets"); await expect(page.locator('.srow[data-code="gnt"]')).toBeVisible();
  await page.evaluate(() => { SETS.push({ ...SETS[0], code: "big", name: "Star Trek", size: 587, rel: "2021-01-01" }); });
  await page.click('[data-s="all"]');
  const row = page.locator('.srow[data-code="big"]');
  await expect(row.locator(".ct")).toHaveText("587 cards");
  await expect(row.locator(".pc")).toHaveText(""); await expect(row.locator(".track")).toHaveCount(0);
  await page.click('[data-s="mine"]');
  await expect(page.locator('.srow[data-code="gnt"] .track')).toHaveCount(1); // one you've started still has its bar
});

test("a big set on a wide screen fills in as you scroll, and again when the window changes size", async ({ page }) => {
  const cards = Array.from({ length: 300 }, (_, i) => sfCard({ name: "Moogle " + i, set: "fin", set_name: "Final Fantasy", num: i + 1 }));
  await world(page, { scryfall: new FakeScryfall({ cards, sets: [{ code: "fin", name: "Final Fantasy", size: 300 }] }) }); await openApp(page, { items: [item(cards[0])] });
  await page.evaluate(() => openSet("fin", "Final Fantasy")); await expect(page.locator("#sdCount")).toContainText("of 300 printings"); await expect(page.locator(".sgrid button").first()).toContainText("Moogle 0");
  for (const w of [1280, 900]) {
    await page.setViewportSize({ width: w, height: 800 }); await page.locator("#setView").evaluate(e => (e.scrollTop = 0)); await page.waitForTimeout(100); const seen = new Set();
    for (let y = 0; y < (await page.locator("#setView").evaluate(e => e.scrollHeight)); y += 500) { await page.locator("#setView").evaluate((e, y) => (e.scrollTop = y), y); await page.waitForTimeout(35); (await page.locator(".sgrid .nm").allTextContents()).forEach(n => seen.add(n)); }
    expect(seen.size).toBe(300);
  }
});

for (const w of [390, 1280]) test(`in a set, whole names show and every row lines up (${w}px)`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 844 });
  const cards = ["Kuja, Genome Sorcerer // Trance Kuja, Fate Defied", "Cloud, Midgar Mercenary", "Opt", "A Very Long Name That Really Does Go On For Quite A While", "Bahamut", "Chocobo"].map((name, i) =>
    sfCard({ name, set: "fin", set_name: "Final Fantasy", num: i + 1, ...(i % 2 ? {} : { frame_effects: ["extendedart", "inverted"], border_color: "borderless", finishes: ["foil"] }) }));
  await world(page, { scryfall: new FakeScryfall({ cards, sets: [{ code: "fin", name: "Final Fantasy", size: 6 }] }) }); await openApp(page, { items: [item(setCards[0])] });
  await page.evaluate(() => openSet("fin", "Final Fantasy")); await expect(page.locator(".sgrid button")).toHaveCount(6);
  const r = await page.evaluate(() => [...document.querySelectorAll(".sgrid button")].map(b => { const t = s => Math.round(b.querySelector(s).getBoundingClientRect().top), n = b.querySelector(".nm"); return { art: t(".art"), nm: t(".nm"), meta: t(".meta"), cut: n.scrollWidth > n.clientWidth || n.scrollHeight > n.clientHeight + 1 }; }));
  expect(r.some(x => x.cut)).toBe(false); const rows = Object.values(Object.groupBy(r, x => x.art)); expect(rows.length).toBe(w < 640 ? 3 : 1);
  for (const row of rows) { expect(new Set(row.map(x => x.nm)).size).toBe(1); for (const x of row) expect(x.meta).toBeGreaterThan(x.nm); }
});
