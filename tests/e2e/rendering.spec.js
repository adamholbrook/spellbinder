// Regression: price refreshes used to rebuild every tile, so card images blinked while scrolling.
const { test, expect } = require("@playwright/test");
const { world, openApp } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

test("updating prices keeps the existing card images instead of reloading them", async ({ page }) => {
  await world(page);
  await openApp(page, { items: Array.from({ length: 6 }, (_, i) => item(sfCard({ name: `Card ${i}`, eur: i + 1 }))) });
  await page.evaluate(() => { window.imgs = [...document.querySelectorAll("#grid img")]; });
  await page.evaluate(() => { S.items.forEach(i => (i.card.prices = { eur: "9.99" })); render(); });
  expect(await page.evaluate(() => window.imgs.every(i => i.isConnected && i.closest("#grid")))).toBe(true);
  expect(await page.evaluate(() => document.querySelectorAll("#grid > .card").length)).toBe(6); // no stale duplicates
  await expect(page.locator("#grid .price").first()).toContainText("£9.99");
});
