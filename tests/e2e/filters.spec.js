// Filtering the collection, and the value breakdown panel.
const { test, expect } = require("@playwright/test");
const { world, openApp } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

test("choosing a tag shows only cards with that tag (regression)", async ({ page }) => {
  await world(page);
  await openApp(page, { items: [item(sfCard({ name: "In Deck" }), { tags: ["Backup Beatdown"] }), item(sfCard({ name: "Loose Card" })), item(sfCard({ name: "Trade Bait" }), { tags: ["trade binder"] })] });
  await expect(page.locator("#grid .card")).toHaveCount(3);
  await page.selectOption("#tagSel", "Backup Beatdown");
  await expect(page.locator("#grid .card")).toHaveCount(1);
  await expect(page.locator("#grid .card .nm")).toHaveText("In Deck");
  await page.selectOption("#tagSel", "");
  await expect(page.locator("#grid .card")).toHaveCount(3);
});

test("long set names in the value breakdown are shortened, not pushed out of the panel (regression)", async ({ page }) => {
  await world(page);
  const names = ["Commander Legends: Battle for Baldur's Gate", "Warhammer 40,000 Commander", "Ikoria: Lair of Behemoths"];
  await openApp(page, { items: names.map((n, i) => item(sfCard({ set: `s${i}`, set_name: n, eur: 50 - i }))) });
  await page.click('[data-b="set"]');
  const overflow = await page.locator("#ring .legend > div").evaluateAll(rows => rows.map(r => {
    const panel = r.closest(".panel2").getBoundingClientRect();
    return [...r.children].some(c => c.getBoundingClientRect().right > panel.right + 1);
  }));
  expect(overflow).toEqual([false, false, false]);
  await expect(page.locator("#ring .legend .pc").first()).toBeVisible();
});
