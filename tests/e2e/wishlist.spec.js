// Wishlist: target prices, keeping it out of collection value, and moving cards across.
const { test, expect } = require("@playwright/test");
const { FakeScryfall, world, openApp } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

test("wishlist cards are separate from the collection and flag when under target", async ({ page }) => {
  const owned = sfCard({ name: "Owned", eur: 2 }), wanted = sfCard({ name: "Wanted", eur: 3 });
  await world(page);
  await openApp(page, { items: [item(owned), item(wanted, { wish: true, target: 5 })] });
  await expect(page.locator("#total")).toHaveText("£2.00");
  await expect(page.locator("#grid .card")).toHaveCount(1);

  await page.selectOption("#mode", "wish");
  await expect(page.locator("#grid .card")).toHaveCount(1);
  await expect(page.locator("#grid .price")).toContainText("Below target £5.00");
});

test("moving a wishlist card into the collection starts tracking its value", async ({ page }) => {
  const wanted = sfCard({ name: "Wanted", eur: 3 });
  await world(page);
  await openApp(page, { items: [item(wanted, { wish: true, target: 1 })] });
  await page.selectOption("#mode", "wish");
  await page.locator("#grid .card").click();
  await page.click("#moveBtn");
  await page.selectOption("#mode", "own");
  await expect(page.locator("#total")).toHaveText("£3.00");
  expect(await page.evaluate(() => [S.items[0].wish, S.items[0].wasWish])).toEqual([undefined, true]);
});

test("stars: wishlist card after card from search without leaving it, and a second tap takes one off", async ({ page }) => {
  const prints = [sfCard({ name: "Lightning Bolt", set: "lea", eur: 300, num: 1 }), sfCard({ name: "Lightning Bolt", set: "clu", eur: 0.8, num: 2 }), sfCard({ name: "Serra Angel", eur: 1 })];
  await world(page, { scryfall: new FakeScryfall({ cards: prints }) });
  await openApp(page);
  await page.click("#addBtn");
  await page.fill("#q", "lightning");
  await page.click('[data-qm="wish"]'); // the default is + Collection
  await page.locator('#sugg [data-nm="Lightning Bolt"]').click(); // straight from the name: the cheapest printing
  await expect(page.locator('#sugg [data-nm="Lightning Bolt"]')).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => page.evaluate(() => wishes().map(i => i.card.code))).toEqual(["clu"]);
  await page.fill("#q", "serra");
  await page.locator('#sugg [data-nm="Serra Angel"]').click();
  await expect.poll(() => page.evaluate(() => wishes().length)).toBe(2);
  await expect(page.locator("#addDlg")).toBeVisible();

  await page.fill("#q", "lightning");
  await page.locator('#sugg [data-name="Lightning Bolt"]').click();
  await expect(page.locator("#prints .star")).toHaveCount(2);
  await expect(page.locator('#prints .star[aria-pressed="true"]')).toHaveCount(1); // stars on printings mean that printing
  await page.locator('#prints .star[aria-pressed="true"]').click();
  expect(await page.evaluate(() => wishes().map(i => i.card.name))).toEqual(["Serra Angel"]);
});

test("how many you want: set it on the card, targets stay per copy, a star won't bin it by accident, and buying some keeps the rest", async ({ page }) => {
  const c = sfCard({ name: "Wanted", eur: 3 });
  await world(page, { scryfall: new FakeScryfall({ cards: [c] }) });
  await openApp(page, { items: [item(c, { wish: true, target: 5 })] });
  await page.selectOption("#mode", "wish");
  await page.locator("#grid .card").click();
  await expect(page.locator("#qTxt")).toHaveText("How many you want");
  for (let i = 0; i < 3; i++) await page.click('[data-qs="1"]');
  await page.click("#save");
  await expect(page.locator("#grid .qty")).toHaveText("×4");
  await expect(page.locator("#grid .price")).toContainText("£3.00 each");
  await expect(page.locator("#grid .price")).toContainText("Below target £5.00"); // £3 each, not £12

  await page.click("#addBtn");
  await page.fill("#q", "wanted");
  await page.locator('#sugg [data-nm="Wanted"]').click();
  await expect(page.locator("#toast")).toContainText("Tap again to take it off");
  expect(await page.evaluate(() => wishes().length)).toBe(1);
  await page.keyboard.press("Escape");

  await page.locator("#grid .card").click();
  await page.fill("#n", "1");
  await page.click("#moveBtn");
  expect(await page.evaluate(() => [own().map(i => i.qty), wishes().map(i => i.qty)])).toEqual([[1], [3]]);
});

test("paste a whole list straight onto the wishlist, with numbers; the collection isn't touched", async ({ page }) => {
  const cards = [sfCard({ name: "Lightning Bolt", eur: 1 }), sfCard({ name: "Sol Ring", eur: 2 })];
  await world(page, { scryfall: new FakeScryfall({ cards }) });
  await openApp(page, { items: [item(cards[1], { wish: true })] });
  await page.selectOption("#mode", "wish");
  await page.click("#addBtn");
  await page.click("#bulkBtn");
  await expect(page.locator('[data-bd="wish"]')).toHaveAttribute("aria-pressed", "true"); // opened from the wishlist
  await page.click('[data-bd="own"]');
  await page.fill("#bText", "4 Lightning Bolt\nSol Ring");
  await page.click('[data-bd="wish"]');
  await expect(page.locator("#bText")).toHaveValue("4 Lightning Bolt\nSol Ring"); // switching keeps what you typed
  await page.click("#bFind");
  await expect(page.locator("#bGo")).toHaveText("Add 5 cards to your wishlist");
  await page.click("#bGo");
  await expect(page.locator("#toast")).toHaveText("Added 5 cards to your wishlist");
  expect(await page.evaluate(() => [own().length, Object.fromEntries(wishes().map(i => [i.card.name, i.qty]))])).toEqual([0, { "Lightning Bolt": 4, "Sol Ring": 2 }]);
});
