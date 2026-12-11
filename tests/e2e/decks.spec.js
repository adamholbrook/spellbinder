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
