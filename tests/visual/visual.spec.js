// Visual regression: screenshots of the key screens compared against approved baselines.
// Built to avoid the usual flakiness: it only runs inside Playwright's official Docker image (same fonts and rendering
// every time), all outside data is faked, the clock is frozen, dice rolls are seeded, and animations are off.
// Intended design changes: run the "Visual baselines" workflow with "update" ticked, and it commits new baselines.
const { test, expect } = require("@playwright/test");
const { FakeScryfall, world, openApp } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

const NOW = new Date("2026-12-12T10:00:00Z");
const cards = [
  ["Serra Angel", "W", "Creature — Angel", 5, 3.2], ["Knight of Dawn", "W", "Creature — Human Knight", 2, 0.4], ["Lightning Bolt", "R", "Instant", 1, 1.1],
  ["Goblin Guide", "R", "Creature — Goblin Scout", 1, 2.5], ["Llanowar Elves", "G", "Creature — Elf Druid", 1, 0.3], ["Counterspell", "U", "Instant", 2, 1.4],
  ["Sol Ring", "", "Artifact", 1, 2.0], ["Shivan Dragon", "R", "Creature — Dragon", 6, 0.8], ["Doom Blade", "B", "Instant", 2, 0.5],
  ["Wrath of God", "W", "Sorcery", 4, 6.5], ["Plains", "", "Basic Land — Plains", 0, 0.1], ["Mountain", "", "Basic Land — Mountain", 0, 0.1],
].map(([name, c, type, cmc, eur], i) => sfCard({ name, colors: c ? [c] : [], type, cmc, eur, num: i + 1, set: "tst" }));
const items = cards.map((c, i) => item(c, { id: "v" + i, qty: 1 + (i % 4), finish: i === 0 ? "foil" : "nonfoil", tags: i < 4 ? ["angels deck"] : [] }));
const history = [{ d: "2026-12-09", v: 21.4 }, { d: "2026-12-10", v: 23.1 }, { d: "2026-12-11", v: 22.6 }, { d: "2026-12-12", v: 24.9 }];
const P = (name, o = {}) => ({ name, uid: "", deck: "", won: false, ...o });
const games = [["g1", "Mono white", "Mono black", true], ["g2", "Blue / Black", "Green", false], ["g3", "Blue / Black", "White / Green", true], ["g4", "Mono Blue", "Mono Red", false]]
  .map(([id, a, c, w]) => ({ id, date: "2026-12-11", format: "Casual", note: "", players: [P("You", { deck: a, won: w }), P("Chris", { deck: c, won: !w })] }));

async function open(page, { w = 1280, h = 900, extra = {} } = {}) {
  await page.setViewportSize({ width: w, height: h });
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(() => { let s = 42; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; }); // seeded shuffles
  await world(page, { scryfall: new FakeScryfall({ cards: cards.map(c => ({ ...c, power: "2", toughness: "2" })) }) });
  await openApp(page, { items, history, extra: { "spellbinder.games": games, ...extra } });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForSelector("#grid .card");
  await expect(page.locator("#badgeN")).toHaveText(/^\d+$/); // the count fills in a moment later
}
const shot = (page, name, opts = {}) => expect(page).toHaveScreenshot(name + ".png", { animations: "disabled", caret: "hide", mask: [page.locator("#toast")], ...opts });

test("collection (desktop)", async ({ page }) => { await open(page); await shot(page, "collection-desktop", { fullPage: true }); });
test("collection (phone)", async ({ page }) => { await open(page, { w: 390, h: 844 }); await shot(page, "collection-phone"); });
test("card popup", async ({ page }) => { await open(page); await page.locator('#grid [data-id="v0"]').click(); await shot(page, "card-popup"); });
test("deck: curve view", async ({ page }) => {
  await open(page); await page.click("#deckBtn"); await page.click('[data-pc="W"]'); await page.click('[data-pc="R"]'); await page.click("#dkGo"); await page.click('[data-dview="curve"]');
  await expect(page.locator("#dkUp")).not.toContainText("Working out"); await shot(page, "deck-curve");
});
test("decks: your decks tiles", async ({ page }) => {
  await open(page); await page.click("#deckBtn");
  for (const cols of [["W"], ["R"], ["W", "R"]]) {
    for (const c of cols) await page.click(`[data-pc="${c}"]`);
    await page.click("#dkGo"); await page.click("#dkSave"); await page.click("#dkBack");
    for (const c of cols) await page.click(`[data-pc="${c}"]`); // back off for the next one
  }
  await page.mouse.move(0, 0); // no hover lift
  await page.evaluate(() => document.getElementById("toast").hidePopover()); // "Deck saved" comes and goes, so keep it out of shot
  await page.locator(".dlist").scrollIntoViewIfNeeded();
  await expect(page.locator(".dlist")).toHaveScreenshot("deck-tiles.png", { animations: "disabled" });
});
test("goldfish", async ({ page }) => {
  await open(page); await page.click("#deckBtn"); await page.click('[data-pc="W"]'); await page.click('[data-pc="R"]'); await page.click("#dkGo"); await page.click("#dkFish"); await shot(page, "goldfish");
});
test("game log", async ({ page }) => { await open(page); await page.click("#logBtn"); await shot(page, "game-log"); });
test("wrapped", async ({ page }) => { await open(page); await page.click("#logBtn"); await page.click("#gWrap"); await shot(page, "wrapped"); });
test("combat helper", async ({ page }) => {
  await open(page); await page.click("#playBtn"); await page.click('[data-pt="combat"]');
  await page.locator('[data-cbs="att"] .cbn').fill("Serra Angel"); await page.locator('[data-cbs="att"] .cbn').press("Tab"); await expect(page.locator('[data-cbs="att"] img')).toBeVisible();
  await page.locator('[data-cbs="blk:0"] [data-kw="Reach"]').click(); await shot(page, "combat");
});
test("life counter (phone)", async ({ page }) => { await open(page, { w: 390, h: 844 }); await page.click("#playBtn"); await page.click('[data-pt="life"]'); await shot(page, "life-phone"); });
test("badges", async ({ page }) => { await open(page); await page.click("#badgeBtn"); await shot(page, "badges"); });
