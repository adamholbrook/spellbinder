// Deck builder: only your own cards, never more copies than you own, lands that fit the colours.
const { test, expect } = require("@playwright/test");
const { FakeScryfall, world, openApp } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

function collection() {
  const items = [];
  for (let i = 0; i < 8; i++) items.push(item(sfCard({ name: `Angel ${i}`, colors: ["W"], type: "Creature — Angel", keywords: ["Flying"], cmc: 2 + (i % 5) }), { qty: 2 }));
  for (let i = 0; i < 6; i++) items.push(item(sfCard({ name: `Knight ${i}`, colors: ["W"], type: "Creature — Human Knight", cmc: 1 + (i % 3) }), { qty: 3 }));
  for (let i = 0; i < 6; i++) items.push(item(sfCard({ name: `Goblin ${i}`, colors: ["R"], type: "Creature — Goblin", cmc: 1 + (i % 2) }), { qty: 4 }));
  const smite = item(sfCard({ name: "Smite", colors: ["W"], type: "Instant", cmc: 1 }), { qty: 4 }); smite.card.roles = ["removal"]; items.push(smite);
  const foundry = item(sfCard({ name: "Sacred Foundry", colors: [], type: "Land — Mountain Plains", cmc: 0, produced: ["R", "W"] }), { qty: 2 }); items.push(foundry);
  return items;
}
const worth = [sfCard({ name: "Cheap Angel", colors: ["W"], type: "Creature — Angel", eur: 0.2, oracle: "Flying" }), sfCard({ name: "Rugged Highlands", colors: [], type: "Land", produced: ["R", "W"], eur: 0.2 })];

test("builds a 60-card deck from your own cards, within the copies you own", async ({ page }) => {
  await world(page, { scryfall: new FakeScryfall({ cards: worth }) });
  await openApp(page, { items: collection() });
  await page.click("#deckBtn");
  await page.click('[data-pc="W"]');
  await page.fill("#dkTheme", "angels");
  await page.click("#dkGo");
  const deck = await page.evaluate(() => ({ total: deckInfo(DK).total, over: DK.cards.filter(c => c.n > pool().get(fname(c.name)).owned).length, angels: DK.cards.filter(c => c.name.startsWith("Angel")).length, red: DK.cards.filter(c => c.name.startsWith("Goblin")).length }));
  expect(deck).toEqual({ total: 60, over: 0, angels: 8, red: 0 });
  await expect(page.locator(".dtips")).toBeVisible();
});

test("two-colour decks use dual lands you own, and suggestions open the card", async ({ page }) => {
  await world(page, { scryfall: new FakeScryfall({ cards: worth }) });
  await openApp(page, { items: collection() });
  await page.click("#deckBtn");
  await page.click('[data-pc="W"]'); await page.click('[data-pc="R"]');
  await page.click("#dkGo");
  expect(await page.evaluate(() => DK.cards.find(c => c.name === "Sacred Foundry")?.n)).toBe(2);
  expect(await page.evaluate(() => deckInfo(DK).total)).toBe(60);
  await expect(page.locator(".lsym img")).toHaveCount(2); // Plains and Mountain symbols, not empty circles
  await expect(page.locator("#dkLands")).toContainText("Rugged Highlands");

  const view = page.locator("#deckView");
  await view.evaluate(v => (v.scrollTop = v.scrollHeight));
  const y = await view.evaluate(v => v.scrollTop);
  await page.locator("#dkWorth [data-wv]").first().click();
  await expect(page.locator("#editDlg")).toBeVisible();
  await page.click("#editDlg [data-close]");
  expect(await view.evaluate(v => v.scrollTop)).toBe(y); // stays where you were reading
});

test.describe("deck tips", () => {
  const tips = (page, deck) => page.evaluate(d => deckTips(cleanDeck(d), deckInfo(cleanDeck(d))), deck);
  const owned = Array.from({ length: 12 }, (_, i) => item(sfCard({ name: `Red ${i}`, colors: ["R"], type: i < 8 ? "Creature — Goblin" : "Instant", cmc: 1 + (i % 4) }), { qty: 4 }));
  for (const o of owned.slice(8)) o.card.roles = ["removal"];
  const cards = owned.map((o, i) => ({ name: o.card.name, cid: o.card.id, n: i === 11 ? 2 : 3, why: "From the box" })); // 35 spells

  test.beforeEach(async ({ page }) => { await world(page); await openApp(page, { items: owned }); });

  test("a full 35-spell, 25-land deck isn't called short (regression)", async ({ page }) => {
    const t = await tips(page, { id: "deck:x", kind: "deck", name: "Game Night Red", cols: ["R"], size: 60, lands: { R: 25 }, cards });
    expect(t.join(" ")).not.toMatch(/short|fit/);
    expect(t[0]).toContain("exactly as it comes in the box");
  });

  test("a deck that really is short says by how much, in plain words", async ({ page }) => {
    const t = await tips(page, { id: "deck:y", kind: "deck", name: "Mine", cols: ["R"], theme: "goblins", size: 60, lands: { R: 20 }, cards: cards.slice(0, 6).map(c => ({ ...c, why: "" })) });
    expect(t[0]).toBe('It\'s 22 cards short of 60 (38 so far). Add cards you own from "Add from your collection" below, or a few more lands. Leaving out the "goblins" theme or adding a colour gives the builder more to choose from.');
    expect(t.join(" ")).toContain("20 lands is on the low side. Most 60-card decks play 23–26");
  });
});
