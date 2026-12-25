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

test("quick add: + Collection is the default; tap once per copy, take one back, foil-only goes in as foil, and the choice is remembered", async ({ page }) => {
  const cards = [sfCard({ name: "Massacre Wurm", set: "m21", num: 114, eur: 3 }), sfCard({ name: "Massacre Wurm", set: "pm21", num: "114s", eur: 6, finishes: ["foil"] })];
  await world(page, { scryfall: new FakeScryfall({ cards }) });
  await openApp(page, { items: [item(cards[0], { qty: 1 })] }); // already have one
  const have = () => page.evaluate(() => own().map(i => [i.card.code, i.finish, i.qty]));
  await page.click("#addBtn");
  await expect(page.locator("#qMode")).toBeHidden(); // nothing to tap yet
  await page.fill("#q", "massacre");
  await expect(page.locator('[data-qm="own"]')).toHaveAttribute("aria-pressed", "true"); // the default
  await expect(page.locator("#sugg .star")).toBeHidden(); // a name alone doesn't say which printing you own
  await expect(page.locator("#status")).toContainText("then tap + on the one you have");
  await page.locator('#sugg [data-name="Massacre Wurm"]').click();

  const tile = n => page.locator("#prints .tw").nth(n), plus = n => tile(n).locator('[data-qa="1"]');
  await expect(tile(0).locator(".star")).toBeHidden();
  await plus(0).click();
  await expect(page.locator("#toast")).toHaveText("Added Massacre Wurm · you have 2 of this printing");
  await plus(0).click();
  await expect(tile(0).locator(".qadd b")).toHaveText("2");
  await tile(0).locator('[data-qa="-1"]').click();
  await tile(0).locator('[data-qa="-1"]').click();
  await expect(tile(0).locator('[data-qa="-1"]')).toHaveCount(0); // can't take back the one you had before
  await plus(1).click();
  await expect(page.locator("#toast")).toContainText("Massacre Wurm (foil)");
  expect(await have()).toEqual([["m21", "nonfoil", 1], ["pm21", "foil", 1]]);
  expect(await page.evaluate(() => wishes().length)).toBe(0);

  await page.locator("#prints .card").first().click(); // opening a card still works as before
  await expect(page.locator("#save")).toHaveText("Add to portfolio");
  await expect(page.locator("#wishBtn")).toBeVisible();

  // switching to stars is remembered, and so is switching back
  for (const m of ["wish", "own"]) {
    if (await page.locator("#editDlg").isVisible()) await page.click("#editDlg [data-close]");
    await page.click(`[data-qm="${m}"]`);
    await page.reload();
    await page.click("#addBtn");
    await page.fill("#q", "massacre");
    await expect(page.locator(`[data-qm="${m}"]`)).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#qMode")).toBeVisible();
  }
  await page.click("#addDlg [data-close]");
  await page.selectOption("#mode", "wish"); // from the wishlist it's always stars
  await page.click("#addBtn");
  await expect(page.locator('[data-qm="wish"]')).toHaveAttribute("aria-pressed", "true");
});

test("you can see what you own before adding: on names, on each printing, and in the card popup", async ({ page }) => {
  const a = sfCard({ name: "Massacre Wurm", set: "m21", num: 114, eur: 3 }), b = sfCard({ name: "Massacre Wurm", set: "fdn", num: 754, eur: 2 }), z = sfCard({ name: "Massacre Girl", eur: 1 });
  await world(page, { scryfall: new FakeScryfall({ cards: [a, b, z] }) });
  await openApp(page, { items: [item(a, { qty: 2 }), item(a, { finish: "foil" }), item(z, { wish: true, qty: 2 })] });
  await page.click("#addBtn");
  await page.fill("#q", "massacre");
  await expect(page.locator('#sugg [data-name="Massacre Wurm"]')).toContainText("own 3");
  await expect(page.locator('#sugg [data-name="Massacre Girl"]')).not.toContainText("own"); // wishlisted isn't owned
  await page.locator('#sugg [data-name="Massacre Wurm"] .meta').click(); // the count is part of the button
  await expect(page.locator("#status")).toContainText("You own 3. ");
  const tiles = page.locator("#prints .owned");
  expect((await tiles.allTextContents()).filter(Boolean)).toEqual(["✓ You own 3 (1 foil)"]);

  // adding updates both straight away
  await page.click('[data-qm="own"]');
  await page.locator("#prints .tw", { hasText: "#754" }).locator('[data-qa="1"]').click();
  expect((await tiles.allTextContents()).sort()).toEqual(["✓ You own 1", "✓ You own 3 (1 foil)"]);
  await expect(page.locator("#status")).toContainText("You own 4 across 2 printings.");

  await page.locator("#prints .card", { hasText: "#754" }).click();
  await expect(page.locator("#eOwn")).toHaveText("✓ You own 1 of this printing in nonfoil, plus 3 in another printing");
  // it follows the finish: the nonfoil in your binder isn't a foil
  await page.selectOption("#finish", "foil");
  await expect(page.locator("#eOwn")).toHaveText("You don't own this in foil, but you have 1 in nonfoil and 3 in another printing");
  await expect(page.locator("#eOwn")).not.toHaveClass(/has/);
  await page.selectOption("#finish", "nonfoil");
  await expect(page.locator("#eOwn")).toHaveClass(/has/);
  await expect(page.locator("#qTxt")).toHaveText("How many to add");
  await page.click("#editDlg [data-close]");
  await page.fill("#q", "massacre girl");
  await page.locator('#sugg [data-name="Massacre Girl"]').click();
  await page.locator("#prints .card").click();
  await expect(page.locator("#eOwn")).toHaveText("You don't own this card yet · ★ 2 on your wishlist");
  await page.click("#editDlg [data-close]");
  await page.click("#addDlg [data-close]");
  await page.locator("#grid .card").first().click(); // a card in your collection: here the number is what you own
  await expect(page.locator("#qTxt")).toHaveText("How many you own");
});

test("highlighting a name result lights up its whole outline, in both quick tap modes", async ({ page, isMobile }) => {
  test.skip(isMobile, "no hover on a phone");
  await world(page, { scryfall: new FakeScryfall({ cards: [sfCard({ name: "Cling to Dust" })] }) });
  await openApp(page);
  await page.click("#addBtn");
  await page.fill("#q", "cling");
  const name = page.locator('#sugg [data-name="Cling to Dust"]');
  for (const m of ["own", "wish"]) {
    await page.click(`[data-qm="${m}"]`);
    await name.hover();
    const edges = () => name.evaluate(b => { const s = getComputedStyle(b); return ["Top", "Right", "Bottom", "Left"].map(k => s[`border${k}Width`] + " " + s[`border${k}Color`]); });
    await expect.poll(async () => new Set(await edges()).size, m).toBe(1);
    // and nothing is drawn over its right-hand edge
    const r = await name.boundingBox();
    expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).closest("button").dataset.name, [r.x + r.width - 0.5, r.y + r.height / 2])).toBe("Cling to Dust");
  }
});

test("adding card after card: the search box is selected after each one, so the next name types straight over it", async ({ page }) => {
  const mk = name => sfCard({ name, set: "woe" });
  await world(page, { scryfall: new FakeScryfall({ cards: [mk("Sleep-Cursed Faerie"), mk("Massacre Wurm"), mk("Serra Angel")] }) });
  await openApp(page, { items: [] });
  await page.click("#addBtn");
  const q = page.locator("#q"), plus = page.locator('#prints [data-qa="1"]');
  const ready = async was => { await expect(q).toBeFocused(); expect(await q.evaluate(e => e.value.slice(e.selectionStart, e.selectionEnd))).toBe(was); };
  await page.keyboard.type("sleep"); await page.click('#sugg [data-name="Sleep-Cursed Faerie"]');
  await plus.click(); await ready("sleep");
  await plus.click(); await ready("sleep"); // a second copy: the card and its + are still there
  await expect(page.locator("#prints .qadd b")).toHaveText("2");
  await page.click('#prints [data-qa="-1"]'); await expect(q).not.toBeFocused(); // putting one right isn't moving on
  await plus.click(); await ready("sleep");
  await page.keyboard.type("massacre"); await expect(q).toHaveValue("massacre"); // no clearing first
  await page.click('#sugg [data-name="Massacre Wurm"]');
  // the full form, for a foil or condition, does the same
  await page.locator("#prints .card").click(); await page.click("#save");
  await expect(page.locator("#editDlg")).toBeHidden(); await ready("massacre");
  // and so does the wishlist star, going on but not coming off
  await page.keyboard.type("serra"); await expect(page.locator('#sugg [data-name="Serra Angel"]')).toBeVisible();
  await page.click('[data-qm="wish"]'); await page.click('#sugg [data-star]'); await ready("serra");
  await expect(page.locator("#sugg [data-star]")).toHaveAttribute("aria-pressed", "true");
  await page.click("#sugg [data-star]"); await expect(page.locator("#sugg [data-star]")).toHaveAttribute("aria-pressed", "false"); await expect(q).not.toBeFocused();
  // from the keyboard, + keeps its place
  await page.click('[data-qm="own"]'); await page.click('#sugg [data-name="Serra Angel"]');
  await plus.focus(); await page.keyboard.press("Enter"); await expect(plus).toBeFocused();
  expect(await page.evaluate(() => own().map(i => [i.card.name, i.qty]))).toEqual([["Sleep-Cursed Faerie", 2], ["Massacre Wurm", 1], ["Serra Angel", 1]]);
});
