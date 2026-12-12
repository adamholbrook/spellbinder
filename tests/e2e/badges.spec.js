// Badges and the "since you were last here" summary.
const { test, expect } = require("@playwright/test");
const { FakeSupabase, world, openApp, signIn, popoverOpen } = require("../helpers/world");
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

test("a signed-in refresh never replays badges you already have (the page doesn't judge you as a guest first)", async ({ page }) => {
  page.sb = new FakeSupabase();
  await world(page, { supabase: page.sb });
  await openApp(page, { items: [item(sfCard())], extra: { "spellbinder.flags": { binder: 1 } } });
  await signIn(page);
  await page.waitForFunction(() => badgesReady && BG && BG.binder);
  // An account that's always signed in has never earned anything as a guest on this browser.
  await page.evaluate(() => { localStorage.removeItem("spellbinder.badges.guest"); localStorage.removeItem("spellbinder.nopop"); });
  for (let i = 0; i < 3; i++) {
    await page.reload();
    await page.waitForFunction(() => user && badgesReady);
    await page.waitForTimeout(800);
    expect(await popoverOpen(page, "bdgPop"), `reload ${i + 1}`).toBe(false);
    expect(await page.evaluate(() => localStorage.getItem("spellbinder.badges.guest"))).toBeNull();
  }
});

test("badges earned on another device aren't wiped by this one saving its own list", async ({ page }) => {
  page.sb = new FakeSupabase();
  await world(page, { supabase: page.sb });
  await openApp(page, { items: [item(sfCard())] });
  await signIn(page);
  await page.waitForFunction(() => badgesReady && BG);
  await expect.poll(() => !!page.sb.T.games.find(r => r.id === "meta:badges")).toBe(true);
  // Meanwhile, another device saves a badge this browser hasn't seen.
  const row = page.sb.T.games.find(r => r.id === "meta:badges");
  row.data = { kind: "badges", earned: { ...row.data.earned, rules: 1700000000000 } };
  await page.evaluate(() => { flag("binder"); });
  await expect.poll(() => page.sb.T.games.find(r => r.id === "meta:badges").data.earned.binder).toBeTruthy();
  expect(page.sb.T.games.find(r => r.id === "meta:badges").data.earned.rules).toBe(1700000000000);
});

test("the Badges popup keeps Close in view while scrolling, and tapping the backdrop closes it", async ({ page }) => {
  await world(page);
  await openApp(page, { items: [item(sfCard())] });
  await page.setViewportSize({ width: 1280, height: 700 });
  await page.click("#badgeBtn");
  const dlg = page.locator("#badgeDlg");
  await dlg.evaluate(d => d.scrollTo(0, d.scrollHeight));
  const close = page.locator("#badgeDlg .dh [data-close]");
  await expect(close).toBeInViewport();                         // pinned header
  await page.mouse.click(8, 350);                                // the dimmed area beside the popup
  await expect(dlg).toBeHidden();
  await page.click("#badgeBtn");
  await dlg.locator(".bdg").first().click();                     // a tap inside doesn't close it
  await expect(dlg).toBeVisible();
});
