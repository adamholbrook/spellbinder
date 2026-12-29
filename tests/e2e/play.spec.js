// Life counter and game log.
const { test, expect } = require("@playwright/test");
const { world, openApp } = require("../helpers/world");

test("life counter tracks life and poison, then hands the result to the game log", async ({ page }) => {
  await world(page);
  await openApp(page);
  await page.click("#playBtn");
  await page.click('[data-pt="life"]');
  const p2 = page.locator('.lp[data-i="1"]');
  await p2.locator(".tap.m").click(); await p2.locator(".tap.m").click(); await p2.locator('[data-d="-5"]').click();
  await expect(p2.locator(".n")).toContainText("13");
  await p2.locator("[data-po]").click();
  await expect(p2.locator("[data-po]")).toHaveText("☠ 1");

  await page.click("#lEnd");
  await page.click('[data-win="0"]');
  await expect(page.locator("#gForm")).toBeVisible();
  await expect(page.locator('#gForm [name=gWon]:checked')).toHaveValue("0");
  await page.fill('#gForm .deck[data-i="0"]', "Angels");
  await page.click("#gForm .primary");
  await expect(page.locator(".gboard")).toContainText("1–0");
  await expect(page.locator(".gboard")).toContainText("Angels");
  await page.click("#logBack"); // straight back for the next game
  await expect(page.locator("#lifeView")).toBeVisible();
});

test("the game log opens from the main page as its own screen, and Play goes back to where you were in Play", async ({ page }) => {
  await world(page);
  await openApp(page);
  await page.click("#logBtn");
  await expect(page.locator("#playDlg h2:visible")).toHaveText("Game log");
  await expect(page.locator("#playTabs")).toBeHidden();
  await expect(page.locator("#logBack")).toBeHidden(); // nothing to go back to
  await page.keyboard.press("Escape");
  await expect(page.locator("#playDlg")).toBeHidden();
  await page.click("#playBtn");
  await expect(page.locator("#playTabs button")).toHaveText(["Life counter", "Combat simulator", "Keywords"]);
  await expect(page.locator("#lifeView")).toBeVisible();
});

test("full-screen views scroll at the window's edge, like the main page, with the content still centred", async ({ page }) => {
  await world(page);
  await openApp(page);
  for (const [btn, view] of [["#logBtn", "#logView"], ["#deckBtn", "#deckView"]]) {
    await page.click(btn);
    const m = await page.locator(view).evaluate(v => { const r = v.getBoundingClientRect(), c = [...v.children].find(e => e.getBoundingClientRect().width > 0).getBoundingClientRect(); return { right: r.right, vw: document.documentElement.clientWidth, gapL: c.left, gapR: innerWidth - c.right }; });
    expect(m.right, view).toBe(m.vw);                       // the scrollbar sits at the window edge
    expect(Math.abs(m.gapL - m.gapR), view).toBeLessThan(24); // content stays centred
    await page.keyboard.press("Escape");
  }
});

test("on a computer the game log's five panels fill two rows with no holes or overlaps", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await world(page);
  const g = (i, mine, theirs, won) => ({ id: "g" + i, date: "2026-12-1" + i, format: "Casual", note: "", players: [{ name: "You", uid: "", deck: mine, won }, { name: "Chris", uid: "", deck: theirs, won: !won }] });
  await openApp(page, { extra: { "spellbinder.games": [g(1, "Mono Blue", "Mono Red", true), g(2, "Mono Black", "Mono Red", false), g(3, "Mono Blue", "Mono Green", true)] } });
  await page.click("#logBtn");
  const b = await page.locator(".gcard").evaluateAll(l => l.map(e => { const r = e.getBoundingClientRect(); return { x: r.left, r: r.right, y: r.top, b: r.bottom }; }));
  expect(b).toHaveLength(5);
  b.forEach((p, i) => b.slice(i + 1).forEach(q => expect(Math.min(p.r, q.r) - Math.max(p.x, q.x) > 1 && Math.min(p.b, q.b) - Math.max(p.y, q.y) > 1).toBe(false)));
  expect(new Set(b.map(p => Math.round(p.x))).size).toBe(3);
  const ends = [...new Set(b.map(p => Math.round(p.x)))].map(x => Math.round(Math.max(...b.filter(p => Math.round(p.x) === x).map(p => p.b))));
  expect(Math.max(...ends) - Math.min(...ends), "all three columns end level").toBeLessThanOrEqual(1);
});
