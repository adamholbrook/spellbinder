// The core loop: find a card, pick the exact printing, add it, and see its value.
const { test, expect } = require("@playwright/test");
const { FakeScryfall, world, openApp, popoverOpen } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

test.describe("Adding cards", () => {
  test("search, choose a printing and add it to the collection", async ({ page }) => {
    const sf = new FakeScryfall({ cards: [
      sfCard({ name: "Serra Angel", set: "fdn", set_name: "Foundations", num: 147, eur: 0.1 }),
      sfCard({ name: "Serra Angel", set: "pw24", set_name: "Wizards Play Network 2024", num: 1, eur: 2.5, promo_types: ["promopack", "stamped"] }),
    ] });
    await world(page, { scryfall: sf });
    await openApp(page);

    await page.click("#addBtn");
    await page.fill("#q", "serra");
    await page.getByRole("button", { name: "Serra Angel", exact: true }).first().click();
    await expect(page.locator("#prints .card")).toHaveCount(2);
    await expect(page.locator("#prints .kind").nth(1)).toHaveText("Promo pack · Planeswalker stamp");

    await page.locator("#prints .card").first().click();
    await page.click("#save");
    await expect(page.locator("#grid .card")).toHaveCount(1);
    await expect(page.locator("#grid .card .nm")).toHaveText("Serra Angel");
    expect(await popoverOpen(page, "pop")).toBe(true); // the animated tick
    await expect(page.locator("#backSugg")).toBeVisible(); // can go back to the other names without closing
  });

  test("a collector number finds the exact printing, like Collectr: name + number, number alone, and set code + number", async ({ page }) => {
    const sf = new FakeScryfall({
      cards: [
        sfCard({ name: "Swamp", set: "dom", set_name: "Dominaria", num: 261 }),
        sfCard({ name: "Swamp", set: "dmu", set_name: "Dominaria United", num: 269 }),
        sfCard({ name: "Swamp", set: "one", set_name: "Phyrexia: All Will Be One", num: 269 }),
        sfCard({ name: "Serra Angel", set: "dom", set_name: "Dominaria", num: 269 }),
        sfCard({ name: "Llanowar Elves", set: "dom", set_name: "Dominaria", num: 168 }),
      ],
      sets: [{ code: "dom", name: "Dominaria", size: 269 }, { code: "dmu", name: "Dominaria United", size: 281 }, { code: "one", name: "Phyrexia: All Will Be One", size: 271 }],
    });
    await world(page, { scryfall: sf });
    await openApp(page);
    await page.click("#addBtn");
    const sets = () => page.locator("#prints .card .nm").allTextContents();

    await page.fill("#q", "swamp 269"); // straight to printings: only Swamps numbered 269
    await expect(page.locator("#prints .card")).toHaveCount(2);
    expect((await sets()).sort()).toEqual(["Dominaria United", "Phyrexia: All Will Be One"]);
    await expect(page.locator("#sugg button")).toHaveCount(0);

    await page.fill("#q", "269"); // the number alone: anything with that number
    await expect(page.locator("#prints .card")).toHaveCount(3);

    await page.fill("#q", "dmu 269"); // a set code pins it to one card
    await expect(page.locator("#prints .card")).toHaveCount(1);
    await expect(page.locator("#prints .card .meta")).toContainText("#269");
    await page.locator("#prints .card").click();
    await page.click("#save");
    await expect(page.locator("#grid .card .nm")).toHaveText("Swamp");

    await page.fill("#q", "swamp 999"); // the Add dialog stays open for the next card
    await expect(page.locator("#status")).toContainText('No cards numbered 999 match "swamp"');

    await page.fill("#q", "serra"); // plain names still work the usual way
    await expect(page.getByRole("button", { name: "Serra Angel", exact: true })).toBeVisible();
  });

  test("adding the same printing again merges into one entry", async ({ page }) => {
    const bolt = sfCard({ name: "Lightning Bolt", set: "2xm" });
    await world(page, { scryfall: new FakeScryfall({ cards: [bolt] }) });
    await openApp(page, { items: [item(bolt, { qty: 1 })] });

    await page.evaluate(c => openEdit({ card: c }), (await page.evaluate(() => S.items[0].card)));
    await page.click("#save");
    await expect(page.locator("#grid .card")).toHaveCount(1);
    await expect(page.locator("#grid .qty")).toHaveText("×2");
  });
});

test.describe("Value", () => {
  test("condition lowers a card's value (Lightly Played is 85% of Near Mint)", async ({ page }) => {
    const c = sfCard({ eur: 5.5 });
    await world(page);
    await openApp(page, { items: [item(c, { cond: "Lightly Played" })] });
    await expect(page.locator("#total")).toHaveText("£4.68");
  });

  test("gain is measured from the price when you added the card, and zero gain is hidden", async ({ page }) => {
    const up = sfCard({ name: "Riser", eur: 3 }), flat = sfCard({ name: "Flat", eur: 1 });
    await world(page);
    await openApp(page, { items: [item(up, { base: { eur: "1" } }), item(flat)] });
    await expect(page.locator(".card", { hasText: "Riser" }).locator(".up")).toHaveText("▲ +£2.00");
    await expect(page.locator(".card", { hasText: "Flat" }).locator(".up, .down")).toHaveCount(0);
    await expect(page.locator("#gain")).toContainText("+£2.00");
  });
});
