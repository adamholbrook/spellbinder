// Pre-made decks: add a whole boxed deck, then take it back out without ever going below zero.
const { test, expect } = require("@playwright/test");
const { FakeScryfall, world, openApp } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

const abaddon = sfCard({ name: "Abaddon the Despoiler", set: "40k", num: 2, colors: ["U", "B", "R"], type: "Legendary Creature — Astartes", eur: 5 });
const mountain = sfCard({ name: "Mountain", set: "40k", num: 315, colors: [], type: "Basic Land — Mountain", eur: 0.1, finishes: ["nonfoil"] });
const terminator = sfCard({ name: "Chaos Terminator", set: "40k", num: 30, colors: ["B"], eur: 0.5, finishes: ["nonfoil"] });
const token = sfCard({ name: "Token Thing", set: "40k", num: "T1", colors: [], finishes: ["nonfoil"] });
const precons = {
  "index.json": [{ id: "40k-the-ruinous-powers", name: "The Ruinous Powers", type: "Commander Deck", code: "40k", date: "2022-10-07", n: 5, face: "Abaddon the Despoiler" }],
  "40k-the-ruinous-powers.json": { name: "The Ruinous Powers", cards: [[abaddon.id, 1, 1, "c", "Abaddon the Despoiler"], [mountain.id, 3, 0, "m", "Mountain"], [terminator.id, 1, 0, "m", "Chaos Terminator"], [token.id, 1, 0, "s", "Token Thing"]] },
};
const owned = page => page.evaluate(() => own().map(i => `${i.card.name}|${i.finish}|${i.qty}|${(i.tags || []).join(",")}`).sort());

test.beforeEach(async ({ page }) => {
  await world(page, { scryfall: new FakeScryfall({ cards: [abaddon, mountain, terminator, token] }), precons });
  await openApp(page, { items: [item(terminator, { id: "already-mine" })] }); // one Terminator owned before the deck
  await page.click("#addBtn");
  await page.click("#preBtn");
});

test("find a deck by its commander, preview it, and add it in one go", async ({ page }) => {
  await page.fill("#prQ", "abaddon");
  await page.click("[data-pr]");
  await expect(page.locator("#preView")).toContainText("5 cards");
  await page.click("#pvAdd");
  expect(await owned(page)).toEqual(["Abaddon the Despoiler|foil|1|The Ruinous Powers", "Chaos Terminator|nonfoil|2|The Ruinous Powers", "Mountain|nonfoil|3|The Ruinous Powers"]);
  expect(await page.evaluate(() => D.list.map(d => [d.name, d.lands.R]))).toEqual([["The Ruinous Powers", 3]]);
});

test("removing a deck never takes a card below zero, and keeps copies you already had", async ({ page }) => {
  await page.fill("#prQ", "ruinous");
  await page.click("[data-pr]");
  await page.click("#pvAdd");
  // You remove Abaddon by hand (down to 0) and give away two of the three Mountains...
  await page.evaluate(() => {
    const ab = own().find(i => i.card.name === "Abaddon the Despoiler"); S.items = S.items.filter(i => i !== ab); queue(ab.id, "del");
    own().find(i => i.card.name === "Mountain").qty = 1; changed();
  });
  // ...then remove the whole deck.
  await page.click("[data-prdel]"); await page.click("[data-prdel]");
  await expect(page.locator("#toast")).toContainText("Removed 2 cards"); // 1 Terminator + the 1 Mountain left; nothing goes negative
  expect(await owned(page)).toEqual(["Chaos Terminator|nonfoil|1|"]);
  expect(await page.evaluate(() => [D.list.length, PRE.added.length])).toEqual([0, 0]);
});

test("a pasted list from Moxfield or Arena works too, and unknown cards are skipped", async ({ page }) => {
  await page.fill("#prName", "My paste");
  await page.fill("#prPaste", "Commander\n1 Abaddon the Despoiler (40K) 2 *F*\n\nDeck\n2x Chaos Terminator\n4 Mountain\n1 Not A Real Card\nSideboard\n1 Token Thing");
  await page.click("#prGoPaste");
  await expect(page.locator("#preView")).toContainText("Couldn't find 1 card on Scryfall: Not A Real Card");
  await expect(page.locator("#pvAdd")).toHaveText("Add 7 cards to my collection");
});

test.describe("signed in", () => {
  // Regression: a 387-card box (Foundations Starter Collection) was too big for one database row and failed with a 400.
  test("a very large box is saved across several rows, survives a reload, and removes cleanly", async ({ page }) => {
    const { FakeSupabase, signIn } = require("../helpers/world");
    const big = Array.from({ length: 300 }, (_, i) => sfCard({ name: `Box Card ${i}`, set: "fdn", num: i + 1, finishes: ["nonfoil", "foil"] }));
    const sb = new FakeSupabase();
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await world(page, { scryfall: new FakeScryfall({ cards: big }), supabase: sb, precons: {
      "index.json": [{ id: "fdn-starter-collection", name: "Starter Collection", type: "Box Set", code: "fdn", date: "2024-11-15", n: 300, face: "Box Card 0" }],
      "fdn-starter-collection.json": { name: "Starter Collection", cards: big.map((c, i) => [c.id, 1, i < 26 ? 1 : 0, "m", c.name]) } } });
    await page.goto("/index.html");
    await signIn(page);
    await page.click("#addBtn"); await page.click("#preBtn");
    await page.fill("#prQ", "starter collection");
    await page.click("[data-pr]");
    await expect(page.locator("#preView")).toContainText("300 cards");
    await page.click("#pvAdd");
    await expect(page.locator("#toast")).toContainText("Added 300 cards");

    const rows = sb.T.games.filter(r => r.id.startsWith("precon:"));
    expect(rows.length).toBe(3); // 100 cards per row
    expect(rows.every(r => JSON.stringify(r.data).length < 16000)).toBe(true);
    expect(sb.T.games.some(r => r.id.startsWith("deck:"))).toBe(false); // a 300-card box isn't saved as a playable deck
    expect(await page.evaluate(() => own().filter(i => i.finish === "foil").length)).toBe(26);

    await page.reload();
    await page.waitForFunction(() => typeof user !== "undefined" && user);
    await page.click("#addBtn"); await page.click("#preBtn");
    await expect(page.locator("#preView .prrow").first()).toContainText("300 cards");
    await page.click("[data-prdel]"); await page.click("[data-prdel]");
    await expect(page.locator("#toast")).toContainText("Removed 300 cards");
    expect(sb.T.games.filter(r => r.id.startsWith("precon:"))).toEqual([]);
  });
});
