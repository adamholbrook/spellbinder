// The card popup: art, foil effect, rules text and how it opens and closes.
const { test, expect } = require("@playwright/test");
const { FakeScryfall, world, openApp } = require("../helpers/world");
const { sfCard, item, slim } = require("../helpers/cards");

test("foil shimmer follows the card you opened, not the previous one (regression)", async ({ page }) => {
  const a = sfCard({ name: "Plain Card" }), b = sfCard({ name: "Shiny Card" });
  await world(page);
  await openApp(page, { items: [item(a, { id: "plain" }), item(b, { id: "shiny", finish: "foil" })] });
  const isFoil = () => page.locator("#eArt").evaluate(el => el.classList.contains("isfoil"));
  for (const [id, want] of [["shiny", true], ["plain", false], ["shiny", true], ["plain", false]]) {
    await page.locator(`#grid [data-id="${id}"]`).click();
    expect(await isFoil()).toBe(want);
    await page.click("#editDlg [data-close]");
  }
});

test("explains rules text, keywords and official rulings", async ({ page }) => {
  const c = sfCard({ name: "Serra Angel", keywords: ["Flying", "Vigilance"], oracle: "Flying, vigilance" });
  const sf = new FakeScryfall({ cards: [c], rulings: { [c.id]: [{ published_at: "2020-01-01", comment: "It still has flying." }] } });
  await world(page, { scryfall: sf });
  await openApp(page, { items: [item(c)] });
  await page.locator("#grid .card").click();
  await expect(page.locator("#eRules")).toContainText("Flying, vigilance");
  await page.click('[data-kw="flying"]');
  await expect(page.locator("#kwx")).toContainText("Can only be blocked by creatures with flying or reach");
  await page.click("#rulD summary");
  await expect(page.locator("#rulL")).toContainText("It still has flying.");
});

test("the Add button doesn't move when rules text finishes loading", async ({ page }) => {
  const c = sfCard({ oracle: "Long text. ".repeat(60), keywords: ["Haste", "Trample"] });
  await world(page, { scryfall: new FakeScryfall({ cards: [c], delay: 400 }) });
  await openApp(page);
  await page.evaluate(card => openEdit({ card }), slim(c));
  const before = (await page.locator("#save").boundingBox()).y;
  await expect(page.locator("#eRules")).toContainText("Long text.");
  expect((await page.locator("#save").boundingBox()).y).toBe(before);
});

test("clicking outside the popup closes it; clicking inside doesn't", async ({ page }) => {
  await world(page);
  await openApp(page, { items: [item(sfCard())] });
  await page.locator("#grid .card").click();
  await page.click("#eTitle");
  await expect(page.locator("#editDlg")).toBeVisible();
  await page.mouse.click(5, 450);
  await expect(page.locator("#editDlg")).toBeHidden();
});

test("enlarged view steps through your cards", async ({ page }) => {
  await world(page);
  await openApp(page, { items: [item(sfCard({ name: "One", eur: 3 })), item(sfCard({ name: "Two", eur: 2 }))] });
  await page.locator("#grid .card").first().click();
  await page.click("#eArt");
  await expect(page.locator("#zTitle")).toHaveText("One");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#zTitle")).toHaveText("Two");
});

test("with a mouse, the enlarged card tilts under the pointer and settles when it leaves", async ({ page }) => {
  await world(page);
  await openApp(page, { items: [item(sfCard())] });
  await page.locator("#grid .card").first().click();
  await page.locator("#eArt").click();
  const card = page.locator("#zImg .zwrap");
  const b = await card.boundingBox();
  await page.mouse.move(b.x + b.width * 0.8, b.y + b.height * 0.2);
  await expect.poll(() => card.evaluate(el => el.style.transform)).toContain("rotateY");
  await page.mouse.move(2, 2);
  await expect.poll(() => card.evaluate(el => el.style.transform)).toBe("");
  await expect(page.locator("#zoomDlg")).toBeVisible();
});

test("symbols in the rules text sit in the line, not on lines of their own", async ({ page }) => {
  const c = sfCard({ name: "Swamp", colors: [], type: "Basic Land — Swamp", cmc: 0, oracle: "({T}: Add {B}.)" });
  await world(page, { scryfall: new FakeScryfall({ cards: [c] }) });
  await openApp(page, { items: [item(c)] });
  await page.locator("#grid .card").click();
  const text = page.locator("#eRules .ot");
  await expect(text.locator("img")).toHaveCount(2);
  const lines = await text.evaluate(p => p.getBoundingClientRect().height / parseFloat(getComputedStyle(p).lineHeight));
  expect(lines).toBeLessThan(1.5); // one line, not five
});
