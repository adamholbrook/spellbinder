// Phone layout: nothing should scroll sideways, and the main screens should open.
const { test, expect } = require("@playwright/test");
const { AxeBuilder } = require("@axe-core/playwright");
const { FakeScryfall, FakeSupabase, world, openApp, signIn } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

const noSideScroll = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

test("main screens fit a phone without sideways scrolling", async ({ page }) => {
  const cards = Array.from({ length: 10 }, (_, i) => sfCard({ name: `A Rather Long Card Name ${i}`, set: "tst", num: i + 1, eur: i + 1 }));
  await world(page, { scryfall: new FakeScryfall({ cards, sets: [{ code: "tst", name: "Test Set", size: 10 }] }) });
  await openApp(page, { items: cards.map(c => item(c)) });
  expect(await noSideScroll(page)).toBe(true);
  for (const v of ["binder", "sets", "wish", "grid"]) { await page.click(`[data-vc="${v}"]`); expect(await noSideScroll(page)).toBe(true); }

  for (const [btn, dlg] of [["#deckBtn", "#deckDlg"], ["#playBtn", "#playDlg"], ["#logBtn", "#playDlg"], ["#badgeBtn", "#badgeDlg"]]) {
    await page.click(btn);
    await expect(page.locator(dlg)).toBeVisible();
    expect(await page.locator(dlg).evaluate(d => d.scrollWidth <= d.clientWidth + 1)).toBe(true);
    if (await page.locator(`${dlg} [data-close]`).isVisible()) await page.locator(`${dlg} [data-close]`).click(); else await page.click("#cardsBtn");
    await expect(page.locator(dlg)).toBeHidden();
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

test("nothing on the computer's main screen is missing on a phone: every button, number and panel can be reached", async ({ page }) => {
  const cs = Array.from({ length: 6 }, (_, i) => sfCard({ name: `Card ${i}`, eur: i + 1 }));
  await world(page, { supabase: new FakeSupabase({ profiles: [{ user_id: "u-me", name: "Adam" }], cards: cs.map(c => item(c, { tags: ["deck"], base: { eur: "0.5" } })).map(i => ({ user_id: "u-me", id: i.id, data: i })) }), scryfall: new FakeScryfall({ cards: cs, sets: [{ code: "tst", name: "Test Set", size: 10 }] }) });
  await openApp(page); await signIn(page);
  await page.waitForFunction(() => badgesReady && own().length);
  const seen = () => page.evaluate(() => [...document.querySelectorAll(".wrap [id], .wrap button, .wrap select, .wrap input, .wrap a, .wrap h2")].filter(e => e.checkVisibility() && e.getBoundingClientRect().width).map(e => e.id || e.getAttribute("data-r") || e.getAttribute("data-b") || e.textContent.trim()));
  const phone = page.viewportSize();
  await page.setViewportSize({ width: 1280, height: 900 });
  const full = new Set();
  for (const v of ["binder", "sets", "grid"]) { await page.selectOption("#view", v); (await seen()).forEach(x => full.add(x)); }
  await page.selectOption("#mode", "wish"); (await seen()).forEach(x => full.add(x)); await page.selectOption("#mode", "own");
  expect(full.size).toBeGreaterThan(45);

  await page.setViewportSize(phone);
  const got = new Set(), look = async () => (await seen()).forEach(x => got.add(x));
  await look();
  for (const p of ["value", "movers", "says"]) { await page.click(`[data-pane="${p}"]`); await look(); }
  await page.click("#fltBtn"); await look();
  for (const v of ["binder", "sets", "wish", "grid"]) { await page.click(`[data-vc="${v}"]`); await look(); }
  const swapped = new Set(["mode", "view"]); // these two menus became the Cards / Binder / Sets / Wishlist buttons, tried just above
  expect([...full].filter(x => !got.has(x) && !swapped.has(x))).toEqual([]);
});

test("tabs move straight between screens, say where you are, and an unsaved deck is still there when you come back", async ({ page }) => {
  const c = sfCard({ name: "Typhoid Rats", colors: ["B"] });
  await world(page, { scryfall: new FakeScryfall({ cards: [c] }) });
  await openApp(page, { items: [item(c, { qty: 4 })], extra: { "spellbinder.decks": [{ id: "deck:1", kind: "deck", name: "Mono Black", cols: ["B"], size: 60, lands: { B: 24 }, cards: [{ name: c.name, cid: c.id, n: 4 }], side: [], updated: 1 }] } });
  const on = page.locator("#tabs [aria-current]");
  await expect(on).toHaveText("Cards");
  await page.click("#deckBtn"); await expect(on).toHaveText("Decks");
  await page.click("[data-open]");
  await page.click('[data-dl="B"][data-d="-1"]');
  await page.click("#logBtn"); await expect(on).toHaveText("Game log");
  await expect(page.locator("#deckDlg")).toBeHidden();
  await page.click("#deckBtn");
  await expect(page.locator("#dkState")).toContainText("unsaved changes");
  expect(await page.evaluate(() => DK.lands.B)).toBe(23);
  await page.click("#dkReset");
  await page.click("#deckBtn"); // tapping the tab you're on goes up to all your decks
  await expect(page.locator(".dcard", { hasText: "Mono Black" })).toBeVisible();
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
  expect(axe.violations.map(v => [v.id, v.nodes[0].html])).toEqual([]);
  await page.keyboard.press("Escape"); await expect(on).toHaveText("Cards");
  // a game gets the whole screen: no tabs under your thumb, and Close to leave
  await page.click("#playBtn");
  await expect(page.locator("#tabs")).toBeHidden();
  await page.click("#playDlg [data-close]");
  await expect(page.locator("#tabs")).toBeVisible();
  await page.locator("#grid .card").first().click(); // and the page behind is usable again
  await expect(page.locator("#editDlg")).toBeVisible();
});
