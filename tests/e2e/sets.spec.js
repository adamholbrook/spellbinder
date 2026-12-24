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
