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
  await page.waitForFunction(() => badgesReady && own().length && !$("badgeBtn").classList.contains("nobdg")); // the count is there once a badge is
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
  const swapped = new Set(["mode", "view", "packsBtn"]); // these two menus became the Cards / Binder / Sets / Wishlist buttons, tried just above; Packs moved up beside the badges
  await expect(page.locator("#packsTop")).toBeVisible();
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

/* A 100-card deck and plenty of others, on a phone with a notch and a home bar */
async function bigDecks(page) {
  const cs = Array.from({ length: 40 }, (_, i) => sfCard({ name: `Kraken of the Very Long Name ${i}`, colors: ["U"], cmc: 1 + (i % 6) }));
  const d = (id, cards) => ({ id: "deck:" + id, kind: "deck", name: "Deck " + id, cols: ["U"], size: 60, lands: { U: 24 }, cards: cards.map(c => ({ name: c.name, cid: c.id, n: 1 })), side: [], updated: id });
  await world(page, { scryfall: new FakeScryfall({ cards: cs }) });
  await openApp(page, { items: cs.map(c => item(c)), extra: { "spellbinder.deckView": "curve", "spellbinder.decks": Array.from({ length: 9 }, (_, i) => d(i + 1, cs)),
    "spellbinder.games": Array.from({ length: 6 }, (_, i) => ({ id: "g" + i, date: "2026-12-1" + i, format: "Casual", note: "", players: [{ name: "You", uid: "", deck: "", won: true }, { name: "Chris", uid: "", deck: "", won: false }] })) } });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 59, topMax: 59, bottom: 34, bottomMax: 34, left: 0, right: 0 } });
}

test("every tab's last row can be scrolled clear of the tab bar", async ({ page }) => {
  await bigDecks(page);
  const bar = async () => (await page.locator("#tabs").boundingBox()).y;
  for (const [btn, view, last] of [["#deckBtn", "#deckView", ".dcard >> nth=-1"], ["#logBtn", "#logView", ".vgame >> nth=-1"]]) {
    await page.click(btn);
    await page.locator(view).evaluate(v => (v.scrollTop = v.scrollHeight));
    const b = await page.locator(`${view} ${last}`).boundingBox(), dlg = await page.locator("dialog.tabbed[open]").boundingBox();
    expect(b.y + b.height, view).toBeLessThanOrEqual((await bar()) - 12);
    expect(dlg.y + dlg.height, view + " stops at the bar").toBeLessThanOrEqual((await bar()) + 1);
  }
});

test("tapping a card in the curve view: its row stays put, the panel is readable, and it doesn't cover the card", async ({ page }) => {
  await bigDecks(page);
  await page.click("#deckBtn"); await page.locator("[data-open]").first().click();
  const row = page.locator(".cvstack").nth(3), card = row.locator(".cv").last();
  await card.scrollIntoViewIfNeeded();
  expect(await page.locator("#deckView").evaluate(v => v.scrollWidth - v.clientWidth), "the page itself never slides sideways").toBeLessThanOrEqual(1);
  const before = await row.evaluate(r => r.scrollLeft);
  expect(before).toBeGreaterThan(50);
  const name = await card.getAttribute("data-cv");
  await card.click();
  await expect(page.locator(".cv.sel")).toHaveAttribute("data-cv", name);
  expect(await page.locator(".cvstack").nth(3).evaluate(r => r.scrollLeft)).toBe(before);
  const sheet = await page.locator(".cvsheet").boundingBox(), sel = await page.locator(".cv.sel").boundingBox(), bar = await page.locator("#tabs").boundingBox();
  expect(sel.y + sel.height).toBeLessThanOrEqual(sheet.y);
  expect(Math.abs(sheet.y + sheet.height - bar.y), "sits right on the tab bar").toBeLessThanOrEqual(2);
  expect(sheet.height).toBeLessThan(150);
  expect((await page.locator(".cvsheet .t").boundingBox()).width).toBeGreaterThan(200);
  for (const b of await page.locator(".cvsheet button").all()) { const r = await b.boundingBox(); expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.width).toBeLessThanOrEqual(page.viewportSize().width); }
  await page.click(".cvx");
  await expect(page.locator(".cvsheet")).toHaveCount(0);
});

test("popups keep Close by itself in the top right corner", async ({ page }) => {
  await world(page); await openApp(page, { items: [item(sfCard())] });
  for (const [btn, dlg] of [["#addBtn", "#addDlg"], ["#badgeBtn", "#badgeDlg"], ["#grid .card", "#editDlg"]]) {
    await page.locator(btn).first().click();
    const d = await page.locator(dlg).boundingBox(), c = await page.locator(`${dlg} [data-close]`).boundingBox();
    expect(d.x + d.width - (c.x + c.width), dlg + " from the right").toBeLessThanOrEqual(24);
    expect(c.y - d.y, dlg + " from the top").toBeLessThanOrEqual(40);
    const level = await page.locator(`${dlg} .dh button:not([data-close])`).evaluateAll((l, y) => l.filter(b => b.checkVisibility() && b.getBoundingClientRect().top < y).length, c.y + c.height);
    expect(level, dlg + " nothing beside it").toBe(0);
    await page.click(`${dlg} [data-close]`);
  }
});

test("prices line up across a row whatever tags the cards have, and long tags stay in one piece", async ({ page }) => {
  await world(page);
  await openApp(page, { items: [item(sfCard({ name: "A", eur: 9 }), { tags: ["The Ruinous Powers of Chaos"], base: { eur: "8" } }), item(sfCard({ name: "B", eur: 8 }), { base: { eur: "9" } }), item(sfCard({ name: "C", eur: 7 }), { finish: "foil", tags: ["Draconic Dissent", "Swaps"] })] });
  const y = await page.locator("#grid .price").evaluateAll(l => l.map(e => Math.round(e.lastElementChild.getBoundingClientRect().bottom)));
  expect(new Set(y).size, String(y)).toBe(1);
  expect(await page.locator("#grid .chip").evaluateAll(l => l.every(e => e.getClientRects().length === 1 && e.scrollWidth <= e.clientWidth + 1))).toBe(true);
});

test("logging a game: no boxes overlap, and each remove button sits beside its player", async ({ page }) => {
  await world(page); await openApp(page);
  for (const width of [412, 375, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.click("#logBtn");
    if (!(await page.locator("#gForm").isVisible())) await page.click("#gNew");
    const hits = await page.locator("#gForm").evaluate(f => {
      const l = [...f.querySelectorAll("input:not([type=radio]), button")].map(e => [e.id || e.className || e.textContent, e.getBoundingClientRect()]), out = [];
      l.forEach(([a, r], i) => l.slice(i + 1).forEach(([b, q]) => { if (r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1) out.push(a + " / " + b); }));
      return out;
    });
    expect(hits, String(width)).toEqual([]);
    const name = await page.locator("#gForm .pn").first().boundingBox(), x = await page.locator("[data-rmp]").first().boundingBox();
    expect(Math.abs(name.y + name.height / 2 - (x.y + x.height / 2))).toBeLessThan(6);
  }
  expect(await page.locator("#gDate").evaluate(e => getComputedStyle(e).appearance)).toBe("none"); // what lets an iPhone size it like any other box
});

/* Safari on an iPhone drops a tap when what's under the finger is redrawn before it lifts, or when it takes the tap for a
   mouse hovering. Chrome doesn't, so these send the touches without the click that should follow them. */
const touch = (page, sel, { midway = "", dx = 0, hold = 30 } = {}) => page.evaluate(async ([sel, midway, dx, hold]) => {
  const el = document.querySelector(sel), r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
  const ev = (type, x) => { const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: y }), l = type === "touchend" ? [] : [t]; el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: l, targetTouches: l, changedTouches: [t] })); };
  await new Promise(ok => setTimeout(ok, 200)); // any scrolling has settled
  ev("touchstart", x);
  if (midway) (0, eval)(midway);
  if (dx) ev("touchmove", x + dx);
  await new Promise(ok => setTimeout(ok, hold));
  ev("touchend", x + dx);
  await new Promise(ok => setTimeout(ok, 250));
}, [sel, midway, dx, hold]);

test("one tap is enough on an iPhone, even if the screen redraws under your finger", async ({ page }) => {
  await world(page); await openApp(page, { items: [item(sfCard({ name: "Serra Angel" })), item(sfCard({ name: "Duress" }))] });
  const open = page.locator("#editDlg");
  await touch(page, "#grid .card", { midway: "render()" }); // prices arrive mid-tap
  await expect(open).toBeVisible();
  await page.click("#editDlg [data-close]");
  await touch(page, "#grid .card"); // Safari thinks you're hovering
  await expect(open).toBeVisible();
  await page.click("#editDlg [data-close]");
  await touch(page, "#deckBtn");
  await expect(page.locator("#deckDlg")).toBeVisible();
  await touch(page, "#cardsBtn");
  await expect(page.locator("#deckDlg")).toBeHidden();
});

test("the tap safety net never acts on a scroll, a long press or a different button, and never counts a tap twice", async ({ page }) => {
  await world(page); await openApp(page, { items: [item(sfCard({ name: "Serra Angel", eur: 9 })), item(sfCard({ name: "Duress", eur: 1 }))] });
  const open = page.locator("#editDlg");
  await touch(page, "#grid .card", { dx: 40 }); await expect(open).toBeHidden();
  await touch(page, "#grid .card", { hold: 700 }); await expect(open).toBeHidden();
  await touch(page, "#grid .card", { midway: 'S.items.shift(); render()' }); // another card has moved into its place
  await expect(open).toBeHidden();
  await page.evaluate(() => { window.n = 0; $("fltBtn").addEventListener("click", () => window.n++); });
  for (let i = 0; i < 5; i++) await page.locator("#fltBtn").tap(); // real taps, as fast as they come
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.n)).toBe(5);
  // Safari's own click turning up late, after the button has changed to "Sure?", must not press that too
  await page.evaluate(() => { window.m = 0; const b = document.createElement("button"); b.id = "late"; b.textContent = "Delete"; b.onclick = () => { window.m++; b.outerHTML = '<button id="late" onclick="window.m++">Sure?</button>'; }; document.querySelector("header").after(b); });
  await touch(page, "#late");
  await page.evaluate(() => document.addEventListener("touchstart", e => e.stopImmediatePropagation(), { capture: true, once: true }));
  await page.locator("#late").tap(); // no new touch as far as the app can tell: this is the late click
  expect(await page.evaluate(() => window.m)).toBe(1);
  // the life counter is where double-counting would hurt most
  await page.click("#playBtn");
  const life = () => page.evaluate(() => JSON.stringify([...document.querySelectorAll(".lp")].map(e => e.textContent.match(/\d+/)?.[0])));
  const before = JSON.parse(await life()), minus = page.locator(".lp .tap").first();
  for (let i = 0; i < 4; i++) await minus.tap();
  await page.waitForTimeout(400);
  expect(Math.abs(JSON.parse(await life())[0] - before[0])).toBe(4);
});

test("hover effects are for mice only, so a touchscreen never mistakes a tap for one", async () => {
  const css = require("fs").readFileSync(require("path").join(__dirname, "../../styles.css"), "utf8");
  let depth = 0; const stack = [], loose = [];
  css.replace(/\/\*[^]*?\*\//g, m => m.replace(/[^\n]/g, " ")).split("\n").forEach((l, i) => {
    if (l.includes(":hover") && !stack.some(x => x.includes("hover: hover"))) loose.push(i + 1 + ": " + l.trim());
    for (const c of l) if (c === "{") { stack.push(l); depth++; } else if (c === "}") { stack.pop(); depth--; }
  });
  expect(depth).toBe(0);
  expect(loose).toEqual([]);
});

test("card rows on a phone: names in full, nothing on top of anything else, and no stray dots at the ends of lines", async ({ page }) => {
  const long = i => `Zahid, Djinn of the Extremely Long Lamp ${i}`;
  const mine = Array.from({ length: 9 }, (_, i) => sfCard({ name: long(i), colors: ["U"], cmc: 5 + (i % 3), type: "Creature — Djinn", oracle: "Flying", power: "1", toughness: "1" }));
  const better = Array.from({ length: 6 }, (_, i) => sfCard({ name: `Imprisoned in the Moon and Stars ${i}`, colors: ["U"], cmc: 1 + (i % 2), type: "Instant", oracle: "Destroy target creature.", eur: 0.2 + i / 10 }));
  const spare = Array.from({ length: 4 }, (_, i) => sfCard({ name: `The Watcher in the Very Deep Water ${i}`, colors: ["U"], cmc: 1, type: "Instant", oracle: "Destroy target creature." }));
  await page.setViewportSize({ width: 375, height: 812 });
  await world(page, { scryfall: new FakeScryfall({ cards: [...mine, ...better, ...spare] }) });
  await openApp(page, { items: [...mine.map(c => item(c, { qty: 4 })), ...spare.map(c => { const i = item(c, { qty: 2 }); i.card.roles = ["removal"]; i.card.job = "Removal: takes out a creature"; return i; })],
    extra: { "spellbinder.deckView": "list", "spellbinder.decks": [{ id: "deck:1", kind: "deck", name: "Djinns", cols: ["U"], size: 60, lands: { U: 24 }, cards: mine.map(c => ({ name: c.name, cid: c.id, n: 4, why: "Big finisher: 1/1" })), side: [], updated: 1 }] } });
  const check = async what => {
    const bad = await page.evaluate(() => {
      const out = [], vis = e => e.checkVisibility() && e.getBoundingClientRect().width;
      for (const b of document.querySelectorAll(".drow b, .upo b, .upi b, #grid .nm")) if (vis(b) && b.scrollWidth > b.clientWidth + 1) out.push("cut short: " + b.textContent);
      for (const r of document.querySelectorAll(".drow, .upr")) {
        const k = [...r.children].filter(vis).map(e => [e, e.getBoundingClientRect()]);
        k.forEach(([a, p], i) => k.slice(i + 1).forEach(([b, q]) => { if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 5 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 5) out.push("overlap: " + a.className + " / " + (b.className || b.textContent)); }));
      }
      for (const i of document.querySelectorAll(".bits i")) if (vis(i)) {
        const box = i.closest(".bits").getBoundingClientRect(), d = i.getBoundingClientRect(), prev = i.parentElement.previousElementSibling.getBoundingClientRect(), hidden = d.right <= box.left + 14.5;
        if (!hidden && Math.abs(prev.bottom - i.parentElement.getBoundingClientRect().bottom) > 30) out.push("stray dot: " + i.closest(".bits").textContent);
      }
      return [...new Set(out)];
    });
    expect(bad, what).toEqual([]);
  };
  await check("collection");
  await page.click("#deckBtn"); await page.click('[data-open="deck:1"]');
  await check("deck");
  await page.click('[data-dtab="improve"]');
  await expect(page.locator(".upr").first()).toBeVisible();
  await expect(page.locator("#dkWorth .drow").first()).toBeVisible();
  await check("improve");
  await page.click('[data-dtab="cards"]');
  await page.fill("#dkFind", "watcher");
  await expect(page.locator(".drow", { hasText: "Watcher" }).first()).toBeVisible();
  await check("search");
  await page.click('[data-dtab="improve"]');
  await page.locator(".upr [data-upgo]").first().click(); // and Swap can actually be pressed
  await expect(page.locator("#dkState")).toContainText("unsaved changes");
});

test("hint text inside boxes isn't cut off on a phone", async ({ page }) => {
  const c = sfCard({ name: "Liliana of the Veil" });
  await world(page, { scryfall: new FakeScryfall({ cards: [c] }) });
  await page.setViewportSize({ width: 360, height: 780 });
  await openApp(page, { items: [item(c, { wish: true })] });
  const cut = () => page.evaluate(() => [...document.querySelectorAll("input[placeholder]")].filter(e => e.checkVisibility() && e.clientWidth && !e.value).flatMap(e => {
    const s = getComputedStyle(e), h = getComputedStyle(e, "::placeholder"), g = document.createElement("canvas").getContext("2d");
    g.font = `${h.fontWeight} ${h.fontSize} ${h.fontFamily}`;
    const need = g.measureText(e.placeholder).width, room = e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
    return need > room + 1 ? [`${e.id || e.className}: "${e.placeholder}" needs ${Math.round(need)}, has ${Math.round(room)}`] : [];
  }));
  const bad = [];
  const see = async where => bad.push(...(await cut()).map(x => `${where}: ${x}`));
  await see("collection");
  await page.evaluate(() => openEdit(S.items[0]));
  await expect(page.locator("#target")).toBeVisible();
  await see("card");
  expect(await page.locator("#n").inputValue()).toBe("1");
  expect(await page.locator("#n").evaluate(e => e.clientWidth - parseFloat(getComputedStyle(e).paddingLeft) - parseFloat(getComputedStyle(e).paddingRight)), "room for the number").toBeGreaterThan(24);
  await page.keyboard.press("Escape");
  await page.click("#addBtn");
  await see("add");
  await page.keyboard.press("Escape");
  await page.click("#deckBtn");
  await page.locator("details.dimport summary").click();
  await see("decks");
  await page.click("#dkBlank");
  await expect(page.locator("#dkFind")).toBeVisible();
  await see("new deck");
  await page.evaluate(() => {
    DK.cards.push({ name: "Liliana of the Veil", n: 1 });
    drawDeck();
  });
  await see("deck");
  expect(bad).toEqual([]);
});

/* one deck with everything on its screen: gaps, a sideboard, swaps, games, two colours */
async function fullDeck(page) {
  const cs = Array.from({ length: 8 }, (_, i) => sfCard({ name: `Knight ${i}`, colors: [i % 2 ? "R" : "W"], cmc: 1 + (i % 6), type: "Creature — Knight", power: "2", toughness: "2", eur: i + 1 }));
  const up = Array.from({ length: 4 }, (_, i) => sfCard({ name: `Path ${i}`, colors: ["W"], cmc: 1, type: "Instant", oracle: "Destroy target creature.", eur: 0.3 }));
  await world(page, { scryfall: new FakeScryfall({ cards: [...cs, ...up] }) });
  await openApp(page, { items: cs.map(c => item(c, { qty: 3 })), extra: {
    "spellbinder.decks": [{ id: "deck:1", kind: "deck", name: "Boros Bash", cols: ["W", "R"], size: 60, lands: { W: 12, R: 12 }, cards: cs.slice(0, 7).map(c => ({ name: c.name, cid: c.id, n: 4 })), side: [{ name: cs[7].name, cid: cs[7].id, n: 1 }], updated: 1 }],
    "spellbinder.games": [1, 2, 3].map(i => ({ id: "g" + i, date: "2026-12-1" + i, format: "Casual", note: "", players: [{ name: "You", uid: "", deck: "Boros Bash", won: i < 3 }, { name: "Chris", uid: "", deck: "Mono Blue", won: i === 3 }] })) } });
}

test("nothing on the computer's deck screen is missing on a phone: it's all in a tab or the menu", async ({ page }) => {
  await fullDeck(page);
  const seen = () => page.evaluate(() => [...document.querySelectorAll(":is(#deckView, #dkBar) :is(button, input, select, h3, td, .dneed span, .dtips p)")].filter(e => e.checkVisibility()).map(e => e.id || Object.entries(e.dataset).map(x => x.join("=")).join() || e.textContent.trim().replace(/ Use "Fill the gaps".*/, "")));  // that tip says where to look, which differs
  const phone = page.viewportSize(), full = new Set(), got = new Set();
  const settle = async () => { await expect(page.locator("#dkUp .upr").first()).toBeAttached(); await expect(page.locator("#dkWorth .drow").first()).toBeAttached(); };
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.click("#deckBtn"); await page.click('[data-open="deck:1"]'); await settle();
  for (const v of ["curve", "list"]) { await page.click(`[data-dview="${v}"]`); (await seen()).forEach(x => full.add(x)); }
  expect(full.size).toBeGreaterThan(60);
  await page.setViewportSize(phone);
  await expect(page.locator(".dtabs")).toBeVisible();
  const look = async () => (await seen()).forEach(x => got.add(x));
  for (const v of ["curve", "list"]) { await page.click(`[data-dview="${v}"]`); await look(); }
  for (const t of ["stats", "improve"]) { await page.click(`[data-dtab="${t}"]`); await settle(); await look(); }
  await page.click("#dkMore"); await look(); await page.keyboard.press("Escape");
  await page.click('[data-dtab="cards"]'); await page.locator('[data-dq][data-d="-1"]').first().click(); await look(); // Save and Reset come with a change
  expect([...full].filter(x => !got.has(x))).toEqual([]);
  await page.click('[data-dtab="stats"]');
  await expect(page.locator(".dnums")).toContainText("spells + 24 lands");
  await expect(page.locator("#dkRec")).toContainText("won 2 of 3");
});

test("a deck on a phone: tabs, the save bar, the ••• menu and tips that take you to the right tab", async ({ page }) => {
  await fullDeck(page);
  const axe = async where => expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze()).violations.map(v => [where, v.id, v.nodes[0].html])).toEqual([]);
  await page.click("#deckBtn");
  await expect(page.locator(".dbuild").first()).toBeHidden(); // your decks first
  await page.click("#dkNew");
  await expect(page.locator("#dkGo")).toBeVisible(); await expect(page.locator("#dkTitle")).toHaveText("New deck");
  await page.click("#dkBack"); await page.click('[data-open="deck:1"]');
  const bar = page.locator(".dsave");
  await expect(bar).toBeHidden();
  await axe("cards");
  // the tabs stay in reach, and each remembers where you were
  await page.locator("#deckView").evaluate(v => (v.scrollTop = 500));
  await page.click('[data-dtab="stats"]'); await axe("stats");
  await page.click('[data-dtab="cards"]');
  expect(await page.locator("#deckView").evaluate(v => v.scrollTop)).toBe(500);
  await page.click('[data-dtab="improve"]'); await expect(page.locator(".upr").first()).toBeVisible(); await axe("improve");
  await page.locator('[data-tipgo="land"], [data-tipgo="swap"]').first().click();
  await expect(page.locator('.dtabs [aria-pressed="true"]')).toHaveCount(1);
  // change something: Save appears just above the tab bar, without covering the end of the list
  await page.click('[data-dtab="cards"]'); await page.locator('[data-dq][data-d="-1"]').first().click();
  await expect(bar).toBeVisible();
  await page.waitForTimeout(300);
  const b = await bar.boundingBox(), t = await page.locator("#tabs").boundingBox();
  expect(Math.abs(b.y + b.height - t.y)).toBeLessThanOrEqual(1);
  await page.locator("#deckView").evaluate(v => (v.scrollTop = v.scrollHeight));
  const last = await page.locator("#dkPick").boundingBox();
  expect(last.y + last.height).toBeLessThanOrEqual(b.y);
  await page.click("#dkSave"); await expect(bar).toBeHidden(); await expect(page.locator("#dkState")).toHaveText(" · saved");
  // + Add cards goes to the search box
  await page.locator("#deckView").evaluate(v => (v.scrollTop = 0));
  await page.click("[data-addgo]"); await expect(page.locator("#dkFind")).toBeFocused(); await expect(page.locator("#dkFind")).toBeInViewport();
  await page.locator("#deckView").evaluate(v => (v.scrollTop = 0));
  await page.click("#dkMore"); await axe("menu");
  await page.keyboard.press("Escape"); // closes the menu, not the deck
  await expect(page.locator("#dkMenu")).toBeHidden(); await expect(page.locator("#dkName")).toBeVisible();
  await page.click("#dkMore"); await page.click("[data-hist]"); await expect(page.locator("#dkHist")).toBeVisible();
  await page.click("#dkMore"); await page.click("[data-artpick]"); await expect(page.locator(".daplist")).toBeVisible();
  await page.click("#dkMore"); await page.click("#dkDel"); await expect(page.locator("#dkDel")).toHaveText("Tap again to delete");
  await page.click("#dkDel"); await expect(page.locator(".dcard", { hasText: "Boros Bash" })).toHaveCount(0);
});

/* a finger dragged down (or up) the page in small steps, as an iPhone sends it */
const pull = (page, sel, dy, { steps = 12, wait = 25 } = {}) => page.evaluate(async ([sel, dy, steps, wait]) => {
  const el = document.querySelector(sel), r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
  const send = (type, y) => { const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: y }); el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === "touchend" ? [] : [t], changedTouches: [t] })); };
  send("touchstart", y);
  for (let i = 1; i <= steps; i++) { await new Promise(f => setTimeout(f, wait)); send("touchmove", y + (dy * i) / steps); }
  send("touchend", y + dy);
}, [sel, dy, steps, wait]);

test("a card is a sheet you can pull down to close, but scrolling it or a small nudge leaves it open", async ({ page }) => {
  const c = sfCard({ name: "Liliana of the Veil", oracle: Array.from({ length: 14 }, (_, i) => `Line ${i} of what it does.`).join("\n") });
  await world(page, { scryfall: new FakeScryfall({ cards: [c] }) });
  await openApp(page, { items: [item(c)] });
  const sheet = page.locator("#editDlg"), open = async () => { await page.locator("#grid .card").first().click(); await expect(page.locator("#eRules")).toContainText("Line 3"); await page.waitForTimeout(300); };
  await open();
  const b = await sheet.boundingBox(), vp = page.viewportSize();
  expect(Math.round(b.y + b.height)).toBe(vp.height); expect(b.width).toBe(vp.width);
  expect(await sheet.evaluate(d => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(1);
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
  expect(axe.violations.map(v => [v.id, v.nodes[0].html])).toEqual([]);
  await pull(page, "#eMeta", 24, { wait: 40 }); await expect(sheet).toBeVisible(); // a nudge springs back
  await expect.poll(() => sheet.evaluate(d => Math.round(d.getBoundingClientRect().top))).toBe(Math.round(b.y));
  await pull(page, "#eMeta", -200); await expect(sheet).toBeVisible(); // that's a scroll
  await sheet.evaluate(d => (d.scrollTop = 150));
  await pull(page, "#eRules", 200); await expect(sheet).toBeVisible(); // so is this, back up the text
  await pull(page, "#eTitle", 200); await expect(sheet).toBeHidden(); // the top bar works wherever you've got to
  await open();
  await pull(page, "#eMeta", 200); await expect(sheet).toBeHidden();
  await open(); // and it's back where it should be next time
  expect(Math.round((await sheet.boundingBox()).y)).toBe(Math.round(b.y));
  await page.click("#editDlg [data-close]"); await expect(sheet).toBeHidden();
});

test("tapping a card in a deck opens its sheet, ‹ and › go through that deck, and a tap made too early still counts", async ({ page }) => {
  const [a, b, c, other] = ["Duress", "Typhoid Rats", "Doom Blade", "Not In It"].map(name => sfCard({ name, colors: ["B"], oracle: `${name} text.` }));
  await world(page, { scryfall: new FakeScryfall({ cards: [a, b, c, other] }) });
  await page.route("**/cards/collection", async r => { await new Promise(f => setTimeout(f, 900)); await r.fallback(); });
  await openApp(page, { items: [item(a), item(other)], extra: { "spellbinder.deckView": "list", "spellbinder.decks": [{ id: "deck:1", kind: "deck", name: "Mono Black", cols: ["B"], size: 60, lands: { B: 24 }, cards: [a, b, c].map(x => ({ name: x.name, cid: x.id, n: 2 })), side: [], updated: 1 }] } });
  await page.click("#deckBtn"); await page.click("[data-open]");
  await page.locator(".drow .t", { hasText: "Doom Blade" }).click(); // its details are still on their way
  await expect(page.locator("#eTitle")).toHaveText("Doom Blade");
  await expect(page.locator("#save")).toHaveText("Add to portfolio"); // not owned, so it offers to add it
  const seen = [];
  for (let i = 0; i < 3; i++) { await page.click("#eNext"); seen.push(await page.locator("#eTitle").textContent()); }
  expect(seen).toEqual(["Duress", "Typhoid Rats", "Doom Blade"]);
  await page.click("#eArt"); await expect(page.locator("#zoomDlg")).toBeVisible(); // the picture still opens full size
  await page.click("#zNext"); await expect(page.locator("#zTitle")).toHaveText("Duress");
  await page.click("#zClose"); await expect(page.locator("#eTitle")).toHaveText("Duress");
  await expect(page.locator("#eRules")).toContainText("Duress text.");
  await page.click("#editDlg [data-close]");
  await expect(page.locator("#dkName")).toBeVisible(); // back in the deck
});

test("tapping cards and changing numbers in a deck never reloads a picture, so nothing flickers", async ({ page }) => {
  await fullDeck(page);
  await page.click("#deckBtn"); await page.click('[data-open="deck:1"]'); await page.click('[data-dview="curve"]');
  await page.click('[data-dtab="improve"]'); await expect(page.locator(".upr").first()).toBeVisible(); await page.click('[data-dtab="cards"]');
  await page.waitForTimeout(500);
  // pictures taken away or put back on the page, not counting the little panel at the bottom
  await page.evaluate(() => { window.moved = []; const imgs = l => [...l].flatMap(n => n.nodeType === 1 && !n.closest(".cvsheet") && !n.matches(".cvsheet") ? [...(n.matches("img") ? [n] : []), ...n.querySelectorAll("img")] : []);
    new MutationObserver(ms => ms.forEach(m => { if (!m.target.closest?.(".cvsheet")) moved.push(...imgs(m.addedNodes), ...imgs(m.removedNodes)); })).observe($("deckView"), { childList: true, subtree: true }); });
  const moved = () => page.evaluate(() => { const n = moved.length; moved.length = 0; return n; });
  await page.locator('[data-cv="Knight 1"]').click(); await expect(page.locator(".cvsheet")).toContainText("Knight 1"); expect(await moved(), "tap").toBe(0);
  await page.locator('[data-cv="Knight 2"]').click(); await expect(page.locator(".cvsheet")).toContainText("Knight 2"); await expect(page.locator(".cv.sel")).toHaveCount(1); expect(await moved(), "another").toBe(0);
  await page.click(".cvx"); await expect(page.locator(".cvsheet")).toHaveCount(0); expect(await moved(), "put away").toBe(0);
  await page.locator('[data-cv="Knight 1"]').click();
  await page.locator('.cvsheet [data-d="-1"]').click();
  await expect(page.locator('[data-cv="Knight 1"] .cvn')).toHaveText("×3");
  await expect(page.locator("#dkState")).toContainText("unsaved"); expect(await page.evaluate(() => moved.filter(i => i.closest(".cv")).length), "one fewer").toBe(0);
  // taking a card out altogether leaves the others where they are, with the right names and numbers
  for (let i = 0; i < 3; i++) await page.locator('.cvsheet [data-d="-1"]').click();
  await expect(page.locator('[data-cv="Knight 1"]')).toHaveCount(0);
  await page.click('[data-dview="list"]');
  const shown = () => page.evaluate(() => [...document.querySelectorAll(".dlistpart .drow")].map(r => [r.querySelector("b").textContent, r.querySelector(".qc span").textContent, r.querySelector("[data-dz]")?.dataset.dz]));
  const a = await shown();
  expect(a.length).toBe(9); // 6 cards, 2 kinds of land, 1 in the sideboard
  await page.evaluate(() => { $("deckView").dataset.deck = "x"; drawDeck(); }); // the same as drawing it from nothing
  expect(await shown()).toEqual(a);
});

test("sets on a phone: every upcoming set says so, however long its name, and rows sit close together", async ({ page }) => {
  const c = sfCard({ name: "A", set: "tst" });
  const names = ["Marvel: Darkhold Destiny", "Darkhold Destiny Commander", "Nauctis: The Sunken Realm Commander", "Nauctis: The Sunken Realm"];
  await world(page, { scryfall: new FakeScryfall({ cards: [c], sets: [{ code: "tst", name: "Test Set", size: 30, released: "2020-01-01" }, ...names.map((name, i) => ({ code: "s" + i, name, size: 100, released: "2099-04-09" }))] }) });
  await openApp(page, { items: [item(c)] });
  await page.click('[data-vc="sets"]'); await page.click('[data-s="all"]');
  await expect(page.locator(".srow")).toHaveCount(5);
  for (const name of names) {
    const row = page.getByRole("button", { name: new RegExp(`^${name} (?!Commander)`) }), label = row.locator(".ct");
    await expect(label).toHaveText("Upcoming · out 9 Apr 2099");
    const b = await label.boundingBox(), r = await row.boundingBox();
    expect(b.x + b.width).toBeLessThanOrEqual(r.x + r.width);
    expect(await row.locator(".sn").evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    expect(r.height).toBeLessThan(90);
  }
  await expect(page.locator('.srow[data-code="tst"] .ct')).toHaveText("1 / 30");
  const axe = await new AxeBuilder({ page }).include("#setList").withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
  expect(axe.violations.map(v => [v.id, v.nodes[0].html])).toEqual([]);
});

test("scrolling the Cards page is steady: it never changes length, and a finger landing on a card doesn't move it", async ({ page }) => {
  const names = ["Duress", "Zahid, Djinn of the Lamp", "Exalted Flamer of Tzeentch", "Be'lakor, the Dark Master of Everything"];
  const cs = Array.from({ length: 160 }, (_, i) => sfCard({ name: `${names[(i * 7) % 4]} ${i}`, num: i + 1 }));
  await world(page, { scryfall: new FakeScryfall({ cards: cs }) });
  await openApp(page, { items: cs.map((c, i) => item(c, { qty: 1 + (i % 3), finish: i % 4 ? "nonfoil" : "foil", tags: i % 5 ? [] : ["angels deck", "trade binder"] })) });
  await page.evaluate(() => document.fonts.ready);
  const lengths = () => page.evaluate(async () => {
    const out = new Set(), next = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    scrollTo(0, 0); await next();
    for (let i = 0; i < 40; i++) { out.add(document.documentElement.scrollHeight); scrollBy(0, 400); await next(); }
    return [...out];
  });
  expect(await lengths()).toHaveLength(1);
  await page.setViewportSize({ width: 340, height: 700 }); // a different shape of phone, or turned round
  expect(await lengths()).toHaveLength(1);
  await page.fill("#filter", "Zahid"); // and after the list is redrawn
  await expect(page.locator("#grid .card")).toHaveCount(40);
  expect(await lengths()).toHaveLength(1);
  const wait = await page.evaluate(() => [...document.styleSheets].flatMap(s => { try { return [...s.cssRules]; } catch { return []; } }).flatMap(r => [...(r.cssRules || [])]).filter(r => /\.card:active \.art/.test(r.selectorText || "")).map(r => r.style.transitionDelay));
  expect(wait).toEqual(["0.1s"]); // pressed only if the finger stays put
  expect(await page.evaluate(() => [...document.styleSheets].flatMap(s => { try { return [...s.cssRules]; } catch { return []; } }).flatMap(r => [...(r.cssRules || [])]).some(r => /^button:active/.test(r.selectorText || "") && !/:not\([^)]*\.card/.test(r.selectorText)))).toBe(false);
});

test("adding to your collection on a phone doesn't pop the keyboard open, but keeps it if you were typing", async ({ page }) => {
  const c = sfCard({ name: "Serra Angel" });
  await world(page, { scryfall: new FakeScryfall({ cards: [c] }) });
  await openApp(page, { items: [item(c)] });
  await page.evaluate(() => openAdd());
  await page.fill("#q", "serra"); await page.locator('#sugg [data-name="Serra Angel"]').tap();
  const plus = page.locator('#prints [data-qa="1"]'); await expect(plus).toBeVisible();
  await page.evaluate(() => { document.activeElement.blur(); document.querySelector('#prints [data-qa="1"]').dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })); });
  await expect(page.locator("#prints .qadd b")).toHaveText("1"); await expect(page.locator("#q")).not.toBeFocused();
  await page.evaluate(() => { document.querySelector("#q").focus(); document.querySelector('#prints [data-qa="1"]').dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })); });
  await expect(page.locator("#prints .qadd b")).toHaveText("2"); await expect(page.locator("#q")).toBeFocused();
});

test("everyone's pack totals are all on show on a phone, with nothing to swipe across", async ({ page }) => {
  const pals = [["u-c", "Chris"], ["u-s", "SimonChalcraft"]], c = sfCard({ name: "Godless Shrine of the Long Name", set: "trk", set_name: "Star Trek", eur: 6.73 });
  const pack = (u, paid) => ({ user_id: u, id: "pack:" + u, data: { id: "pack:" + u, kind: "pack", date: "2026-12-20", code: "trk", setName: "Star Trek", type: "Play booster", paid, cards: [{ id: c.id, name: c.name, finish: "nonfoil", n: 1, img: c.image_uris.normal, v: 6.73 }] } });
  await world(page, { supabase: new FakeSupabase({ profiles: [{ user_id: "u-me", name: "Adam" }, ...pals.map(([user_id, name]) => ({ user_id, name }))], shares: pals.flatMap(([u]) => [{ owner: "u-me", viewer: u }, { owner: u, viewer: "u-me" }]), games: [pack("u-c", 5), pack("u-s", 38.75)] }), scryfall: new FakeScryfall({ cards: [c], sets: [{ code: "trk", name: "Star Trek", size: 1 }] }) });
  await openApp(page); await signIn(page);
  await page.evaluate(() => $("packBtn").onclick());
  const rows = page.locator(".pkstats > div"); await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("No packs logged yet"); await expect(rows.nth(2)).toContainText("−£32.02"); await expect(rows.nth(2)).toContainText("1 pack · paid £38.75 · pulled £6.73 (at opening)"); await expect(rows.nth(2)).toContainText("Best pull: Godless Shrine");
  expect(await page.locator(".pkstats").evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
  for (const r of await rows.all()) { const b = await r.boundingBox(); expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(page.viewportSize().width); }
});

test("Packs opens from the top on a phone, the bar below keeps its five tabs, and the top fits even a small phone", async ({ page }) => {
  await world(page, { supabase: new FakeSupabase({ profiles: [{ user_id: "u-me", name: "Adam" }] }) }); await openApp(page); await signIn(page);
  await expect(page.locator("#tabs button:visible")).toHaveText(["Cards", "Decks", "Play", "Game log", "Friends"]);
  for (const width of [390, 360, 320]) for (const badges of [0, 128]) {
    await page.evaluate(n => { $("badgeN").textContent = n || "Badges"; $("badgeBtn").classList.toggle("nobdg", !n); }, badges);
    await page.setViewportSize({ width, height: 700 }); expect(await noSideScroll(page)).toBe(true);
    const at = await page.evaluate(() => [".logo", "#badgeBtn", "#packsTop", "#accBtn"].map(q => document.querySelector(q).getBoundingClientRect()).map(b => [b.left, b.right]));
    for (let k = 1; k < at.length; k++) expect(at[k][0]).toBeGreaterThanOrEqual(at[k - 1][1]);
    expect(at.at(-1)[1]).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => { const l = document.querySelector(".logo"); return l.scrollWidth <= l.clientWidth + 1; })).toBe(true); // the name isn't cut off
  }
  await page.click("#packsTop"); await expect(page.locator("#pkTitle")).toHaveText("Packs"); await page.click("#packDlg [data-close]");
  await page.click("#addBtn"); await page.click("#packBtn"); await expect(page.locator("#pkTitle")).toHaveText("Packs"); // and still from the + button
});

test("a logged pack opens wherever you put your finger on it, while Edit and Delete stay their own buttons", async ({ page }) => {
  const c = sfCard({ name: "Cosmogoyf", set: "eoe", set_name: "Edge of Eternities", eur: 1 });
  const pack = { id: "pack:a", kind: "pack", date: "2026-12-20", code: "eoe", setName: "Edge of Eternities", type: "Play booster", paid: 5, cards: Array.from({ length: 15 }, (_, i) => ({ id: c.id + i, name: "Card " + i, finish: "nonfoil", n: 1, img: c.image_uris.normal, v: i })) };
  await world(page, { scryfall: new FakeScryfall({ cards: [c] }) }); await openApp(page, { items: [item(c)], extra: { "spellbinder.packs": [pack] } });
  await page.click("#packsTop");
  // press, hold a moment, lift: buttons shrink while pressed on a touch screen, and that once moved the row out from under the finger
  const press = async spot => { const b = await spot.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(120); await page.mouse.up(); };
  const title = page.locator("#pkTitle");
  for (const spot of [".pkmore", ".thumbs img >> nth=2", ".sym", ".pkopen", ".meta >> nth=0"]) {
    await press(page.locator(".pkrow").locator(spot)); await expect(title, spot).toHaveText("Edge of Eternities"); await page.click("#pkBack"); await expect(title).toHaveText("Packs");
  }
  const m = await page.locator(".pkmore").boundingBox(); await page.touchscreen.tap(m.x + m.width / 2, m.y + m.height / 2); await expect(title).toHaveText("Edge of Eternities"); await page.click("#pkBack"); // and a quick tap
  await press(page.locator(".pkrow [data-pkdel]")); await expect(page.locator(".pkrow [data-pkdel]")).toHaveText("Tap again"); await expect(title).toHaveText("Packs");
  await press(page.locator(".pkrow [data-pkedit]")); await expect(title).toHaveText("Edit pack");
});

test("Keywords on a phone: the three tabs and Close fit on one line, and it's easy to search and scroll", async ({ page }) => {
  await world(page); await openApp(page);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 700 }); await page.click("#playBtn");
    const [tabs, close] = [await page.locator("#playTabs").boundingBox(), await page.locator("#playDlg [data-close]").boundingBox()];
    expect(tabs.x + tabs.width).toBeLessThanOrEqual(close.x); expect(close.x + close.width).toBeLessThanOrEqual(width); expect(tabs.height).toBeLessThan(50);
    await page.click('[data-pt="keywords"]'); expect(await noSideScroll(page)).toBe(true);
    await page.evaluate(() => ($("kwView").scrollTop = 3000)); await expect(page.locator("#kwQ")).toBeInViewport(); // the search stays in reach
    await page.fill("#kwQ", "menace"); await expect(page.locator(".kwc h3").first()).toHaveText("Menace"); await expect(page.locator(".kwc").first()).toBeInViewport();
    await page.fill("#kwQ", ""); await page.click("#cardsBtn");
  }
});

test("a huge set only ever holds the cards near the screen, and none go missing (an iPhone runs out of memory and stops the page)", async ({ page }) => {
  test.setTimeout(90000); // scrolls all 900
  const cards = Array.from({ length: 900 }, (_, i) => sfCard({ name: "Moogle " + i, set: "fin", set_name: "Final Fantasy", num: i + 1, eur: 900 - i, img: `https://cards.scryfall.io/normal/front/a/1/${i}.jpg`, ...(i % 7 ? {} : { frame_effects: ["extendedart"], border_color: "borderless" }) }));
  await world(page, { scryfall: new FakeScryfall({ cards, sets: [{ code: "fin", name: "Final Fantasy", size: 900 }] }) }); await openApp(page, { items: [item(cards[0])] });
  await page.evaluate(() => { lsSet("spellbinder.setSort", "hi"); openSet("fin", "Final Fantasy"); }); await expect(page.locator("#sdCount")).toContainText("1 of 900 printings"); await expect(page.locator("#sdCount")).not.toContainText("loading", { timeout: 15000 });
  const v = page.locator("#setView"), names = () => page.locator(".sgrid .nm").allTextContents(), tall = () => v.evaluate(e => e.scrollHeight);
  const costly = () => page.evaluate(() => [...document.querySelectorAll("#setView *")].filter(e => getComputedStyle(e).filter !== "none").length);
  /* what's on screen, and whether the space around it is really filled */
  const blank = () => page.evaluate(() => { const b = $("setView").getBoundingClientRect(); return [...document.querySelectorAll(".sgpart")].filter(e => { const r = e.getBoundingClientRect(); return r.bottom > b.top && r.top < b.bottom && !e.firstElementChild; }).length; });
  const seen = new Set(), t0 = await tall(); let most = 0;
  for (let y = 0; y < (await tall()); y += 700) { await v.evaluate((e, y) => (e.scrollTop = y), y); await page.waitForTimeout(35); const l = await names(); l.forEach(n => seen.add(n)); most = Math.max(most, l.length); expect(await blank()).toBe(0); }
  expect(seen.size).toBe(900); expect(most).toBeLessThan(85); expect(await costly()).toBe(0); const t1 = await tall(); expect(Math.abs(t1 - t0)).toBeLessThan(t0 * 0.04); // the length it guessed at the start was near enough
  await v.evaluate(e => (e.scrollTop = 0)); await page.waitForTimeout(200); expect(await tall()).toBe(t1); // and once it has seen them, it doesn't change
  /* open one from the middle: it comes back to the same place */
  await v.evaluate(e => (e.scrollTop = e.scrollHeight / 2)); await page.waitForTimeout(150);
  const mid = () => page.evaluate(() => { const b = $("setView").getBoundingClientRect(); const e = [...document.querySelectorAll(".sgrid button")].find(x => x.getBoundingClientRect().top >= b.top); return [e.textContent, Math.round(e.getBoundingClientRect().top)]; });
  const was = await mid(); await page.evaluate(() => { const b = $("setView").getBoundingClientRect(); [...document.querySelectorAll(".sgrid button")].find(x => x.getBoundingClientRect().top >= b.top).click(); });
  await expect(page.locator("#editDlg")).toBeVisible(); await page.evaluate(() => $("editDlg").close()); await page.waitForTimeout(150); expect(await mid()).toEqual(was);
  /* straight back to the top, then a card from the far end by name */
  await v.evaluate(e => (e.scrollTop = 0)); await expect(page.locator(".sgrid button").first()).toContainText("Moogle 0"); await page.locator(".sgrid button").first().click(); await expect(page.locator("#eTitle")).toHaveText("Moogle 0"); await page.evaluate(() => $("editDlg").close()); await page.waitForTimeout(150); // closing redraws the list, search box and all
  await page.fill("#sdQ", "moogle 88"); await expect(page.locator(".sgrid button")).toHaveCount(11); await page.locator('[data-sh="have"]').tap(); await expect(page.locator(".sgrid button")).toHaveCount(0);
});

test("the deck builder's help fits a phone: ideas, your own AI and the change buttons", async ({ page }) => {
  const cards = Array.from({ length: 40 }, (_, i) => sfCard({ name: `Lengthy Vampire Nobleman the ${i}th`, type: i % 6 ? "Creature — Vampire" : "Instant", colors: ["B"], cmc: 1 + (i % 5), oracle: i % 6 ? "Lifelink" : "Destroy target creature.", keywords: i % 6 ? ["Lifelink"] : [] }));
  await world(page, { scryfall: new FakeScryfall({ cards }) }); await openApp(page, { items: cards.map(c => item(c, { qty: 2 })) });
  const fits = async () => expect(await page.evaluate(() => { const v = $("deckView"); return v.scrollWidth - v.clientWidth; })).toBeLessThanOrEqual(0);
  const full = () => expect.poll(() => page.evaluate(() => $("deckDlg").getBoundingClientRect().top)).toBeLessThan(5);
  await page.locator("#deckBtn").tap(); await page.locator('[data-dpage="ideas"]').first().tap(); await expect(page.locator(".idea").first()).toBeVisible(); await fits(); await full();
  await page.locator(".idea").first().tap(); await expect(page.locator(".dadj")).toBeVisible(); await fits(); await full();
  await page.locator('[data-adj="rem"]').tap(); await expect(page.locator(".adjnote")).toBeVisible(); await page.locator("[data-swapon]").tap(); await page.locator("[data-swap]").first().tap(); await expect(page.locator(".swo").first()).toBeVisible(); await fits();
  await page.locator("#dkBack").tap(); await expect(page.locator(".idea").first()).toBeVisible(); await page.locator("#dkBack").tap();
  await page.locator('[data-dpage="ai"]').tap(); await expect(page.locator("#aiCopy")).toBeEnabled(); await fits(); await full();
  /* and once there are decks saved, both ways in are on the list of decks itself */
  await page.locator("#dkBack").tap(); await page.locator('[data-dpage="ideas"]').tap(); await page.locator(".idea").first().tap(); await page.locator("#dkSave").tap(); await page.locator("#dkBack").tap(); await page.locator("#dkBack").tap();
  await expect(page.locator(".dcard[data-open]")).toBeVisible(); await expect(page.locator('.dmine [data-dpage="ideas"]')).toBeVisible(); await fits(); await page.locator('.dmine [data-dpage="ai"]').tap(); await expect(page.locator("#dkTitle")).toHaveText("Ask your AI");
});

test("a tab never slides as a whole: only the part under its title scrolls, and the game log shows whole names", async ({ page }) => {
  const P = (name, uid, deck, won = false) => ({ name, uid, deck, won }), g = (i, date, players) => ({ user_id: "u-me", id: "g" + i, data: { id: "g" + i, date, format: "Casual", note: "Subjugator Angel tapped for the win", players } });
  const A = w => P("Adam", "u-me", "Game Night Black", w), C = w => P("Chris", "u-chris", "Game Night White", w), S = w => P("SimonChalcraft", "u-simon", "Game Night Blue and a bit more", w);
  const games = Array.from({ length: 8 }, (_, i) => g(i, `2026-12-${20 + i}`, [[A(), C(true), S()], [C(true), S()], [S(true), A()]][i % 3]));
  const ids = ["u-chris", "u-simon"], cards = Array.from({ length: 12 }, (_, i) => sfCard({ name: "Card " + i, num: i + 1 }));
  const sb = new FakeSupabase({ profiles: [["u-me", "Adam"], ["u-chris", "Chris"], ["u-simon", "SimonChalcraft"]].map(([user_id, name]) => ({ user_id, name })), shares: ids.flatMap(id => [{ owner: "u-me", viewer: id }, { owner: id, viewer: "u-me" }]), games: [...games, ...["Black", "White", "Blue and a bit more"].map((n, i) => ({ id: "deck:" + i, kind: "deck", name: "Game Night " + n, cols: ["B"], size: 60, lands: { B: 24 }, cards: [], side: [], updated: i + 1 })).map(d => ({ user_id: "u-me", id: d.id, data: d }))], cards: cards.map(c => item(c)).map(i => ({ user_id: "u-me", id: i.id, data: i })) });
  await world(page, { supabase: sb, scryfall: new FakeScryfall({ cards, sets: [{ code: "tst", name: "Test Set", size: 12 }] }) }); await openApp(page); await signIn(page);
  const slid = () => page.evaluate(() => { const d = document.querySelector("dialog[open]"); d.scrollTop = 500; const y = d.scrollTop; d.scrollTop = 0; return [y, document.scrollingElement.scrollTop]; });
  for (const width of [412, 393, 375]) {
    await page.setViewportSize({ width, height: 600 });
    await page.click("#logBtn"); await expect(page.locator(".vgame")).toHaveCount(8); await expect(page.locator(".vdk")).toHaveCount(19);
    await page.locator("#logView").evaluate(v => (v.scrollTop = v.scrollHeight));
    expect(await slid(), "game log " + width).toEqual([0, 0]);
    await expect(page.locator("#logHead")).toBeInViewport();
    const cut = await page.locator(".vn, .vd, .vdk").evaluateAll(l => l.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent)); expect(cut, "cut off at " + width).toEqual([]);
    /* the real font isn't loaded in tests, so check there's room for it: "SimonChalcraft" is 7.8 times its size wide */
    const room = await page.locator(".vn").evaluateAll(l => l.map(e => e.clientWidth / parseFloat(getComputedStyle(e).fontSize))); expect(Math.min(...room), "room for a long name at " + width).toBeGreaterThan(7.9);
  }
  await page.click("#deckBtn"); await expect(page.locator("#deckDlg")).toBeVisible(); expect(await slid(), "decks").toEqual([0, 0]);
  await page.click("#playBtn"); await expect(page.locator("#playDlg")).toBeVisible();
  for (const t of ["combat", "keywords"]) { await page.click(`[data-pt="${t}"]`); await page.waitForTimeout(150); expect(await slid(), t).toEqual([0, 0]); }
});

test("the end of every full-screen page can be reached by scrolling", async ({ page }) => {
  const cards = Array.from({ length: 12 }, (_, i) => sfCard({ name: "Card " + i, num: i + 1, colors: ["B"] }));
  await world(page, { scryfall: new FakeScryfall({ cards, sets: [{ code: "tst", name: "Test Set", size: 12 }] }) });
  await openApp(page, { items: cards.map(c => item(c, { qty: 4 })) }); await page.setViewportSize({ width: 390, height: 500 });
  /* scroll the way a finger would, over the middle of the page, and see whether its last visible thing arrives */
  const end = async (view, name) => {
    await expect(page.locator(view)).toBeVisible(); await page.waitForTimeout(200); await page.mouse.move(195, 250); await page.mouse.wheel(0, 200000); await page.waitForTimeout(200);
    const over = await page.locator(view).evaluate(v => { const d = v.closest("dialog").getBoundingClientRect(), low = Math.max(...[...v.children].filter(e => e.checkVisibility() && getComputedStyle(e).position !== "absolute").map(e => e.getBoundingClientRect().bottom)); return Math.round(low - d.bottom); });
    expect(over, name + ": left below the edge").toBeLessThanOrEqual(1);
  };
  await page.evaluate(() => openPlay("combat")); await end("#combatView", "combat"); await expect(page.locator("#cbAdd")).toBeInViewport({ ratio: 1 });
  await page.evaluate(() => openPlay("keywords")); await end("#kwView", "keywords");
  await page.evaluate(() => openPlay("life")); await end("#lifeView", "life");
  await page.evaluate(() => { $("playDlg").close(); openSet("tst", "Test Set"); }); await end("#setView", "set"); await page.evaluate(() => $("setDlg").close());
  await page.evaluate(() => { openFish({ id: "deck:x", name: "X", size: 40, lands: { B: 17 }, cards: S.items.slice(0, 6).map(i => ({ name: i.card.name, cid: i.card.id, n: 4 })), side: [] }); }); await end("#fishView", "goldfish");
});

test("Commander on a phone: choosing one, the deck and its strength all fit, and going back returns to the same place", async ({ page }) => {
  const cards = [...Array.from({ length: 14 }, (_, i) => sfCard({ name: `Legend ${i} of the Very Long and Distant Name`, type: "Legendary Creature — Vampire", colors: ["B"], cmc: 3 })), ...Array.from({ length: 60 }, (_, i) => sfCard({ name: "Ghoul " + i, type: "Creature — Vampire", colors: ["B"], cmc: 1 + (i % 5) }))];
  await world(page, { scryfall: new FakeScryfall({ cards }) }); await openApp(page, { items: cards.map(c => item(c)) });
  const fits = async what => expect(await page.evaluate(() => { const v = $("deckView"); return Math.max(v.scrollWidth - v.clientWidth, document.documentElement.scrollWidth - innerWidth); }), what).toBeLessThanOrEqual(1);
  await page.tap("#deckBtn"); await page.locator('[data-dpage="ideas"]').first().tap(); await page.tap('[data-idsize="100"]');
  await expect(page.locator("[data-lead]")).toHaveCount(9); await fits("choosing"); await page.tap("[data-cmdmore]"); await expect(page.locator("[data-lead]")).toHaveCount(14);
  await page.locator("[data-lead]").nth(10).scrollIntoViewIfNeeded(); const y = await page.evaluate(() => $("deckView").scrollTop); expect(y).toBeGreaterThan(500);
  await page.locator("[data-lead]").nth(10).tap(); await expect(page.locator(".dcmd")).toBeVisible(); await fits("the deck"); expect(await page.evaluate(() => deckInfo(DK).total)).toBe(100);
  await page.tap('[data-dtab="stats"]'); await expect(page.locator(".dstrong")).toBeVisible(); await expect(page.locator(".dcmd")).toBeHidden(); await fits("its strength");
  /* the symbols have no size of their own, and once filled the screen */
  expect(await page.locator(".dnums .msym").count()).toBeGreaterThan(0); for (const w of await page.locator("#deckView .msym").evaluateAll(l => l.filter(e => e.checkVisibility()).map(e => e.getBoundingClientRect().width))) expect(w).toBeLessThan(40);
  await page.tap("#dkBack"); await expect(page.locator("[data-lead]")).toHaveCount(14); expect(Math.abs((await page.evaluate(() => $("deckView").scrollTop)) - y)).toBeLessThan(80);
});

test("a deck's status is in its ••• menu: retire it, find it under Retired decks, bring it back", async ({ page }) => {
  await fullDeck(page);
  await page.click("#deckBtn");
  await page.click('[data-open="deck:1"]');
  await page.click("#dkMore");
  await page.click('#dkMenu [data-dstat="retired"]');
  await expect(page.locator("#dkMenu")).toBeHidden();
  await expect(page.locator(".dretnote")).toBeVisible();
  await expect(page.locator('[data-dtab="improve"]')).toHaveCount(0);
  await page.click('[data-dtab="stats"]');
  await expect(page.locator("#dkRec")).toContainText("2 of 3 games"); // its record stays with it
  await page.click("#dkBack");
  await expect(page.locator("#dkRetList .nm")).toBeVisible();
  expect(await noSideScroll(page)).toBe(true);
  await page.click("#dkRetList [data-open]");
  await page.click(".dretnote button");
  await expect(page.locator('[data-dtab="improve"]')).toBeVisible();
});
