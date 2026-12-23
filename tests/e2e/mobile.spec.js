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

  for (const [btn, dlg] of [["#deckBtn", "#deckDlg"], ["#playBtn", "#playDlg"], ["#logBtn", "#playDlg"], ["#badgeBtn", "#badgeDlg"]]) {
    await page.click(btn);
    await expect(page.locator(dlg)).toBeVisible();
    expect(await page.locator(dlg).evaluate(d => d.scrollWidth <= d.clientWidth + 1)).toBe(true);
    await page.locator(`${dlg} [data-close]`).click();
  }
  await page.locator("#grid .card").first().click();
  await expect(page.locator("#eArt")).toHaveClass(/zoomable/);
  expect(await page.locator("#eArt").evaluate(el => getComputedStyle(el, "::after").content)).toContain("Tap to enlarge"); // touch wording, not "Click"
});

test("typing doesn't make the phone zoom in, and taps don't wait for a double-tap", async ({ page }) => {
  await world(page);
  await openApp(page, { items: [item(sfCard())] });
  // iOS Safari zooms into any focused text box under 16px.
  const small = await page.evaluate(() => [...document.querySelectorAll("input:not([type=checkbox]):not([type=radio]):not([type=range]),select,textarea")]
    .filter(el => parseFloat(getComputedStyle(el).fontSize) < 16).map(el => el.id || el.outerHTML.slice(0, 60)));
  expect(small).toEqual([]);
  const slow = await page.evaluate(() => [...document.querySelectorAll("button")].filter(b => getComputedStyle(b).touchAction !== "manipulation").map(b => b.id || b.textContent));
  expect(slow).toEqual([]);
});

test("dragging a finger across the enlarged card tilts it, letting go settles it, and only a tap closes it", async ({ page }) => {
  await world(page);
  await openApp(page, { items: [item(sfCard())] });
  await page.locator("#grid .card").first().click();
  await page.locator("#eArt").click();
  const card = page.locator("#zImg .zwrap");
  await expect(card).toBeVisible();
  const b = await card.boundingBox(), cx = b.x + b.width / 2, cy = b.y + b.height / 2;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });

  await touch("touchStart", cx, cy);
  for (let i = 1; i <= 6; i++) await touch("touchMove", cx + i * 15, cy - i * 20);
  await expect.poll(() => card.evaluate(el => el.style.transform)).toContain("rotateY"); // follows the finger
  await touch("touchEnd");
  await expect.poll(() => card.evaluate(el => el.style.transform)).toBe(""); // never stuck mid-tilt
  await page.waitForTimeout(400);
  await expect(page.locator("#zoomDlg")).toBeVisible(); // a drag isn't a tap

  await page.touchscreen.tap(cx, cy);
  await expect(page.locator("#zoomDlg")).toBeHidden();
  await page.waitForTimeout(400);
  await expect(page.locator("#zoomDlg")).toBeHidden(); // and stays shut: the follow-up click mustn't reopen it from the art below
});

test("opening a screen doesn't leave a focus ring on its first button, tab rings sit inside the pill, and long set names wrap", async ({ page }) => {
  const c = sfCard({ name: "Bothersome Quasit", set: "clb" }); c.set_name = "Commander Legends: Battle for Baldur's Gate";
  await world(page, { scryfall: new FakeScryfall({ cards: [c], sets: [{ code: "clb", name: "Commander Legends: Battle for Baldur's Gate", size: 361 }] }) });
  await openApp(page, { items: [item(c)] });
  await page.click("#playBtn");
  expect(await page.evaluate(() => document.activeElement.id)).toBe("playDlg"); // the dialog, not the Life counter tab
  await page.keyboard.press("Tab"); // a keyboard user still gets a ring, drawn inside the pill
  expect(await page.evaluate(() => [document.activeElement.dataset.pt, getComputedStyle(document.activeElement).outlineOffset])).toEqual(["life", "-2px"]);
  await page.locator("#playDlg [data-close]").click();

  await page.locator("#grid .card").first().click();
  await page.locator("#eArt").click();
  const link = page.locator("#zSet");
  await expect(link).toBeVisible();
  expect(await link.evaluate(b => b.scrollWidth <= b.clientWidth + 1)).toBe(true); // nothing clipped
  await expect(link).toContainText("Baldur's Gate");
});

test("deck curve on a phone: one row per mana value, and tapping a card opens a panel with − / +", async ({ page }) => {
  const peg = sfCard({ name: "Budget Pegasus", colors: ["W"], type: "Creature — Pegasus", cmc: 3, eur: 0.2 });
  await world(page, { scryfall: new FakeScryfall({ cards: [peg] }) });
  await openApp(page, { items: [item(sfCard({ name: "Angel 0", colors: ["W"], type: "Creature — Angel", cmc: 2 }), { qty: 2 })] });
  await page.click("#deckBtn"); await page.click('[data-pc="W"]'); await page.click("#dkGo");
  await page.click('.dfill [data-src="any"]'); await page.click("[data-fill]");
  await page.click('[data-dview="curve"]');
  expect(await page.locator(".cvwrap").evaluate(w => getComputedStyle(w).flexDirection)).toBe("column"); // rows, not 7 columns
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await page.locator('[data-cv="Budget Pegasus"]').click();
  const sheet = page.locator(".cvsheet");
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText("you own 0 · need 2");
  await sheet.locator('[data-d="1"]').click();
  await expect(page.locator(".cvsheet")).toContainText("3 in deck");
});

test("adding to a deck on a phone doesn't pop the keyboard open, but keeps it if you were typing", async ({ page }) => {
  await world(page);
  await openApp(page, { items: [item(sfCard({ name: "Angel 0", type: "Creature — Angel" }), { qty: 4 })] });
  await page.click("#deckBtn");
  await page.click("#dkBlank");
  await page.fill("#dkFind", "angel");
  await page.evaluate(() => { document.activeElement.blur(); document.querySelector("#dkPick [data-da]").click(); });
  await expect(page.locator("#dkFind")).not.toBeFocused();
  await page.evaluate(() => { document.querySelector("#dkFind").focus(); document.querySelector("#dkPick [data-dq]").click(); });
  await expect(page.locator("#dkFind")).toBeFocused();
  await expect(page.locator(".enterhint")).toBeHidden();
});
