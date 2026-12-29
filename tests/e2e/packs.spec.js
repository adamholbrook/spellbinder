// Pack log: record what you paid and pulled; the cards go into your collection.
const { test, expect } = require("@playwright/test");
const { FakeScryfall, world, openApp } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

test("logging a pack adds the pulls and shows whether it paid for itself", async ({ page }) => {
  const set = Array.from({ length: 12 }, (_, i) => sfCard({ name: i === 3 ? "Jackpot Dragon" : `Pull ${i}`, set: "fdn", set_name: "Foundations", num: i + 1, eur: i === 3 ? 14 : 0.3 }));
  await world(page, { scryfall: new FakeScryfall({ cards: set, sets: [{ code: "fdn", name: "Foundations", size: 12, type: "core", released: "2024-11-15" }] }) });
  await openApp(page);
  await page.click("#addBtn");
  await page.click("#packBtn");
  await page.click("[data-pknew=pack]");
  await page.fill("#pkSet", "Foundations");
  await page.dispatchEvent("#pkSet", "change");
  await expect(page.locator(".pkres button")).toHaveCount(12);
  await page.fill("#pkPaid", "4.50"); await page.dispatchEvent("#pkPaid", "change");
  await page.locator(".pkres button", { hasText: "Jackpot Dragon" }).click();
  await page.locator(".pkres button", { hasText: "Pull 0" }).click();
  await expect(page.locator(".pkform")).toContainText("+£9.80");
  await page.click("#pkSave");
  await expect(page.locator("#packView")).toContainText("Best pull: Jackpot Dragon");
  expect(await page.evaluate(() => own().map(i => i.card.name).sort())).toEqual(["Jackpot Dragon", "Pull 0"]);
});

const foundations = [
  sfCard({ name: "Jackpot Dragon", set: "fdn", set_name: "Foundations", num: 1, eur: 14 }), // foil 42
  sfCard({ name: "Common Bear", set: "fdn", set_name: "Foundations", num: 2, eur: 0.3 }), // foil 0.90
  sfCard({ name: "Plain Only", set: "fdn", set_name: "Foundations", num: 3, eur: 0.2, finishes: ["nonfoil"] }),
];
const shop = page => world(page, { scryfall: new FakeScryfall({ cards: foundations, sets: [{ code: "fdn", name: "Foundations", size: 3, type: "core", released: "2024-11-15" }] }) });
const mine = page => page.evaluate(() => own().map(i => [i.card.name, i.finish, i.qty]).sort());

test("a foil pull is logged as a foil, at the foil price, and two of a card can be one of each", async ({ page }) => {
  await shop(page); await openApp(page);
  await page.evaluate(() => $("packBtn").click()); await page.click("[data-pknew=pack]");
  await page.fill("#pkSet", "Foundations"); await page.dispatchEvent("#pkSet", "change");
  const card = n => page.locator(".pkres button", { hasText: n }), row = n => page.locator(".pkform .drow", { hasText: n });
  await expect(card("Common Bear")).toContainText("£0.30");
  await page.click('[data-pkind="1"]'); await expect(page.locator('[data-pkind="1"]')).toBeFocused();
  await expect(card("Common Bear")).toContainText("£0.90"); await expect(card("Plain Only")).toContainText("No foil · £0.20");
  await card("Common Bear").click(); await card("Plain Only").click();
  await page.click('[data-pkind=""]');
  await card("Jackpot Dragon").click(); await card("Jackpot Dragon").click();
  await expect(row("Common Bear").locator(".pkfin")).toHaveAttribute("aria-pressed", "true");
  await row("Jackpot Dragon").locator(".pkfin").click(); // one of the two
  await expect(row("Jackpot Dragon")).toHaveCount(2);
  await expect(page.locator(".pkform")).toContainText("Pulled £57.10");
  await page.click("#pkSave");
  await expect(page.locator(".pkrow")).toContainText("4 cards");
  expect(await mine(page)).toEqual([["Common Bear", "foil", 1], ["Jackpot Dragon", "foil", 1], ["Jackpot Dragon", "nonfoil", 1], ["Plain Only", "nonfoil", 1]]);
});

test("opening a logged pack shows every card with its price, best first; cards open, and a wrong finish can be put right", async ({ page }) => {
  await shop(page);
  const [dragon, bear, plain] = foundations, c = (x, o = {}) => ({ id: x.id, name: x.name, finish: "nonfoil", n: 1, img: x.image_uris.normal, v: +x.prices.eur, ...o });
  await openApp(page, {
    items: [item(dragon), item(bear, { qty: 3 })], // the third card has since gone
    extra: { "spellbinder.packs": [{ id: "pack:a", kind: "pack", date: "2026-12-01", code: "fdn", setName: "Foundations", type: "Play booster", paid: 4.5, cards: [c(plain), c(bear, { v: 0.1 }), c(dragon)] }] },
  });
  await page.evaluate(() => $("packBtn").click());
  await page.locator(".pkrow").click({ position: { x: 200, y: 60 } }); // anywhere on it
  await expect(page.locator("#pkTitle")).toHaveText("Foundations");
  const tile = n => page.locator(".pkc", { hasText: n });
  await expect(page.locator(".pkc b")).toHaveText(["Jackpot Dragon", "Common Bear", "Plain Only"]);
  await expect(page.locator(".pksum")).toContainText("£14.50"); await expect(page.locator(".pksum")).toContainText("+£10.00");
  await expect(tile("Common Bear")).toContainText("£0.10 when logged"); await expect(tile("Plain Only")).toContainText("Not in your collection now");
  await page.locator('[data-pkc]', { hasText: "Jackpot Dragon" }).click();
  await expect(page.locator("#eTitle")).toHaveText("Jackpot Dragon"); await page.click("#eNext"); await expect(page.locator("#eTitle")).toHaveText("Common Bear");
  await page.locator("#editDlg [data-close]").first().click();
  // it was the foil: the pack and one copy in the collection change, the other two don't
  await tile("Common Bear").locator(".pkfin").click();
  await expect(tile("Common Bear")).toContainText("£0.90"); await expect(tile("Common Bear").locator(".pkfin")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".pksum")).toContainText("1 foil");
  expect(await mine(page)).toEqual([["Common Bear", "foil", 1], ["Common Bear", "nonfoil", 2], ["Jackpot Dragon", "nonfoil", 1]]);
  expect(await page.evaluate(() => JSON.parse(localStorage["spellbinder.packs"])[0].cards.map(c => [c.name, c.finish]))).toEqual([["Plain Only", "nonfoil"], ["Common Bear", "foil"], ["Jackpot Dragon", "nonfoil"]]);
  await tile("Common Bear").locator(".pkfin").click(); await expect(tile("Common Bear")).toContainText("£0.30"); // and back
  expect(await mine(page)).toEqual([["Common Bear", "nonfoil", 3], ["Jackpot Dragon", "nonfoil", 1]]);
  // one that isn't made in foil says so, and nothing changes
  await tile("Plain Only").locator(".pkfin").click(); await expect(page.locator("#toast")).toContainText("only comes as a regular card");
  await page.click("#pkBack"); await expect(page.locator("#pkTitle")).toHaveText("Packs"); await expect(page.locator(".pkrow")).toHaveCount(1);
});

test("Packs has its own button along the top, as well as in Add a card", async ({ page }) => {
  await shop(page); await openApp(page);
  await expect(page.locator("#packsTop")).toBeHidden(); await page.click("#packsBtn"); await expect(page.locator("#pkTitle")).toHaveText("Packs"); await page.locator("#packDlg [data-close]").click();
  await page.click("#addBtn"); await page.click("#packBtn"); await expect(page.locator("#pkTitle")).toHaveText("Packs");
});
