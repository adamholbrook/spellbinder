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
  await expect(page.locator("#dkUp")).not.toContainText("Working out"); // let background sections settle first
  await view.evaluate(v => (v.scrollTop = v.scrollHeight));
  const y = await view.evaluate(v => v.scrollTop);
  await page.locator("#dkWorth [data-wv]").first().click();
  await expect(page.locator("#editDlg")).toBeVisible();
  await page.click("#editDlg [data-close]");
  expect(await view.evaluate(v => v.scrollTop)).toBe(y); // stays where you were reading
});

test.describe("deck tips", () => {
  const tips = (page, deck) => page.evaluate(d => deckTips(cleanDeck(d), deckInfo(cleanDeck(d))).map(x => x.t), deck);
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
    expect(t[0]).toBe('It\'s 22 cards short of 60 (38 so far). Use "Fill the gaps" above, add cards from "Add cards" below, or add a few more lands. Leaving out the "goblins" theme or adding a colour gives the builder more to choose from.');
    expect(t.join(" ")).toContain("20 lands is on the low side. Most 60-card decks play 23–26");
  });
});

test.describe("cards you don't own", () => {
  const cheap = [
    sfCard({ name: "Cheap Cleric", colors: ["W"], type: "Creature — Human Cleric", cmc: 1, eur: 0.1 }),
    sfCard({ name: "Budget Pegasus", colors: ["W"], type: "Creature — Pegasus", cmc: 3, eur: 0.2 }),
  ];
  const small = () => [item(sfCard({ name: "Angel 0", colors: ["W"], type: "Creature — Angel", cmc: 2 }), { qty: 2 })];

  test("fill the gaps with cards you own, or with cheap cards you don't (greyed, counted, wishlisted)", async ({ page }) => {
    await world(page, { scryfall: new FakeScryfall({ cards: cheap }) });
    await openApp(page, { items: collection() });
    await page.click("#deckBtn"); await page.click('[data-pc="W"]'); await page.fill("#dkTheme", "angels");
    await page.click("#dkGo");
    // Take some cards out so it's short, then fill from the collection
    await page.evaluate(() => { DK.cards = DK.cards.slice(0, 3); drawDeck(); });
    await expect(page.locator(".dfill")).toBeVisible();
    await page.click("[data-fill]");
    const afterOwn = await page.evaluate(() => ({ total: deckInfo(DK).total, missing: deckNeeds(DK).n }));
    expect(afterOwn.missing).toBe(0); // only your own cards, never more copies than you own
    expect(afterOwn.total).toBeGreaterThan(27 + 24 - 1);

    // A tiny collection can't fill a deck on its own; filling with cards you don't own does
    await page.evaluate(() => { DK.cards = []; drawDeck(); });
    await page.click('.dfill [data-src="own"]'); // off
    await page.click('.dfill [data-src="any"]'); await page.click("[data-fill]");
    await expect(page.locator(".dneed")).toContainText("4 cards missing", { timeout: 10000 }); // Scryfall calls are rate-limited
    const any = await page.evaluate(() => DK.cards.map(c => [c.name, c.n]));
    expect(any).toEqual([["Cheap Cleric", 2], ["Budget Pegasus", 2]]); // cheapest first, 2 copies each
    await expect(page.locator(".drow.need", { hasText: "Cheap Cleric" })).toContainText("You don't own this yet · need 2");

    await page.click("[data-wishall]");
    const wl = await page.evaluate(() => wishes().map(i => [i.card.name, i.qty, i.tags[0]]));
    const deckName = await page.evaluate(() => DK.name);
    expect(wl).toEqual([["Cheap Cleric", 2, deckName], ["Budget Pegasus", 2, deckName]]);
  });

  test("search adds any card; the curve view greys what you don't own and lets you change copies", async ({ page }) => {
    await world(page, { scryfall: new FakeScryfall({ cards: cheap }) });
    await openApp(page, { items: small() });
    await page.click("#deckBtn"); await page.click('[data-pc="W"]'); await page.click("#dkGo");
    await page.fill("#dkFind", "pegasus");
    await page.locator('#dkAny .drow', { hasText: "Budget Pegasus" }).locator("[data-sadd]").click();
    expect(await page.evaluate(() => DK.cards.find(c => c.name === "Budget Pegasus")?.n)).toBe(1);

    await page.click('[data-dview="curve"]');
    const peg = page.locator('[data-cv="Budget Pegasus"]');
    await expect(peg).toHaveClass(/miss/);
    await expect(peg).toContainText("Need 1");
    await expect(page.locator('.cvcol').nth(2)).toContainText("3"); // sits in the 3-mana column
    await expect(page.locator('[data-cv="Angel 0"]')).not.toHaveClass(/miss/);
    await peg.click();
    await peg.locator('[data-dq][data-d="1"]').click();
    await expect(page.locator('[data-cv="Budget Pegasus"]')).toContainText("Need 2");
    // copies are capped at 4
    for (let i = 0; i < 2; i++) await page.locator('[data-cv="Budget Pegasus"] [data-d="1"]').click();
    expect(await page.evaluate(() => DK.cards.find(c => c.name === "Budget Pegasus").n)).toBe(4);
    await expect(page.locator('[data-cv="Budget Pegasus"] [data-d="1"]')).toBeDisabled();
    // the choice of view is remembered
    expect(await page.evaluate(() => localStorage.getItem("spellbinder.deckView"))).toBe("curve");
  });
});

test("a saved deck keeps cards you don't own, and fetches their details again after a reload", async ({ page }) => {
  const peg = sfCard({ name: "Budget Pegasus", colors: ["W"], type: "Creature — Pegasus", cmc: 3, eur: 0.2 });
  const sf = new FakeScryfall({ cards: [peg] });
  await world(page, { scryfall: sf });
  await openApp(page, { items: [item(sfCard({ name: "Angel 0", colors: ["W"], type: "Creature — Angel", cmc: 2 }), { qty: 2 })] });
  await page.click("#deckBtn"); await page.click('[data-pc="W"]'); await page.click("#dkGo");
  await page.click('.dfill [data-src="any"]'); await page.click("[data-fill]");
  await expect(page.locator(".dneed")).toContainText("2 cards missing");
  await page.click("#dkSave");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("spellbinder.decks"))[0].cards.find(c => c.name === "Budget Pegasus"))).toMatchObject({ cid: peg.id, n: 2 });
  await page.reload();
  await page.click("#deckBtn");
  await expect(page.locator(".dcard[data-open]")).toContainText("2 missing");
  await page.locator("[data-open]").first().click();
  await expect(page.locator(".drow.need", { hasText: "Budget Pegasus" })).toContainText("You don't own this yet · need 2");
  await expect(page.locator(".drow.need", { hasText: "Budget Pegasus" }).locator("img")).toHaveAttribute("src", peg.image_uris.normal);
  expect(sf.calls.some(c => c.startsWith("/cards/collection"))).toBe(true); // details came back from Scryfall by id
});

test("start a blank deck: search stays put while you add card after card, colours follow the cards, basics appear, and it saves", async ({ page }) => {
  await world(page, { scryfall: new FakeScryfall({ cards: worth }) });
  await openApp(page, { items: collection() });
  await page.click("#deckBtn");
  await page.click("#dkBlank");
  await expect(page.locator("#dkName")).toHaveValue("New deck");
  expect(await page.evaluate(() => [DK.cards.length, Object.values(DK.lands).reduce((a, b) => a + b, 0)])).toEqual([0, 0]);
  await expect(page.locator("#dkFind")).toBeFocused(); // ready to type, at the top of the page

  await page.fill("#dkFind", "angel");
  await page.locator('#dkPick [data-da="Angel 0"]').click();
  await expect(page.locator("#dkFind")).toHaveValue("angel"); // the search survives the redraw
  await page.locator('#dkPick [data-da="Angel 1"]').click();
  await page.fill("#dkFind", "goblin");
  await page.locator('#dkPick [data-da="Goblin 0"]').click();
  const d = await page.evaluate(() => ({ cards: DK.cards.map(c => c.name), cols: DK.cols }));
  expect(d.cards).toEqual(["Angel 0", "Angel 1", "Goblin 0"]);
  expect(d.cols).toEqual(["W", "R"]); // picked none, so they come from the cards
  await expect(page.locator(".drow", { hasText: "Plains" })).toBeVisible(); // basic lands to add for those colours
  await page.locator('[data-dl="W"][data-d="1"]').first().click();
  expect(await page.evaluate(() => DK.lands.W)).toBe(1);

  await page.fill("#dkName", "My angels");
  await page.locator("#dkName").blur();
  await page.click("#dkSave");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("spellbinder.decks")).find(x => x.name === "My angels"));
  expect(saved.cards.map(c => c.name)).toEqual(["Angel 0", "Angel 1", "Goblin 0"]);
  expect(saved.blank).toBe(true);
});

test("a saved deck only changes when you press Save changes; Reset puts back the last save; leaving asks before discarding", async ({ page }) => {
  await world(page, { scryfall: new FakeScryfall({ cards: worth }) });
  await openApp(page, { items: collection() });
  await page.click("#deckBtn");
  await page.click('[data-pc="W"]');
  await page.click("#dkGo");
  await page.fill("#dkName", "Angels");
  await page.click("#dkSave");
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem("spellbinder.decks"))[0]);
  const before = await stored();
  await expect(page.locator("#dkSave")).toBeDisabled(); // nothing to save yet
  await expect(page.locator("#dkReset")).toBeDisabled();
  await expect(page.locator("#dkState")).toHaveText(" · saved");

  // rename and change the cards: nothing is stored until Save changes
  await page.fill("#dkName", "Angels v2");
  await expect(page.locator("#dkSave")).toBeEnabled();
  await expect(page.locator("#dkState")).toHaveText(" · unsaved changes");
  await page.locator('[data-dq][data-d="-1"]').first().click();
  await page.waitForTimeout(800); // longer than the old autosave delay
  expect(await stored()).toEqual(before);

  // Reset: back to the saved name and cards
  await page.click("#dkReset");
  await expect(page.locator("#dkName")).toHaveValue("Angels");
  expect(await page.evaluate(() => DK.cards.map(c => [c.name, c.n]))).toEqual(before.cards.map(c => [c.name, c.n]));
  await expect(page.locator("#dkSave")).toBeDisabled();

  // change again, then leave: asks first, and the second tap discards
  await page.fill("#dkName", "Angels v3");
  await page.click("#dkBack");
  await expect(page.locator("#dkBack")).toHaveText("Discard changes?");
  await page.click("#dkBack");
  await expect(page.locator(".dcard[data-open]")).toContainText("Angels");
  expect((await stored()).name).toBe("Angels");

  // and Save changes does store it
  await page.locator(".dcard[data-open]").first().click();
  await page.fill("#dkName", "Angels v4");
  await page.click("#dkSave");
  await expect(page.locator("#dkSave")).toBeDisabled();
  expect((await stored()).name).toBe("Angels v4");
});

test("from an open deck, the header's '‹ Decks' link and Escape step back to Decks; Close still closes", async ({ page }) => {
  await world(page, { scryfall: new FakeScryfall({ cards: worth }) });
  await openApp(page, { items: collection() });
  await page.click("#deckBtn");
  await expect(page.locator("#dkBack")).toBeHidden(); // already at the top level
  await page.click('[data-pc="W"]');
  await page.click("#dkGo");
  await page.click("#dkSave");
  await expect(page.locator("#dkBack")).toBeVisible();
  await page.click("#dkBack");
  await expect(page.locator("#dkTitle")).toHaveText("Decks");
  await expect(page.locator("#deckDlg")).toBeVisible();

  await page.locator(".dcard[data-open]").first().click();
  await page.locator("#dkTitle").click(); // focus off the name box
  await page.keyboard.press("Escape");
  await expect(page.locator("#dkTitle")).toHaveText("Decks"); // one level up, not out to the main page
  await expect(page.locator("#deckDlg")).toBeVisible();

  await page.locator(".dcard[data-open]").first().click();
  await page.click("#deckDlg [data-close]");
  await expect(page.locator("#deckDlg")).toBeHidden();
});

test("deck art: automatic by default, pick any card in the deck instead, saved with Save changes, Automatic puts it back", async ({ page }) => {
  await world(page, { scryfall: new FakeScryfall({ cards: worth }) });
  const items = collection();
  items.forEach((it, i) => (it.card.img = `https://cards.scryfall.io/normal/front/a/${i}/x${i}.jpg`));
  items[0].card.rarity = "mythic"; // Angel 0 is the standout card
  await openApp(page, { items });
  await page.click("#deckBtn");
  await page.click('[data-pc="W"]');
  await page.click("#dkGo");
  await page.click("#dkSave");
  const tileArt = () => page.locator(".dcard[data-open]").first().locator(".dimg img").getAttribute("src");

  await page.click("[data-artpick]");
  await expect(page.locator('.dap[data-cover=""]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('.dap[data-cover=""]')).toContainText("Automatic (Angel 0)");
  await page.locator('.dap[data-cover="Knight 2"]').click();
  await expect(page.locator('.dap[data-cover="Knight 2"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#dkState")).toHaveText(" · unsaved changes"); // like any other edit
  await page.click("#dkSave");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("spellbinder.decks"))[0].cover)).toBe("Knight 2");

  await page.click("#dkBack");
  expect(await tileArt()).toContain("/art_crop/front/a/10/"); // Knight 2's art on the tile

  await page.locator(".dcard[data-open]").first().click();
  await page.click("[data-artpick]");
  await page.locator('.dap[data-cover=""]').click();
  await page.click("#dkSave");
  await page.click("#dkBack");
  expect(await tileArt()).toContain("/art_crop/front/a/0/"); // back to the automatic pick
});

test("blank deck: a card stays in Add cards after adding it (with its printings), and tapping cards in the deck doesn't jump the page", async ({ page }) => {
  const others = Array.from({ length: 12 }, (_, i) => sfCard({ name: `Rakdos Thing ${i}`, colors: ["B", "R"], type: "Creature — Demon", cmc: 3, eur: 0.5 }));
  await world(page, { scryfall: new FakeScryfall({ cards: others }) });
  const gate = n => sfCard({ name: "Rakdos Guildgate", colors: [], type: "Land — Gate", cmc: 0, num: n });
  await openApp(page, { items: [item(gate(256), { qty: 2 }), item(gate(255), { qty: 3 }), item(sfCard({ name: "Rakdos Firewheeler", colors: ["B", "R"], type: "Creature — Human Rogue", cmc: 4 }), { qty: 1 })] });
  await page.setViewportSize({ width: 1280, height: 700 });
  await page.click("#deckBtn");
  await page.click("#dkBlank");
  await page.fill("#dkFind", "rakdos");
  await expect(page.locator("#dkAny .drow")).toHaveCount(12);
  await expect(page.locator("#dkPick .drow", { hasText: "Rakdos Guildgate" })).toContainText("you own 5 across 2 printings");
  await page.locator('#dkPick [data-da="Rakdos Guildgate"]').click();

  // still there, now as "add another"
  const row = page.locator("#dkPick .drow", { hasText: "Rakdos Guildgate" });
  await expect(row).toContainText("in this deck ×1 · you own 5 across 2 printings");
  await row.getByRole("button", { name: "Add another" }).click();
  expect(await page.evaluate(() => DK.cards.find(c => c.name === "Rakdos Guildgate").n)).toBe(2);

  // scroll down to the deck itself and tap the card: the view stays put
  await page.click('[data-dview="curve"]');
  const cv = page.locator(".cv").first();
  await cv.scrollIntoViewIfNeeded();
  const y0 = await page.evaluate(() => $("deckView").scrollTop);
  expect(y0).toBeGreaterThan(300); // the search results really are above it
  const top0 = (await cv.boundingBox()).y;
  await cv.click();
  await page.waitForTimeout(600); // past the search's 400 ms wait
  expect(await page.evaluate(() => $("deckView").scrollTop)).toBe(y0);
  expect(Math.abs((await page.locator(".cv.sel").boundingBox()).y - top0)).toBeLessThan(4);
  await page.locator(".cv.sel .cvpm button", { hasText: "+" }).click();
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => $("deckView").scrollTop)).toBe(y0);
});

test.describe("mixing sources: collection, wishlist and cards you don't own", () => {
  const W = o => sfCard({ colors: ["W"], type: "Creature — Angel", cmc: 2, eur: 1, ...o });
  const items = () => [
    item(W({ name: "Owned Angel" }), { qty: 2 }),
    item(W({ name: "Both Angel", num: 7 }), { qty: 1 }), item(W({ name: "Both Angel", num: 8 }), { wish: true, qty: 2 }),
    item(W({ name: "Wanted Angel", eur: 3 }), { wish: true, qty: 3 }),
    item(W({ name: "Wanted Goblin", colors: ["R"] }), { wish: true }),
  ];
  const cheap = [W({ name: "Cheap Cleric", type: "Creature — Cleric", eur: 0.1 })];
  const deck = page => page.evaluate(() => Object.fromEntries(DK.cards.map(c => [c.name, c.n])));
  const only = async (page, ...on) => {
    for (const k of ["own", "wish", "any"]) {
      const b = page.locator(`#deckView [data-src="${k}"]`);
      if (((await b.getAttribute("aria-pressed")) === "true") !== on.includes(k)) await b.click();
    }
  };
  test.beforeEach(async ({ page }) => {
    await world(page, { scryfall: new FakeScryfall({ cards: cheap }) });
    await openApp(page, { items: items() });
    await page.click("#deckBtn");
    await page.click('[data-pc="W"]');
  });

  for (const [on, want] of [
    [["own"], { "Owned Angel": 2, "Both Angel": 1 }],
    [["wish"], { "Both Angel": 2, "Wanted Angel": 3 }],
    [["own", "wish"], { "Owned Angel": 2, "Both Angel": 3, "Wanted Angel": 3 }], // 1 owned + 2 wanted = 3 to play with
    [["wish", "any"], { "Both Angel": 2, "Wanted Angel": 3, "Cheap Cleric": 2 }],
    [["own", "wish", "any"], { "Owned Angel": 2, "Both Angel": 3, "Wanted Angel": 3, "Cheap Cleric": 2 }],
    [["any"], { "Cheap Cleric": 2 }],
  ])
    test(`build from ${on.join(" + ")}`, async ({ page }) => {
      await only(page, ...on);
      await page.click("#dkGo");
      await expect(page.locator("#dkName")).toBeVisible();
      expect(await deck(page)).toEqual(want); // never more copies than owned or wanted
    });

  test("nothing picked can't build; the choice is remembered; wishlist cards are marked and priced, not offered to the wishlist again", async ({ page }) => {
    await only(page);
    await expect(page.locator("#dkGo")).toBeDisabled();
    await only(page, "own", "wish");
    await page.reload();
    await page.click("#deckBtn");
    await expect(page.locator('[data-src="wish"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('[data-src="wish"]')).toContainText("Wishlist (6)");
    await page.click('[data-pc="W"]');
    await page.click("#dkGo");
    await expect(page.locator(".dneed")).toContainText("5 cards missing · about £11.00 to finish · ⭐ all on your wishlist");
    await expect(page.locator("[data-wishall]")).toHaveCount(0);
    await expect(page.locator(".drow.need", { hasText: "Wanted Angel" })).toContainText("⭐ On your wishlist · need 3");
    await expect(page.locator(".drow.need", { hasText: "Both Angel" })).toContainText("You own 1 · need 2 more · ⭐ on your wishlist");
    // wanting one more than you've wishlisted offers just the difference
    await page.locator('[data-dq="Wanted Angel"][data-d="1"]').click();
    await expect(page.locator(".dneed")).toContainText("6 cards missing");
    await page.click("[data-wishall]");
    expect(await page.evaluate(() => wishes().find(i => i.card.name === "Wanted Angel").qty)).toBe(4);
  });

  test("Add cards lists your wishlist too, and a card added from there is a wishlist card in the deck", async ({ page }) => {
    await page.click("#dkGo"); // from the collection only
    await expect(page.locator("#dkPick")).toContainText("⭐ On your wishlist");
    await expect(page.locator("#dkPick")).not.toContainText("Wanted Goblin"); // not this deck's colours
    await page.getByRole("button", { name: "Add Wanted Angel from your wishlist" }).click();
    await expect(page.locator(".drow.need", { hasText: "Wanted Angel" }).first()).toContainText("⭐ On your wishlist · need 1");
  });
});

test("adding card after card: the search box is ready for the next name after every Add, and Enter adds the top match", async ({ page }) => {
  const W = (name, o) => sfCard({ name, colors: ["W"], type: "Creature — Angel", cmc: 3, ...o });
  await world(page, { scryfall: new FakeScryfall({ cards: [W("Far Angel")] }) });
  await openApp(page, { items: [item(W("Inevitable End"), { qty: 2 }), item(W("Serra Angel"), { qty: 1 }), item(W("Wanted Knight"), { wish: true })] });
  await page.click("#deckBtn");
  await page.click("#dkBlank");
  const box = page.locator("#dkFind"), deck = () => page.evaluate(() => Object.fromEntries(DK.cards.map(c => [c.name, c.n])));

  await page.fill("#dkFind", "inev");
  await page.locator('#dkPick [data-da="Inevitable End"]').click();
  await expect(box).toBeFocused();
  await page.getByRole("button", { name: "Add another" }).click(); // still there for a second copy
  await expect(box).toBeFocused();
  await page.keyboard.type("serra"); // straight over the old text, no clearing
  await expect(box).toHaveValue("serra");
  await page.keyboard.press("Enter");
  expect(await deck()).toEqual({ "Inevitable End": 2, "Serra Angel": 1 });
  await expect(box).toBeFocused();
  await page.keyboard.type("wanted");
  await page.keyboard.press("Enter"); // a wishlist card
  await page.keyboard.type("far");
  await expect(page.locator("#dkAny [data-sadd]")).toHaveCount(1);
  await page.keyboard.press("Enter"); // and one you don't own
  expect(await deck()).toEqual({ "Inevitable End": 2, "Serra Angel": 1, "Wanted Knight": 1, "Far Angel": 1 });
  await page.keyboard.type("zzz");
  await page.keyboard.press("Enter"); // nothing matches, nothing happens
  expect(Object.keys(await deck())).toHaveLength(4);
});

test("deck list shows what each card is worth, at your own copies' prices, with a total and a sort by value", async ({ page }) => {
  const W = (name, o) => sfCard({ name, colors: ["W"], type: "Creature — Angel", cmc: 3, ...o });
  const serra = W("Serra Angel", { eur: 2 }), land = sfCard({ name: "Fancy Land", type: "Land", colors: [], cmc: 0, eur: 5 });
  await world(page, { scryfall: new FakeScryfall({ cards: [] }) });
  await openApp(page, { items: [item(W("Cheap Angel", { eur: 1 }), { qty: 2 }), item(serra, { qty: 2 }), item(serra, { finish: "foil" }), item(land), item(sfCard({ name: "Unpriced", colors: ["W"], type: "Instant", prices: { eur: null, eur_foil: null } }))] });
  await page.click("#deckBtn");
  await page.click('[data-pc="W"]');
  await page.click("#dkBlank");
  await page.evaluate(() => {
    const add = (name, n) => DK.cards.push({ name, cid: S.items.find(i => i.card.name === name).card.id, n, why: "" });
    add("Cheap Angel", 2); add("Serra Angel", 3); add("Fancy Land", 1); add("Unpriced", 1);
    drawDeck();
  });
  const row = n => page.locator(".hasval", { hasText: n }).locator(".dval"), names = () => page.locator(".hasval .t b").allTextContents();
  const v = await page.evaluate(() => { const f = (n, fin) => { const i = S.items.find(x => x.card.name === n && x.finish === fin); return calc(i).value / i.qty; }; return { serra: f("Serra Angel", "nonfoil"), foil: f("Serra Angel", "foil"), cheap: f("Cheap Angel", "nonfoil"), land: f("Fancy Land", "nonfoil") }; });
  const gbp = x => "£" + x.toFixed(2);
  expect(v.foil).toBeGreaterThan(v.serra);
  await expect(row("Serra Angel")).toHaveText(`${gbp(v.foil)}all 3: ${gbp(v.foil + 2 * v.serra)}`); // one foil and two regulars, not three foils
  await expect(row("Cheap Angel")).toHaveText(`${gbp(v.cheap)}all 2: ${gbp(2 * v.cheap)}`);
  await expect(row("Unpriced")).not.toContainText("£");
  await expect(page.locator(".dworthbar p")).toContainText(`Deck value ${gbp(v.foil + 2 * v.serra + 2 * v.cheap + v.land)}`);
  expect((await names())[0]).toBe("Cheap Angel"); // grouped by type to begin with

  await page.click('[data-dsort="value"]');
  await expect(page.locator('[data-dsort="value"]')).toBeFocused();
  const each = { "Serra Angel": v.foil, "Fancy Land": v.land, "Cheap Angel": v.cheap };
  const want = Object.keys(each).sort((a, b) => each[b] - each[a]);
  expect(await names()).toEqual([...want, "Unpriced"]); // dearest card first, lands included, no price last
  await expect(page.locator(".dworthbar p")).toContainText(`most valuable: ${want[0]}`);
});

test("Add cards sticks to the deck's colours, however the deck was started; other colours only turn up in a search, below", async ({ page }) => {
  const mk = (name, colors, extra = {}) => sfCard({ name, colors, type: "Instant", oracle: "Draw two cards.", ...extra });
  const mine = [mk("Blue One", ["U"]), mk("Blue Two", ["U"]), mk("Black One", ["B"]), mk("Black Two", ["B"]), mk("Gold One", ["U", "B"]), mk("Grey One", [], { type: "Artifact" })];
  const wish = [mk("Blue Wish", ["U"]), mk("Black Wish", ["B"])], any = [mk("Black Found One", ["B"]), mk("Blue Found One", ["U"])];
  await world(page, { scryfall: new FakeScryfall({ cards: [...mine, ...wish, ...any] }) });
  await openApp(page, { items: [...mine.map(c => item(c, { qty: 4 })), ...wish.map(c => item(c, { wish: true }))] });
  await page.click("#deckBtn"); await page.click("#dkBlank");
  const list = sel => page.locator(sel).evaluate(b => [...b.querySelectorAll(".drow b, .offcol")].map(e => e.textContent));
  expect(await list("#dkPick")).toContain("Black One"); // empty: every colour is still open
  await page.fill("#dkFind", "blue one"); await page.click('[data-da="Blue One"]');
  await page.fill("#dkFind", "");
  expect((await list("#dkPick")).sort()).toEqual(["Blue Two", "Blue Wish", "Grey One"]); // mono blue now
  await page.fill("#dkFind", "one");
  const l = await list("#dkPick"), at = l.indexOf("Not in this deck's colours");
  expect(l.slice(0, at)).toEqual(["Blue One", "Grey One"]);
  expect(l.slice(at + 1).sort()).toEqual(["Black One", "Gold One"]);
  await expect(page.locator("#dkAny")).toContainText("Found One");
  expect(await list("#dkAny")).toEqual(["Blue Found One", "Not in this deck's colours", "Black Found One"]);
  await page.click('[data-da="Black One"]'); // go two colours on purpose, and black is on offer
  await page.fill("#dkFind", "");
  expect(await list("#dkPick")).toEqual(expect.arrayContaining(["Black Two", "Gold One", "Black Wish"]));
  await expect(page.locator("#dkPick .offcol")).toHaveCount(0);
});

test("your decks can be put in order by colour, name, average mana or size, and it remembers", async ({ page }) => {
  const [cheap, dear] = [sfCard({ name: "Cheap One", colors: ["R"], cmc: 1 }), sfCard({ name: "Dear One", colors: ["R"], cmc: 6 })];
  await world(page, { scryfall: new FakeScryfall({ cards: [cheap, dear] }) });
  const deck = (n, name, cols, card, qty) => ({ id: "deck:" + n, kind: "deck", name, cols, size: 60, lands: {}, cards: [{ name: card.name, cid: card.id, n: qty }], side: [], updated: n });
  await openApp(page, { items: [item(cheap, { qty: 4 }), item(dear, { qty: 4 })], extra: { "spellbinder.decks": [
    deck(1, "Mono Red", ["R"], cheap, 2), deck(2, "azorius", ["W", "U"], dear, 4), deck(3, "Mono White", ["W"], dear, 1), deck(4, "Artifacts", [], cheap, 3), deck(5, "Grixis", ["R", "U", "B"], dear, 3), deck(6, "Boros 10", ["R", "W"], cheap, 1), deck(7, "Boros 9", ["W", "R"], cheap, 1)] } });
  await page.click("#deckBtn");
  const names = page.locator(".dmine .dcard[data-open] .nm"), by = k => page.selectOption("#dkSort", k);
  await expect(names).toHaveText(["Boros 9", "Boros 10", "Grixis", "Artifacts", "Mono White", "azorius", "Mono Red"]); // last changed, as before
  await page.evaluate(() => document.querySelectorAll(".dcard").forEach(b => (b.same = true)));
  await by("colour");
  await expect(names).toHaveText(["Mono White", "Mono Red", "azorius", "Boros 9", "Boros 10", "Grixis", "Artifacts"]); // monos together, colourless last
  await by("name");
  await expect(names).toHaveText(["Artifacts", "azorius", "Boros 9", "Boros 10", "Grixis", "Mono Red", "Mono White"]);
  await by("mana");
  await expect(names).toHaveText(["Artifacts", "Boros 9", "Boros 10", "Mono Red", "azorius", "Grixis", "Mono White"]);
  await by("cards");
  await expect(names).toHaveText(["azorius", "Artifacts", "Grixis", "Mono Red", "Boros 9", "Boros 10", "Mono White"]);
  expect(await page.evaluate(() => [...document.querySelectorAll(".dcard")].every(b => b.same))).toBe(true); // moved, so no picture reloads
  await expect(page.locator(".dmine .dcard").first()).toHaveAttribute("id", "dkNew"); // New deck stays first
  await by("colour");
  await page.click('[data-open="deck:3"]'); await page.click("#dkBack");
  await expect(names.first()).toHaveText("Mono White");
  await page.reload(); await page.setViewportSize({ width: 340, height: 700 });
  await page.click("#deckBtn");
  await expect(page.locator("#dkSort")).toHaveValue("colour");
  await expect(names.first()).toHaveText("Mono White");
  expect(await page.locator("#deckView").evaluate(v => v.scrollWidth - v.clientWidth)).toBeLessThanOrEqual(1);
});

test("a deck's value is on its tile, in both views and in the order menu, counting cards you'd still have to buy", async ({ page }) => {
  const mk = (name, eur) => sfCard({ name, colors: ["W"], type: "Creature — Angel", cmc: 3, eur });
  const [cheap, dear, unowned] = [mk("Cheap Angel", 1), mk("Dear Angel", 9), mk("Unowned Angel", 20)];
  await world(page, { scryfall: new FakeScryfall({ cards: [cheap, dear, unowned] }) });
  const deck = (n, name, list) => ({ id: "deck:" + n, kind: "deck", name, cols: ["W"], size: 60, lands: { W: 20 }, cards: list.map(([c, k]) => ({ name: c.name, cid: c.id, n: k })), side: [], updated: n });
  await openApp(page, { items: [item(cheap, { qty: 4 }), item(dear, { qty: 4 })], extra: { "spellbinder.deckView": "curve", "spellbinder.decks": [
    deck(1, "To buy", [[unowned, 2]]), deck(2, "Dear", [[dear, 2]]), deck(3, "Cheap", [[cheap, 3]]), deck(4, "Lands only", [])] } });
  await page.click("#deckBtn");
  const price = n => page.locator(".dmine .dcard[data-open]", { has: page.getByText(n, { exact: true }) }).locator(".dprice");
  await expect(price("To buy")).toHaveText(/£\d/); // looked up, as it isn't in the collection
  await expect(price("Lands only")).toHaveCount(0); // no made-up £0.00
  const num = async n => parseFloat((await price(n).textContent()).slice(1));
  expect(await num("To buy")).toBeGreaterThan(await num("Dear"));
  await page.selectOption("#dkSort", "value");
  await expect(page.locator(".dmine .dcard[data-open] .nm")).toHaveText(["To buy", "Dear", "Cheap", "Lands only"]);
  const want = await price("Dear").textContent();
  await page.click('[data-open="deck:2"]');
  const bar = page.locator(".dworthbar p");
  await expect(page.locator(".cv").first()).toBeVisible(); // curve view
  await expect(bar).toContainText(`Deck value ${want} · most valuable: Dear Angel`);
  await page.click('[data-dview="list"]');
  await expect(bar).toContainText(`Deck value ${want}`); await expect(bar).toHaveCount(1);
});
