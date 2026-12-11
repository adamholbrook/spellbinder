// Badges and the "since you were last here" summary.
const { test, expect } = require("@playwright/test");
const { world, openApp, popoverOpen } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

test("earning a badge plays the unlock, and it never replays after a reload", async ({ page }) => {
  await world(page);
  await openApp(page, { items: [item(sfCard())], badgePops: true });
  await expect.poll(() => popoverOpen(page, "bdgPop")).toBe(true);
  await expect(page.locator("#bdgPop")).toContainText("Bronze badge unlocked");
  await expect(page.locator("#bdgPop")).toContainText("First pull");
  await page.click("#bdgPop");
  await page.reload();
  await page.waitForTimeout(1500);
  expect(await popoverOpen(page, "bdgPop")).toBe(false);
});

test("the Badges screen shows progress, tiers and keeps secrets secret", async ({ page }) => {
  await world(page);
  await openApp(page, { items: [item(sfCard(), { qty: 9 })] });
  await page.waitForFunction(() => badgesReady);
  await page.click("#badgeBtn");
  await expect(page.locator("#bdgCount")).toContainText("unlocked");
  await expect(page.locator(".bdg", { hasText: "Starter kit" }).first()).toContainText("9 / 10");
  await expect(page.locator(".tchip")).toHaveCount(4);
  await expect(page.locator(".bdg.sec").first()).toContainText("Secret badge");
});

test("coming back later shows what changed since your last visit", async ({ page }) => {
  const c = sfCard({ name: "Riser", eur: 4 });
  const it = item(c, { id: "r1" });
  await world(page);
  await openApp(page, { items: [it], extra: { "spellbinder.since.guest": { at: Date.now() - 2 * 864e5, total: 2, vals: { r1: 2 }, hits: [], fr: {}, nb: 0 } } });
  await expect(page.locator("#since")).toBeVisible();
  await expect(page.locator("#since")).toContainText("Your collection is up £2.00");
  await expect(page.locator("#since")).toContainText("Riser ▲ £2.00 (+100%)");
});
