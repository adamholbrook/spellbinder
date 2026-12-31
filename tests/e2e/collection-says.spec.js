// "Your collection says…" adapts to collection size: new players get "can I build a deck yet?",
// big collections get their best decks, tribes, Commander options and spare copies.
const { test, expect } = require("@playwright/test");
const { world, openApp } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

const card = (o, qty = 1, roles = []) => { const it = item(sfCard(o), { qty }); it.card.roles = roles; return it; };

test("a new player hears how close they are to a deck and what to get next", async ({ page }) => {
  const items = [];
  for (let i = 0; i < 10; i++) items.push(card({ name: `Goblin ${i}`, colors: ["R"], type: "Creature — Goblin", cmc: 3 }, 2));
  items.push(card({ name: "Shock", colors: ["R"], type: "Instant", cmc: 1 }, 2, ["removal"]));
  await world(page);
  await openApp(page, { items, extra: { "spellbinder.says": "1" } });
  const says = page.locator("#says");
  await expect(says).toContainText("You've got 22 cards. Your strongest colours are Red, with 22 playable cards");
  await expect(says).not.toContainText("40-card quick-play deck works already"); // 22 is just short of the ~23 a 40-card deck needs
  await expect(says).toContainText("14 more and it's a full deck");
  await expect(says).toContainText("What would help most: removal");
  await expect(says).toContainText("Basic lands (Plains, Islands and so on) are free");
});

test("a big collection gets its best decks, tribes, Commander options and spare copies", async ({ page }) => {
  const items = [];
  const cols = ["W", "U", "B", "R", "G"];
  for (let i = 0; i < 160; i++) items.push(card({ name: `Spell ${i}`, colors: [cols[i % 5]], type: i % 3 ? "Creature — Human Soldier" : "Instant", cmc: 1 + (i % 5) }, 4, i % 3 ? [] : ["removal"]));
  for (let i = 0; i < 14; i++) items.push(card({ name: `Dragon ${i}`, colors: ["R"], type: "Creature — Dragon", cmc: 5 }, 1));
  items.push(card({ name: "Legendary Leader", colors: ["W", "U", "B", "R", "G"], type: "Legendary Creature — Avatar", cmc: 5 }, 1));
  items.push(card({ name: "Bulk Common", colors: ["G"], type: "Creature — Elf", cmc: 1 }, 12));
  await world(page);
  await openApp(page, { items, extra: { "spellbinder.says": "1" } });
  const says = page.locator("#says");
  await expect(says).toContainText(/^Your collection says…/);
  await expect(says).toContainText(/\d[\d,]* cards, \d+ different spells\. You can build \d+ different full decks/);
  const list = name => says.locator(".sayg > div", { has: page.getByRole("heading", { name }) });
  await expect(list("Best decks to build").locator(".sayr")).toHaveCount(3);
  await expect(list("Tribes with enough for a deck").locator(".sayr", { hasText: "Dragon" })).toContainText("14 different");
  await expect(list("Possible Commander decks")).toContainText("Legendary Leader"); await expect(list("Possible Commander decks").locator("[data-blead]")).toHaveCount(1);
  await expect(says).toContainText("8 cards beyond a playset of 4");
  await expect(says).not.toContainText("healthy number"); // no more stating the obvious

  await says.locator("[data-bt='dragon']").click(); // "Build it" next to the Dragon tribe
  await expect(page.locator("#deckDlg")).toBeVisible();
  expect(await page.evaluate(() => DK.theme)).toBe("dragon");
});
