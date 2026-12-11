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
