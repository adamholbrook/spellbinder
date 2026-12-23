// Deck coach: tips in order of importance with exact odds and the deck's real results, each deck's history of changes,
// and Goldfish's "Test me".
const { test, expect } = require("@playwright/test");
const { AxeBuilder } = require("@axe-core/playwright");
const axe = async page => expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze()).violations.map(v => [v.id, v.nodes[0].html])).toEqual([]);
const { FakeSupabase, FakeScryfall, world, openApp, signIn } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

const ME = "u-me", CHRIS = "u-chris";
const HOUR = 36e5, DAY = 24 * HOUR;
const cr = (name, o = {}) => sfCard({ name, colors: ["B"], cmc: 2, cost: "{1}{B}", type: "Creature — Rat", ...o });
const rats = Array.from({ length: 6 }, (_, i) => cr(`Rat ${i}`, { cmc: 1 + (i % 3), cost: ["{B}", "{1}{B}", "{2}{B}"][i % 3] }));
const kill = [1, 2, 3].map(i => sfCard({ name: `Kill ${i}`, colors: ["B"], cmc: 2, cost: "{1}{B}", type: "Instant", oracle: "Destroy target creature." }));
const angel = sfCard({ name: "Strict Angel", colors: ["W"], cmc: 2, cost: "{W}{W}", type: "Creature — Angel" });
const all = [...rats, ...kill, angel];
const own = () => all.map(c => { const i = item(c, { qty: 4 }); if (/^Kill/.test(c.name)) i.card.roles = ["removal"]; return i; });
const line = (c, n) => ({ name: c.name, cid: c.id, n, why: "" });
const good = (o = {}) => ({ id: "deck:mb", kind: "deck", name: "Mono Black", cols: ["B"], theme: "", size: 60, lands: { B: 24 }, updated: Date.now() - 10 * DAY,
  cards: [...rats.map(c => line(c, 4)), ...kill.map(c => line(c, 4))], side: [], ...o });
const logId = (at, n) => at.toString(36) + "game0" + n; // real game ids start with the time they were logged
const day = at => new Date(at).toLocaleDateString("en-CA");
const game = (at, n, won, o = {}) => ({ id: logId(at, n), date: day(at), format: "Casual", note: "",
  players: [{ name: "Adam", uid: ME, deck: "Mono Black", won }, { name: "Chris", uid: CHRIS, deck: "Mono Red", won: !won }], ...o });

async function signedIn(page, games) {
  page.sb = new FakeSupabase({ profiles: [{ user_id: ME, name: "Adam" }, { user_id: CHRIS, name: "Chris" }], shares: [{ owner: ME, viewer: CHRIS }, { owner: CHRIS, viewer: ME }],
    games: games.map(g => ({ user_id: ME, id: g.id, data: g })), cards: own().map(i => ({ user_id: ME, id: i.id, data: i })) });
  await world(page, { supabase: page.sb, scryfall: new FakeScryfall({ cards: all }) });
  await openApp(page);
  await signIn(page);
  await page.click("#deckBtn");
  await page.click('[data-open="deck:mb"]');
}
const versions = page => page.sb.T.games.filter(r => r.id.startsWith("dver:"));

test.describe("tips", () => {
  const tips = (page, d, rec) => page.evaluate(([d, rec]) => deckTips(cleanDeck(d), deckInfo(cleanDeck(d)), rec), [d, rec]);
  test.beforeEach(async ({ page }) => { await world(page); await openApp(page, { items: own() }); });

  test("the odds are right", async ({ page }) => {
    const o = await page.evaluate(() => [oddsAtLeast(60, 4, 7, 1), oddsAtLeast(60, 24, 7, 2), oddsAtLeast(60, 24, 7, 0), colourOdds(60, 24, 24, 2, 2, 2), colourOdds(60, 24, 0, 2, 2, 1)]);
    expect(o[0]).toBeCloseTo(0.3995, 4); // the well-known "4-of in your opening hand" figure
    expect(o[1]).toBeCloseTo(0.8573, 3);
    expect(o[2]).toBeCloseTo(1, 9);
    expect(o[3]).toBeCloseTo(1, 9); // every land makes the colour
    expect(o[4]).toBe(0);           // none do
    // and against dealing it out by hand, for the case nobody publishes
    const [sum, sim] = await page.evaluate(() => {
      let ok = 0, n = 0;
      for (let i = 0; i < 60000; i++) {
        const h = shuffle([...Array(60).keys()]).slice(0, 8), lands = h.filter(x => x < 24);
        if (lands.length < 2) continue;
        n++; if (lands.filter(x => x < 10).length >= 2) ok++;
      }
      return [colourOdds(60, 24, 10, 2, 2, 2), ok / n];
    });
    expect(Math.abs(sum - sim)).toBeLessThan(0.015);
  });

  test("a sound deck gets no complaints; a hard-to-cast card is called out with how many lands would fix it", async ({ page }) => {
    const fine = await tips(page, good());
    expect(fine).toHaveLength(1);
    expect(fine[0].t).toContain("Nicely balanced");
    const d = good({ cols: ["W", "B"], lands: { B: 18, W: 6 } });
    d.cards[0] = line(angel, 4);
    const t = await tips(page, d);
    expect(t[0].t).toMatch(/^Not enough white mana\. Even with 2 lands on turn 2, you can only cast Strict Angel \d+% of the time\. 6 of your 24 lands make white; \d+ more would/);
    expect(t[0].fix).toBe("land");
    const none = await tips(page, { ...d, lands: { B: 24 } });
    expect(none[0].t).toContain("Nothing makes white mana, so you can't cast Strict Angel");
  });

  test("the biggest problem comes first", async ({ page }) => {
    const d = good({ lands: { B: 18 } });
    d.cards = [...rats.map(c => line(c, 6)), line(kill[0], 4), line(angel, 2)];
    const t = await tips(page, d);
    expect(t[0].t).toMatch(/white mana|18 lands is on the low side/);
    expect(t.map(x => x.s)).toEqual(t.map(x => x.s).sort((a, b) => b - a));
    expect(t.map(x => x.t).join(" ")).toMatch(/18 lands .* missing your third land on turn 3 in \d+% of games/);
  });
});

test("tips lead with how the deck has really done, and what beats it", async ({ page }) => {
  const t = Date.now() - 5 * DAY;
  await signedIn(page, [good({ lands: { B: 20 } }), ...[0, 0, 1, 0, 0].map((w, i) => game(t + i * 6e4, i, !!w)), game(t, 9, true, { players: [{ name: "Adam", uid: ME, deck: "Something else", won: true }, { name: "Chris", uid: CHRIS }] })]);
  const box = page.locator("#dkTips");
  await expect(box.locator("p").first()).toContainText("It's won 1 of 5 games. The points below are the first things to try. Chris's Mono Red gives it the most trouble (1–4).");
  await expect(box.locator(".tip1")).toHaveCount(1);
  await expect(box.locator(".tip1")).toContainText("Fix first");
  await axe(page);
  await box.locator('[data-tipgo="land"]').first().click();
  await expect(page.locator(".dlands h3")).toBeInViewport();
});

test("history: a change is kept with what it did and how the deck did since, and you can go back", async ({ page }) => {
  const t = Date.now() - 5 * DAY;
  await signedIn(page, [good(), game(t, 1, false), game(t + 6e4, 2, true), game(t + 12e4, 3, false)]);
  await page.click("[data-hist]");
  await expect(page.locator("#dkHist")).toContainText("Nothing yet");

  // take out 2 Kill 3, add a Swamp
  for (let i = 0; i < 2; i++) await page.click('[data-dq="Kill 3"][data-d="-1"]');
  await page.click('[data-dl="B"][data-d="1"]');
  await page.click("#dkSave");
  const li = page.locator("#dkHist li");
  await expect(li).toHaveCount(2); // the deck as it was, then the change
  await expect(li.nth(0)).toContainText("Now");
  await expect(li.nth(0).locator("p")).toHaveText("+1 Swamp, −2 Kill 3");
  await expect(li.nth(1)).toContainText("won 1 of 3"); // the games played before the change belong to the old version
  await axe(page);

  // another save in the same sitting is the same change, not a third entry
  await page.click('[data-dl="B"][data-d="1"]');
  await page.click("#dkSave");
  await expect(li.nth(0).locator("p")).toHaveText("+2 Swamp, −2 Kill 3");
  await expect(li).toHaveCount(2);
  await expect.poll(() => versions(page).length).toBe(2);

  // games since then count for the new version
  await page.evaluate(g => saveGame(g).then(() => drawHist()), game(Date.now() + 1000, 4, true));
  await expect(page.locator(".hlead")).toContainText("Since your last change it's won 1 of 1. Before that, won 1 of 3.");

  // and now that it's been played, a new save is its own entry
  await page.waitForTimeout(1100);
  await page.click('[data-dl="B"][data-d="-1"]');
  await page.click("#dkSave");
  await expect(li).toHaveCount(3);

  // going back is an ordinary unsaved change: Reset undoes it, and nothing is lost
  await page.click('[data-hback="2"]');
  await expect(page.locator("#dkState")).toContainText("unsaved changes");
  expect(await page.evaluate(() => [DK.lands.B, DK.cards.find(c => c.name === "Kill 3").n])).toEqual([24, 4]);
  await page.click('[data-hback="1"]'); // refuses to throw away unsaved work
  await expect(page.locator("#toast")).toContainText("Save or reset your changes first");
  await page.click("#dkReset");
  expect(await page.evaluate(() => DK.lands.B)).toBe(25);

  // deleting the deck clears its history too
  await page.click("#dkDel"); await page.click("#dkDel");
  await expect.poll(() => versions(page).length).toBe(0);
});

test("history works signed out, renaming a deck isn't a change, and undoing in the same sitting leaves no trace", async ({ page }) => {
  await world(page);
  await openApp(page, { items: own(), extra: { "spellbinder.decks": [good()] } });
  await page.click("#deckBtn"); await page.click('[data-open="deck:mb"]');
  await page.fill("#dkName", "Rat Pack"); await page.click("#dkSave");
  await page.click("[data-hist]");
  await expect(page.locator("#dkHist li")).toHaveCount(1);
  expect(await page.evaluate(() => Date.now() - HV[0].at)).toBeGreaterThan(9 * DAY); // from when it was last changed, not from the rename
  await page.click('[data-dl="B"][data-d="1"]'); await page.click("#dkSave");
  await expect(page.locator("#dkHist li")).toHaveCount(2);
  await page.click('[data-dl="B"][data-d="-1"]'); await page.click("#dkSave");
  await expect(page.locator("#dkHist li")).toHaveCount(1);
});

test("Goldfish's Test me hides the advice until you choose, then marks it and keeps score", async ({ page }) => {
  await world(page);
  await openApp(page, { items: own(), extra: { "spellbinder.decks": [good()] } });
  await page.click("#deckBtn"); await page.click('[data-open="deck:mb"]'); await page.click("#dkFish");
  await page.click("#fTest");
  const deal = n => page.evaluate(n => { const l = FS.all.filter(fIsLand), s = FS.all.filter(x => !fIsLand(x)); FS.hand = [...l.slice(0, n), ...s.slice(0, 7 - n)]; FS.last = null; FS.kept = false; FS.mull = 0; drawFish(); }, n);
  await deal(0);
  await expect(page.locator(".fverdict")).toHaveCount(1);
  await expect(page.locator(".fverdict")).toContainText("Would you keep this?");
  await expect(page.locator(".fverdict")).not.toContainText(/Mulligan|Only 0/);
  await page.click("#fKeep"); // no lands: wrong
  await expect(page.locator(".fverdict")).toContainText("Most players would mulligan it. Only 0 lands");
  await expect(page.locator(".ftest")).toContainText("0 of 1 right");
  await deal(3);
  await page.click("#fMull"); // three lands and cheap rats: also wrong
  await expect(page.locator(".fverdict").first()).toContainText("Last hand: you mulliganed");
  await expect(page.locator(".fverdict").first()).toContainText("Most players would keep it.");
  await deal(3);
  await page.click("#fKeep");
  await expect(page.locator(".fverdict")).toContainText("Good call.");
  await expect(page.locator(".ftest")).toContainText("1 of 3 right");
  await axe(page);
  await page.reload();
  expect(await page.evaluate(() => [fishTest, fishCalls])).toEqual([true, [0, 0, 1]]); // remembered
});
