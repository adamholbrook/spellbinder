// Pack log: record what you paid and pulled; the cards go into your collection.
const { test, expect } = require("@playwright/test");
const { FakeScryfall, world, openApp } = require("../helpers/world");
const { sfCard } = require("../helpers/cards");

test("logging a pack adds the pulls and shows whether it paid for itself", async ({ page }) => {
  const set = Array.from({ length: 12 }, (_, i) => sfCard({ name: i === 3 ? "Jackpot Dragon" : `Pull ${i}`, set: "fdn", set_name: "Foundations", num: i + 1, eur: i === 3 ? 14 : 0.3 }));
  await world(page, { scryfall: new FakeScryfall({ cards: set, sets: [{ code: "fdn", name: "Foundations", size: 12, type: "core", released: "2024-11-15" }] }) });
  await openApp(page);
  await page.click("#addBtn");
  await page.click("#packBtn");
  await page.click("#pkNew");
  await page.fill("#pkSet", "Foundations");
  await page.dispatchEvent("#pkSet", "change");
  await expect(page.locator(".pkres button")).toHaveCount(12);
  await page.fill("#pkPaid", "4.50"); await page.dispatchEvent("#pkPaid", "change");
  await page.locator(".pkres button", { hasText: "Jackpot Dragon" }).click();
  await page.locator(".pkres button", { hasText: "Pull 0" }).click();
  await expect(page.locator(".pkform")).toContainText("+£9.80");
  await page.click("#pkSave");
  await expect(page.locator("#packView")).toContainText("Best pull: Jackpot Dragon");
  expect(await page.evaluate(() => own().map(i => i.card.name).sort())).toEqual(["Jackpot Dragon", "Pull 0"]);
});
