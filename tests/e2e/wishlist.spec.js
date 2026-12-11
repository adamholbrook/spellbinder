// Wishlist: target prices, keeping it out of collection value, and moving cards across.
const { test, expect } = require("@playwright/test");
const { world, openApp } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

test("wishlist cards are separate from the collection and flag when under target", async ({ page }) => {
  const owned = sfCard({ name: "Owned", eur: 2 }), wanted = sfCard({ name: "Wanted", eur: 3 });
  await world(page);
  await openApp(page, { items: [item(owned), item(wanted, { wish: true, target: 5 })] });
  await expect(page.locator("#total")).toHaveText("£2.00");
  await expect(page.locator("#grid .card")).toHaveCount(1);

  await page.selectOption("#mode", "wish");
  await expect(page.locator("#grid .card")).toHaveCount(1);
  await expect(page.locator("#grid .price")).toContainText("Below target £5.00");
});

test("moving a wishlist card into the collection starts tracking its value", async ({ page }) => {
  const wanted = sfCard({ name: "Wanted", eur: 3 });
  await world(page);
  await openApp(page, { items: [item(wanted, { wish: true, target: 1 })] });
  await page.selectOption("#mode", "wish");
  await page.locator("#grid .card").click();
  await page.click("#moveBtn");
  await page.selectOption("#mode", "own");
  await expect(page.locator("#total")).toHaveText("£3.00");
  expect(await page.evaluate(() => [S.items[0].wish, S.items[0].wasWish])).toEqual([undefined, true]);
});
