// Shared game history between friends: picking friends as players, seeing games they logged,
// never double-counting a game you both logged, and linking games typed before you were friends.
const { test, expect } = require("@playwright/test");
const { AxeBuilder } = require("@axe-core/playwright");
const axe = async page => expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze()).violations.map(v => [v.id, v.nodes[0].html])).toEqual([]);
const { FakeScryfall, FakeSupabase, world, openApp, signIn } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

const ME = "u-me", CHRIS = "u-chris", EVE = "u-eve";
const P = (name, o = {}) => ({ name, uid: "", deck: "", won: false, ...o });
const g = (id, date, players, note = "") => ({ id, date, format: "Casual", note, players });
const row = (user_id, game) => ({ user_id, id: game.id, data: game });

// Last night as it was really logged: Chris typed as a plain name, not linked to his account
const lastNight = [
  g("n1", "2026-12-11", [P("Adam", { uid: ME, deck: "Mono Blue" }), P("Chris", { deck: "Mono Red", won: true })]),
  g("n2", "2026-12-11", [P("Adam", { uid: ME, deck: "Blue / Black" }), P("Chris", { deck: "Green", won: true })]),
  g("n3", "2026-12-11", [P("Adam", { uid: ME, deck: "Blue / Black", won: true }), P("Chris", { deck: "White / Green Lifegain" })]),
  g("n4", "2026-12-11", [P("Adam", { uid: ME, deck: "Mono white", won: true }), P("Chris", { deck: "Mono black" })], "Close one"),
];

async function setup(page, { games = [], shares = [{ owner: ME, viewer: CHRIS }, { owner: CHRIS, viewer: ME }], cards = [], items = [] } = {}) {
  page.sb = new FakeSupabase({ profiles: [{ user_id: ME, name: "Adam" }, { user_id: CHRIS, name: "Chris" }, { user_id: EVE, name: "Eve" }], shares, games, cards: items.map(i => ({ user_id: ME, id: i.id, data: i })) });
  await world(page, { supabase: page.sb, scryfall: new FakeScryfall({ cards }) });
  await openApp(page);
  await signIn(page);
  await page.click("#logBtn");
}

test("last night's games link to Chris in one tap, and nothing else about them changes", async ({ page }) => {
  await setup(page, { games: lastNight.map(x => row(ME, x)) });
  const banner = page.locator(".glink");
  await expect(banner).toContainText("“Chris” in 4 games isn't linked to an account yet.");
  await expect(banner.locator("select")).toHaveValue(CHRIS); // guessed from the name
  const gamesOnly = () => page.sb.T.games.filter(r => r.data.players); // badges are stored in the same table
  const before = JSON.parse(JSON.stringify(gamesOnly()));
  await banner.locator("[data-lkgo]").click();
  await expect(page.locator(".glink")).toHaveCount(0);

  const after = gamesOnly();
  expect(after).toHaveLength(4);
  for (const b of before) {
    const a = after.find(r => r.id === b.id).data;
    const chris = a.players.find(p => p.uid === CHRIS);
    expect(chris, b.id).toBeTruthy();
    // same date, decks, winners and notes; the only change is the link to Chris's account
    expect({ ...a, players: a.players.map(p => ({ ...p, uid: p.uid === CHRIS ? "" : p.uid })) }).toEqual(b.data);
  }
  await expect(page.locator(".gboard")).toContainText("2–2");
  await expect(page.locator(".nrec")).toHaveText("Night: 2–2");
  await expect(page.locator(".vgame")).toHaveCount(4);
});

test("games Chris logged show up read-only, a game you both logged counts once, and strangers' games never appear", async ({ page }) => {
  const shared = g("s1", "2026-12-12", [P("Adam", { uid: ME, deck: "Mono white", won: true }), P("Chris", { uid: CHRIS, deck: "Mono black" })]);
  await setup(page, { games: [
    row(ME, shared),
    row(CHRIS, { ...shared, id: "c-dup" }),                                                           // Chris logged the same game
    row(CHRIS, g("c1", "2026-12-12", [P("Chris", { uid: CHRIS, won: true }), P("Adam", { uid: ME })])), // one only Chris logged
    row(CHRIS, g("c2", "2026-12-12", [P("Chris", { uid: CHRIS }), P("Pat", { won: true })])),           // Chris vs someone else
    row(EVE, g("e1", "2026-12-12", [P("Eve", { uid: EVE }), P("Adam", { uid: ME, won: true })])),       // Eve isn't a friend
  ] });
  await expect(page.locator(".vgame")).toHaveCount(2);
  const theirs = page.locator(".vgame", { hasText: "logged by Chris" });
  await expect(theirs).toContainText("Read only");
  await expect(theirs.locator("[data-ge]")).toHaveCount(0);
  await expect(page.locator(".vgame", { hasText: "logged by you" })).toContainText("Chris logged it too");
  await expect(page.locator(".gboard .recn")).toHaveText("1–1"); // the duplicate isn't counted twice
  await expect(page.locator(".glist")).not.toContainText("Pat");
  await expect(page.locator(".glist")).not.toContainText("Eve");
});

test("logging a game: tap Chris to add him, and it's saved linked to his account", async ({ page }) => {
  await setup(page);
  await page.click("#gNew");
  await expect(page.locator('#gForm .pn[data-i="0"]')).toHaveValue("Adam");
  await expect(page.locator('#gForm .pn[data-i="0"]')).toHaveAttribute("readonly", "");
  await page.locator('[data-addf="u-chris"]').click();
  await expect(page.locator('#gForm .pn[data-i="1"]')).toHaveValue("Chris");
  await expect(page.locator("[data-addf]")).toHaveCount(0); // both of you are in, nobody left to add
  await page.fill('#gForm .deck[data-i="1"]', "Mono Red");
  await page.locator('#gForm [name=gWon][value="1"]').check();
  await page.click("#gForm .primary");
  await expect(page.locator(".vgame")).toHaveCount(1);
  const saved = page.sb.T.games.find(r => r.user_id === ME && r.data.players).data;
  expect(saved.players.map(p => [p.name, p.uid, p.won])).toEqual([["Adam", ME, false], ["Chris", CHRIS, true]]);
  await expect(page.locator(".vt.won")).toContainText("Chris");
});

test("a 2–2 game night with a friend unlocks Game night and Dead heat", async ({ page }) => {
  const linked = lastNight.map(x => ({ ...x, players: x.players.map(p => p.name === "Chris" ? { ...p, uid: CHRIS } : p) }));
  await setup(page, { games: linked.map(x => row(ME, x)) });
  await page.waitForFunction(() => badgesReady && BG);
  await page.evaluate(() => checkBadges());
  const got = await page.evaluate(() => Object.keys(BG));
  expect(got).toEqual(expect.arrayContaining(["gnight", "deadheat", "mates", "revenge"]));
  expect(got).not.toContain("marathon");
});

test("opening the log while games are still loading never shows a friend's games twice", async ({ page }) => {
  await setup(page, { games: lastNight.map(x => row(CHRIS, { ...x, id: "c" + x.id })) });
  await page.evaluate(() => Promise.all([loadGames(), loadGames(), loadGames()]));
  expect(await page.evaluate(() => [G.friends.length, allGames().length])).toEqual([4, 4]);
});

test.describe("re-ordering a night's games", () => {
  const night = [
    g("a1", "2026-12-22", [P("Adam", { uid: ME, won: true }), P("Chris", { uid: CHRIS })], "one"),
    g("a2", "2026-12-22", [P("Adam", { uid: ME }), P("Chris", { uid: CHRIS, won: true })], "two"),
    g("a3", "2026-12-22", [P("Adam", { uid: ME, won: true }), P("Chris", { uid: CHRIS })], "three"),
  ];
  // Chris logged a2 as well, plus one game only he logged
  const his = [{ ...night[1], id: "b2" }, g("b9", "2026-12-22", [P("Chris", { uid: CHRIS }), P("Adam", { uid: ME })], "his draw")];
  const notes = page => page.locator(".vnote").allTextContents();

  test("arrows move a game, Cancel keeps the old order, Save order sticks and leaves the games themselves alone", async ({ page }) => {
    await setup(page, { games: [...night.map(x => row(ME, x)), ...his.map(x => row(CHRIS, x))] });
    await expect(page.locator(".vnote")).toHaveCount(4);
    expect(await notes(page)).toEqual(["his draw", "three", "two", "one"]); // newest at the top
    const before = JSON.stringify(page.sb.T.games.filter(r => r.data.players));

    await page.click("[data-gore]");
    await expect(page.locator(".orow")).toHaveCount(4);
    await axe(page);
    await expect(page.locator(".orow").first().locator('[data-omv="1"]')).toBeDisabled();
    await page.locator('.orow[data-oid="a1"] [data-omv="1"]').click();
    await page.click("[data-ocancel]");
    expect(await notes(page)).toEqual(["his draw", "three", "two", "one"]);

    await page.click("[data-gore]");
    const first = page.locator('.orow[data-oid="a1"]');
    for (let i = 0; i < 3; i++) await first.locator('[data-omv="1"]').click(); // all the way up: it was the decider
    await expect(first.locator(".onum")).toHaveText("4");
    await expect(first.locator('[data-omv="-1"]')).toBeFocused(); // up has run out, so focus moves to down
    await page.locator('.orow[data-oid="b9"] [data-omv="-1"]').click(); // Chris's own game moves too
    await page.click("[data-osave]");
    await expect(page.locator(".olist")).toHaveCount(0);
    expect(await notes(page)).toEqual(["one", "three", "his draw", "two"]);
    await expect(page.locator(".vgame").first()).toContainText("Game 4");
    expect(JSON.stringify(page.sb.T.games.filter(r => r.data.players))).toBe(before);

    // survives a reload from the account, and streaks follow the new order: two wins to finish the night
    await page.reload();
    await page.waitForFunction(() => user);
    await page.click("#logBtn");
    await expect(page.locator(".vnote")).toHaveCount(4);
    expect(await notes(page)).toEqual(["one", "three", "his draw", "two"]);
    expect(await page.evaluate(() => gameStats(allGames()).streak)).toBe("2 wins");
  });

  test("a friend's re-order shows up for you, and a game they can't see keeps its place", async ({ page }) => {
    const solo = g("a4", "2026-12-22", [P("Adam", { uid: ME }), P("Simon", { won: true })], "simon");
    const order = { id: "order:2026-12-22", kind: "order", date: "2026-12-22", at: 5, ids: [["b9"], ["a3"], ["b2", "a2"], ["a1"]] };
    await setup(page, { games: [...[...night, solo].map(x => row(ME, x)), ...his.map(x => row(CHRIS, x)), { user_id: CHRIS, id: order.id, data: order }] });
    await expect(page.locator(".vnote")).toHaveCount(5);
    expect(await notes(page)).toEqual(["one", "simon", "two", "three", "his draw"]);
  });

  test("dragging the handle moves a game", async ({ page }) => {
    await setup(page, { games: night.map(x => row(ME, x)) });
    await page.click("[data-gore]");
    const h = await page.locator('.orow[data-oid="a1"] .ohand').boundingBox(), top = await page.locator('.orow[data-oid="a3"]').boundingBox();
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await page.mouse.down();
    await page.mouse.move(h.x + h.width / 2, h.y - 20, { steps: 4 });
    await page.mouse.move(h.x + h.width / 2, top.y + 8, { steps: 6 });
    await page.mouse.up();
    await page.click("[data-osave]");
    await expect(page.locator(".olist")).toHaveCount(0);
    expect(await notes(page)).toEqual(["one", "three", "two"]);
  });
});

test.describe("friends' decks", () => {
  const rat = sfCard({ name: "Typhoid Rats", colors: ["B"], cmc: 1, eur: 0.5, oracle: "Deathtouch", keywords: ["Deathtouch"] }),
    murder = sfCard({ name: "Murder", colors: ["B"], type: "Instant", cmc: 3, eur: 2, oracle: "Destroy target creature." }),
    duress = sfCard({ name: "Duress", colors: ["B"], type: "Sorcery", cmc: 1, eur: 0.2 });
  const deck = (id, name, o = {}) => ({ id: "deck:" + id, kind: "deck", name, cols: ["B"], theme: "", size: 60, lands: { B: 24 }, updated: 1,
    cards: [{ name: rat.name, cid: rat.id, n: 4, why: "" }, { name: murder.name, cid: murder.id, n: 3, why: "" }], side: [{ name: duress.name, cid: duress.id, n: 2 }], ...o });
  // Chris logged the game and lent me his Mono Black, which only he has saved
  const lent = g("c1", "2026-12-20", [P("Adam", { uid: ME, deck: "mono-black", won: true }), P("Chris", { uid: CHRIS, deck: "Mono Red" })]);
  const cards = [rat, murder, duress];

  test("a deck you borrowed opens from the game, read-only, with what's in it and what you own", async ({ page }) => {
    await setup(page, { cards, items: [item(rat, { qty: 2 })], games: [row(CHRIS, lent), row(CHRIS, deck("mb", "Mono Black")),
      row(EVE, deck("eve", "Mono Red"))] }); // Eve isn't a friend, so her Mono Red is never offered
    await expect(page.locator(".vdk")).toHaveCount(1);
    await expect(page.locator(".vt", { hasText: "Mono Red" })).toContainText("No deck entry yet"); // noted, but never saved
    await expect(page.locator(".vdno")).toHaveCount(1);
    const before = JSON.stringify(page.sb.T.games.filter(r => r.user_id === CHRIS));
    await page.click(".vdk");
    const v = page.locator("#fdView");
    await expect(page.locator("#fdTitle")).toHaveText("Mono Black");
    await expect(v).toContainText("Chris's deck · read only · 31 cards: 7 spells + 24 lands");
    const murderRow = v.locator(".drow", { hasText: "Murder" });
    await expect(murderRow).toContainText("Removal: takes out a creature");
    await expect(murderRow).toContainText("all 3: £6.00");
    await expect(murderRow.locator(".fdn")).toHaveText("×3");
    await expect(v.locator(".drow", { hasText: "Typhoid Rats" })).toContainText("✓ you own 2");
    await expect(v).toContainText("Deck value £8.00 · most valuable: Murder");
    await expect(v.locator(".drow", { hasText: "Swamp" })).toContainText("×24");
    await expect(v.locator(".dsec", { hasText: "Sideboard" })).toContainText("Duress");
    await expect(v.locator("input, select, [data-dq], [data-dl], [data-dside]")).toHaveCount(0); // nothing to change
    await axe(page);
    await v.locator('[data-fsort="value"]').click();
    await expect(v.locator(".drow b").first()).toHaveText("Murder");
    await v.locator("[data-fz]").first().click();
    await expect(page.locator("#zTitle")).toHaveText("Murder · Chris");
    await page.click("#zClose");
    await page.keyboard.press("Escape"); // one step back, to the log
    await expect(page.locator("#fdDlg")).toBeHidden();
    await expect(page.locator("#logView")).toBeVisible();
    expect(JSON.stringify(page.sb.T.games.filter(r => r.user_id === CHRIS))).toBe(before);
  });

  test("a deck I lent opens as my own, and if we both have one of that name the player's own wins", async ({ page }) => {
    await setup(page, { cards, games: [row(ME, deck("mine", "Mono Black")), row(ME, deck("mine-red", "Mono Red")), row(CHRIS, deck("his-red", "Mono Red")),
      row(ME, g("m1", "2026-12-20", [P("Adam", { uid: ME, deck: "Mono Red" }), P("Chris", { uid: CHRIS, deck: "Mono Black", won: true })])),
      row(ME, g("m2", "2026-12-21", [P("Adam", { uid: ME }), P("Chris", { uid: CHRIS, deck: "Mono Red", won: true })]))] });
    await expect(page.locator(".vdk")).toHaveCount(3);
    const owners = await page.locator(".vdk").evaluateAll(l => l.map(b => [b.textContent.replace(/\s›/, ""), b.dataset.fby]));
    expect(owners).toEqual([["Mono Red", CHRIS], ["Mono Red", ME], ["Mono Black", ME]]);
    await page.locator(".vdk", { hasText: "Mono Black" }).click();
    await expect(page.locator("#dkName")).toHaveValue("Mono Black"); // the real, editable deck
  });

  test("the Decks page lists friends' decks, and always opens the latest version", async ({ page }) => {
    await setup(page, { cards, games: [row(CHRIS, deck("mb", "Mono Black")), row(CHRIS, { id: "deck:junk", kind: "deck", cards: [], cols: 5 }), row(EVE, deck("eve", "Eve's Deck"))] });
    await page.click("#playDlg [data-close]");
    await page.click("#deckBtn");
    const tiles = page.locator("#dkFriends .dcard");
    await expect(tiles).toHaveCount(1);
    await expect(tiles).toContainText("Chris · 31 cards");
    await expect(tiles.locator(".dimg")).toHaveCount(1);
    await axe(page);
    page.sb.T.games.find(r => r.id === "deck:mb").data = deck("mb", "Mono Black v2", { lands: { B: 20 } });
    await tiles.click();
    await expect(page.locator("#fdTitle")).toHaveText("Mono Black v2");
    await expect(page.locator("#fdView .drow", { hasText: "Swamp" })).toContainText("×20");
    await page.click("#fdBack");
    await expect(page.locator("#deckDlg")).toBeVisible();
  });

  test("a friend's row opens their collection and their decks, each with a way back", async ({ page }) => {
    await setup(page, { cards, games: [row(CHRIS, deck("mb", "Mono Black")), row(CHRIS, deck("rats", "Rat Pack", { updated: 5 }))] });
    await page.click("#playDlg [data-close]");
    await page.click("#friendsBtn");
    await expect(page.locator("#frList button")).toHaveText(["New cards", "Collection", "Decks", "Unfriend"]);
    await page.click("#frList [data-col]");
    await expect(page.locator('#cmpBody [data-tab="all"]')).toHaveAttribute("aria-pressed", "true");
    await page.click("#cmpDlg [data-close]");
    await page.click("#frList [data-decks]");
    await expect(page.locator("#fdTitle")).toHaveText("Chris's decks");
    await expect(page.locator("#fdView .dcard .nm")).toHaveText(["Rat Pack", "Mono Black"]); // latest first
    await axe(page);
    await page.locator("#fdView .dcard", { hasText: "Mono Black" }).click();
    await expect(page.locator("#fdTitle")).toHaveText("Mono Black");
    await expect(page.locator("#fdView")).toContainText("Murder");
    await page.keyboard.press("Escape"); // back to the list, then back to Friends
    await expect(page.locator("#fdTitle")).toHaveText("Chris's decks");
    await page.keyboard.press("Escape");
    await expect(page.locator("#fdDlg")).toBeHidden();
    await expect(page.locator("#friendDlg")).toBeVisible();
    await page.click("#frList [data-unf]");
    await axe(page);
  });
});
