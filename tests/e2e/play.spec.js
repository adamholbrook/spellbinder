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
});

test("full-screen views scroll at the window's edge, like the main page, with the content still centred", async ({ page }) => {
  await world(page);
  await openApp(page);
  for (const [btn, view] of [["#playBtn", "#logView"], ["#deckBtn", "#deckView"]]) {
    await page.click(btn);
    if (btn === "#playBtn") await page.click('[data-pt="log"]');
    const m = await page.locator(view).evaluate(v => { const r = v.getBoundingClientRect(), c = [...v.children].find(e => e.getBoundingClientRect().width > 0).getBoundingClientRect(); return { right: r.right, vw: document.documentElement.clientWidth, gapL: c.left, gapR: innerWidth - c.right }; });
    expect(m.right, view).toBe(m.vw);                       // the scrollbar sits at the window edge
    expect(Math.abs(m.gapL - m.gapR), view).toBeLessThan(24); // content stays centred
    await page.keyboard.press("Escape");
  }
});
