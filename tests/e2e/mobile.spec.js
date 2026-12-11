// Phone layout: nothing should scroll sideways, and the main screens should open.
const { test, expect } = require("@playwright/test");
const { FakeScryfall, world, openApp } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

const noSideScroll = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

test("main screens fit a phone without sideways scrolling", async ({ page }) => {
  const cards = Array.from({ length: 10 }, (_, i) => sfCard({ name: `A Rather Long Card Name ${i}`, set: "tst", num: i + 1, eur: i + 1 }));
  await world(page, { scryfall: new FakeScryfall({ cards, sets: [{ code: "tst", name: "Test Set", size: 10 }] }) });
  await openApp(page, { items: cards.map(c => item(c)) });
  expect(await noSideScroll(page)).toBe(true);
  for (const v of ["binder", "sets", "grid"]) { await page.selectOption("#view", v); expect(await noSideScroll(page)).toBe(true); }

  for (const [btn, dlg] of [["#deckBtn", "#deckDlg"], ["#playBtn", "#playDlg"], ["#badgeBtn", "#badgeDlg"]]) {
    await page.click(btn);
    await expect(page.locator(dlg)).toBeVisible();
    expect(await page.locator(dlg).evaluate(d => d.scrollWidth <= d.clientWidth + 1)).toBe(true);
    await page.locator(`${dlg} [data-close]`).click();
  }
  await page.locator("#grid .card").first().click();
  await expect(page.locator("#eArt")).toHaveClass(/zoomable/);
  expect(await page.locator("#eArt").evaluate(el => getComputedStyle(el, "::after").content)).toContain("Tap to enlarge"); // touch wording, not "Click"
});
