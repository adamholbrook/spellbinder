// Getting cards in fast: importing a deck from Archidekt (with its sideboard) into Decks, and adding cards to your
// collection by voice or from a typed / dictated list.
const { test, expect } = require("@playwright/test");
const { FakeScryfall, world, openApp } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

const cards = [
  sfCard({ name: "Rocco, Street Chef", set: "mat", num: 44, colors: ["R", "G", "W"], type: "Legendary Creature — Elf Druid", cmc: 3 }),
  sfCard({ name: "Sol Ring", set: "cmm", num: 400, colors: [], type: "Artifact", cmc: 1 }),
  sfCard({ name: "Lightning Bolt", set: "2xm", num: 117, colors: ["R"], type: "Instant", cmc: 1 }),
  sfCard({ name: "Serra Angel", set: "fdn", num: 147, colors: ["W"], type: "Creature — Angel", cmc: 5 }),
  sfCard({ name: "Mountain", set: "fdn", num: 279, colors: [], type: "Basic Land — Mountain", cmc: 0 }),
  sfCard({ name: "Forest", set: "fdn", num: 281, colors: [], type: "Basic Land — Forest", cmc: 0 }),
];
const archidekt = [
  "1x Rocco, Street Chef (mat) 44 [Commander{top}]",
  "1x Sol Ring (cmm) 400 [Ramp]",
  "1x Lightning Bolt (2xm) 117 [Removal]",
  "10x Mountain (fdn) 279 [Land]",
  "8x Forest (fdn) 281 [Land]",
  "1x Serra Angel (fdn) 147 [Maybeboard{noDeck}{noPrice}]",
  "1x Totally Made Up Card (xyz) 1 [Fun]",
].join("\n");

test("import an Archidekt deck: commander named, basics become land counts, maybeboard becomes the sideboard", async ({ page }) => {
  await world(page, { scryfall: new FakeScryfall({ cards }) });
  await openApp(page, { items: [item(cards[1])] }); // you own a Sol Ring
  await page.click("#deckBtn");
  await page.click(".dimport summary");
  await page.fill("#dkImpText", archidekt);
  await page.click("#dkImpGo");
  await expect(page.locator("#dkName")).toHaveValue("Rocco, Street Chef");
  const d = await page.evaluate(() => ({ size: DK.size, cols: DK.cols, lands: DK.lands, cards: DK.cards.map(c => [c.name, c.n, c.why]), side: DK.side.map(c => [c.name, c.n]) }));
  expect(d.size).toBe(100);
  expect(d.cols).toEqual(["R", "G", "W"]); // the commander's colours
  expect(d.lands).toMatchObject({ R: 10, G: 8 });
  expect(d.cards).toEqual([["Rocco, Street Chef", 1, "Commander"], ["Sol Ring", 1, ""], ["Lightning Bolt", 1, ""]]);
  expect(d.side).toEqual([["Serra Angel", 1]]);
  await expect(page.locator("#toast")).toContainText("Couldn't find 1: Totally Made Up Card");
  expect(await page.evaluate(() => S.items.length)).toBe(1); // nothing added to your collection
  await expect(page.locator(".drow.need", { hasText: "Lightning Bolt" })).toBeVisible(); // not owned: greyed
  await expect(page.locator(".drow:not(.need)", { hasText: "Sol Ring" })).toBeVisible();

  // swap cards between deck and sideboard
  await page.locator('.dside [data-dmain="Serra Angel"]').click();
  await page.locator('[data-dside="Lightning Bolt"]').first().click();
  const after = await page.evaluate(() => ({ main: DK.cards.map(c => c.name), side: DK.side.map(c => c.name) }));
  expect(after).toEqual({ main: ["Rocco, Street Chef", "Sol Ring", "Serra Angel"], side: ["Lightning Bolt"] });
  await page.click("#dkSave");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("spellbinder.decks"))[0].side)).toEqual([expect.objectContaining({ name: "Lightning Bolt", n: 1 })]);
  expect(await page.evaluate(() => flags().deckimp)).toBe(1);
});

test("type in a deck you've built and tick 'these are my cards': it lands in Decks and the collection, only the copies you're missing", async ({ page }) => {
  await world(page, { scryfall: new FakeScryfall({ cards }) });
  await openApp(page, { items: [item(cards[2], { qty: 1 })] }); // you've already logged one Lightning Bolt
  await page.click("#deckBtn");
  await page.click(".dimport summary");
  await page.fill("#dkImpName", "Boros burn");
  await page.fill("#dkImpText", "4 Lightning Bolt\n2 Serra Angel\n1 Sol Ring\n10 Mountain\n\nSideboard\n1 Rocco, Street Chef");
  await page.check("#dkImpMine");
  await page.click("#dkImpGo");
  await expect(page.locator("#dkName")).toHaveValue("Boros burn");
  await expect(page.locator("#toast")).toContainText("added 7 cards you didn't have yet to your collection");
  const own = await page.evaluate(() => Object.fromEntries(S.items.map(i => [i.card.name, i.qty])));
  // 3 more Bolts (not 4), both Angels, the Sol Ring and the sideboard card; no Mountains
  expect(own).toEqual({ "Lightning Bolt": 4, "Serra Angel": 2, "Sol Ring": 1, "Rocco, Street Chef": 1 });
  await expect(page.locator(".drow.need")).toHaveCount(0); // so nothing in the deck shows as missing
});

test("deck import leaves the collection alone unless you say they're your cards", async ({ page }) => {
  await world(page, { scryfall: new FakeScryfall({ cards }) });
  await openApp(page);
  await page.click("#deckBtn");
  await page.click(".dimport summary");
  await page.fill("#dkImpText", "4 Lightning Bolt");
  await page.click("#dkImpGo");
  await expect(page.locator("#dkName")).toHaveValue("Imported deck");
  expect(await page.evaluate(() => S.items.length)).toBe(0);
});

test("add cards from a typed or dictated list: quantities and foil understood, misses flagged, then add them all", async ({ page }) => {
  await world(page, { scryfall: new FakeScryfall({ cards }) });
  await openApp(page);
  await page.click("#addBtn");
  await page.click("#bulkBtn");
  await page.fill("#bText", "3 Lightning Bolt\nsol ring foil\nflibbertigibbet");
  await page.click("#bFind");
  await expect(page.locator(".bq.ok")).toHaveCount(2);
  await expect(page.locator(".bq.none")).toContainText("flibbertigibbet");
  const bolt = page.locator(".bq", { hasText: "Lightning Bolt" });
  await expect(bolt.locator(".qc span")).toHaveText("3");
  await expect(page.locator(".bq", { hasText: "Sol Ring" }).locator(".bfoil")).toHaveClass(/on/);
  await bolt.locator('[data-bn="1"]').click(); // you can fix a count before adding
  await page.click("#bGo");
  const col = await page.evaluate(() => S.items.map(i => [i.card.name, i.qty, i.finish]).sort());
  expect(col).toEqual([["Lightning Bolt", 4, "nonfoil"], ["Sol Ring", 1, "foil"]]);
  await expect(page.locator(".bq")).toHaveCount(1); // only the miss is left to sort out
});

test("add cards by voice: say a name, pause, and it lands in the list", async ({ page }) => {
  // A stand-in for the browser's speech recognition, so the test can "speak"
  await page.addInitScript(() => {
    window.SpeechRecognition = class { constructor() { window.__rec = this; } start() { this.on = true; } stop() { this.on = false; } };
    window.__say = t => window.__rec.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: t }], { isFinal: true })] });
  });
  await world(page, { scryfall: new FakeScryfall({ cards }) });
  await openApp(page);
  await page.click("#addBtn");
  await page.click("#bulkBtn");
  await page.click("#bMic");
  await expect(page.locator("#bMic")).toHaveText(/Stop listening/);
  await page.evaluate(() => { __say("three lightning bolt"); __say("Serra angel foil"); __say("um next sol ring"); });
  await expect(page.locator(".bq.ok")).toHaveCount(3);
  await expect(page.locator(".bq", { hasText: "Lightning Bolt" }).locator(".qc span")).toHaveText("3");
  await expect(page.locator(".bq", { hasText: "Serra Angel" }).locator(".bfoil")).toHaveClass(/on/);
  await page.click("#bMic");
  expect(await page.evaluate(() => window.__rec.on)).toBe(false);
  await page.click("#bGo");
  expect(await page.evaluate(() => S.items.reduce((a, i) => a + i.qty, 0))).toBe(5);
  expect(await page.evaluate(() => flags().bulk)).toBe(1);
});

test("in Brave (speech switched off) there's no dead mic button: it explains and offers the list box", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "brave", { value: { isBrave: () => Promise.resolve(true) } });
    window.webkitSpeechRecognition = class { start() { this.onerror?.({ error: "network" }); } }; // what Brave really does
  });
  await world(page, { scryfall: new FakeScryfall({ cards }) });
  await openApp(page);
  await page.click("#addBtn");
  await page.click("#bulkBtn");
  await expect(page.locator("#bMic")).toHaveCount(0);
  await expect(page.locator("#bulk")).toContainText("Brave turns off the speech recognition");
  await page.fill("#bText", "sol ring");
  await page.click("#bFind");
  await expect(page.locator(".bq.ok")).toHaveCount(1); // the list box still works
});

test("if a browser's speech service fails, listening stops cleanly with a reason instead of retrying forever", async ({ page }) => {
  await page.addInitScript(() => {
    window.__starts = 0;
    window.SpeechRecognition = class { constructor() { window.__rec = this; } start() { window.__starts++; } stop() {} abort() {} };
  });
  await world(page, { scryfall: new FakeScryfall({ cards }) });
  await openApp(page);
  await page.click("#addBtn");
  await page.click("#bulkBtn");
  await page.click("#bMic");
  await page.evaluate(() => { __rec.onerror({ error: "network" }); __rec.onend(); });
  await expect(page.locator(".bfail")).toContainText("couldn't reach its speech recognition service");
  await expect(page.locator("#bMic")).toHaveCount(0);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.__starts)).toBe(1); // no restart loop
  await expect(page.locator("#bText")).toBeFocused();
});
