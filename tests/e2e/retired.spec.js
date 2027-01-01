// Retiring a deck: out of the way on the Decks page, but never out of your history.
const { test, expect } = require("@playwright/test");
const { FakeScryfall, FakeSupabase, world, openApp, signIn } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

const ME = "u-me", CHRIS = "u-chris";
const ghoul = sfCard({ name: "Ghoul", colors: ["B"], cmc: 2, eur: 1, type: "Creature — Zombie", power: "2", toughness: "2" }),
  lich = sfCard({ name: "Lich", colors: ["B"], cmc: 4, eur: 3, type: "Creature — Zombie", power: "4", toughness: "4" });
const T = iso => +new Date(iso);
const deck = (id, name, c, o = {}) => ({ id: "deck:" + id, kind: "deck", name, cols: ["B"], theme: "", size: 60, lands: { W: 0, U: 0, B: 24, R: 0, G: 0 }, updated: 1,
  cards: [{ name: c.name, cid: c.id, n: 4, why: "" }], side: [], ...o });
const game = (id, date, mine, theirs = "Mono Red", won = true) => ({ id, date, format: "Casual", note: "", players: [
  { name: "Adam", uid: ME, deck: mine, won }, { name: "Chris", uid: CHRIS, deck: theirs, won: !won }] });
async function setup(page, mine, his = []) {
  page.sb = new FakeSupabase({ profiles: [{ user_id: ME, name: "Adam" }, { user_id: CHRIS, name: "Chris" }],
    shares: [{ owner: ME, viewer: CHRIS }, { owner: CHRIS, viewer: ME }],
    games: [...mine.map(d => ({ user_id: ME, id: d.id, data: d })), ...his.map(d => ({ user_id: CHRIS, id: d.id, data: d }))],
    cards: [ghoul, lich].map(c => item(c, { qty: 1 })).map(i => ({ user_id: ME, id: i.id, data: i })) });
  await world(page, { supabase: page.sb, scryfall: new FakeScryfall({ cards: [ghoul, lich] }) });
  await openApp(page);
  await signIn(page);
}
const saved = (page, id) => page.sb.T.games.find(r => r.id === id).data;
const tiles = (page, where) => page.locator(`${where} [data-open] .nm`);

test("retire a deck and it moves to Retired decks; its games still open it, and it can come back", async ({ page }) => {
  await setup(page, [deck("z", "Zombies", ghoul), deck("l", "Liches", lich), game("n1", "2026-12-11", "Zombies")]);
  await page.click("#deckBtn");
  await expect(tiles(page, ".dmine")).toHaveCount(2);
  await expect(page.locator("#dkRet")).toHaveCount(0); // nothing retired, nothing to show
  await page.click('[data-open="deck:z"]');
  const active = page.locator('.dstatus [data-dstat="active"]'), retired = page.locator('.dstatus [data-dstat="retired"]');
  await expect(active).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".dneed")).toBeVisible(); // one Ghoul of four

  // an edit that isn't saved yet stays unsaved: only the status changes
  await page.locator('[data-dq="Ghoul"][data-d="-1"]').click();
  await retired.click();
  await expect(retired).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".dretnote")).toContainText("Retired");
  await expect(page.locator(".dneed")).toHaveCount(0);
  await expect(page.locator("#dkTips")).toHaveText("It's won 1 of 1 game so far, which is too few to judge by.");
  await expect(page.locator("#dkWon")).toHaveText("Won 1 of 1 · 100%");
  await expect(page.locator("#dkSave")).toBeEnabled();
  expect(saved(page, "deck:z").retired).toBeGreaterThan(0);
  expect(saved(page, "deck:z").cards[0].n).toBe(4);
  await page.click("#dkReset");
  await expect(retired).toHaveAttribute("aria-pressed", "true"); // Reset undoes the edit, not the retiring

  await page.click("#dkBack");
  await expect(tiles(page, "#dkRetList")).toHaveText(["Zombies"]);
  await expect(page.locator("#dkRet summary")).toHaveText("Retired decks (1)");
  await expect(page.locator('#dkRetList [data-open="deck:z"]')).not.toContainText("missing");
  await expect(tiles(page, ".dmine > .dlist")).toHaveText(["Liches"]);

  // folded away stays folded away
  await page.click("#dkRet summary");
  await expect(page.locator("#dkRetList")).toBeHidden();
  await page.click('[data-open="deck:l"]');
  await page.click("#dkBack");
  await expect(page.locator("#dkRetList")).toBeHidden();
  await page.keyboard.press("Escape");

  // from the game log
  await page.click("#logBtn");
  await expect(page.locator("#gDecks option[value='Zombies']")).toHaveCount(0); // not offered for a new game
  await expect(page.locator("#gDecks option[value='Liches']")).toHaveCount(1);
  await page.click(".vdk");
  await expect(page.locator("#dkName")).toHaveValue("Zombies");
  await expect(page.locator(".dretnote")).toBeVisible();

  await page.click(".dretnote button");
  await expect(active).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".dretnote")).toHaveCount(0);
  expect(saved(page, "deck:z").retired).toBeUndefined();
});

test("a new deck can take a retired one's name: each game opens, and counts for, the deck that played it", async ({ page }) => {
  await setup(page, [
    deck("new", "Zombies", lich, { updated: T("2026-12-28") }),
    deck("old", "Zombies", ghoul, { updated: T("2026-12-20"), retired: T("2026-12-20T12:00:00") }),
    game("n1", "2026-12-11", "Zombies"), game("n2", "2026-12-12", "zombies"), game("n3", "2026-12-29", "Zombies", "Mono Red", false)]);
  // how the old one did is on its tile, without having opened the game log first
  await page.click("#deckBtn");
  await expect(page.locator("#dkRetList .dwon")).toHaveText("Won 2 of 2 · 100%");
  await page.click('[data-open="deck:old"]');
  await expect(page.locator("#dkWon")).toHaveText("Won 2 of 2 · 100%");
  await page.click("#dkBack");
  await page.keyboard.press("Escape");
  await page.click("#logBtn");
  await expect(page.locator(".vdk")).toHaveCount(3);
  await expect(page.locator("#gDecks option[value='Zombies']")).toHaveCount(1); // the name's back in play
  const ids = await page.locator(".vdk").evaluateAll(l => l.map(b => b.dataset.fd));
  expect(ids).toEqual(["deck:new", "deck:old", "deck:old"]); // newest game first
  const rec = id => page.evaluate(i => { const r = deckRecord(D.list.find(d => d.id === i)); return [r.w, r.n]; }, id);
  expect(await rec("deck:old")).toEqual([2, 2]);
  expect(await rec("deck:new")).toEqual([0, 1]);
});

test("all your decks retired: it's back to making one, with the old ones underneath", async ({ page }) => {
  await setup(page, [deck("z", "Zombies", ghoul, { retired: T("2026-12-20") })]);
  await page.click("#deckBtn");
  await expect(page.locator(".dmine")).toContainText("No decks in play at the moment.");
  await expect(tiles(page, "#dkRetList")).toHaveText(["Zombies"]);
  await expect(page.locator("#dkRetList .meta")).toContainText("Retired 20 Dec 2026");
});

test("a friend's retired deck still opens from the game, and sits apart from the ones they play", async ({ page }) => {
  await setup(page, [game("n1", "2026-12-11", "Liches", "Old Red")],
    [deck("r", "Old Red", ghoul, { retired: T("2026-12-20") }), deck("b", "Blue", lich)]);
  await page.click("#logBtn");
  await page.click(".vdk");
  await expect(page.locator("#fdTitle")).toHaveText("Old Red");
  await expect(page.locator("#fdView")).toContainText("retired 20 Dec 2026");
  await page.evaluate(() => { $("fdDlg").close(); openFriendDecks("u-chris"); });
  await expect(page.locator("#fdView .dlist").first().locator(".nm")).toHaveText(["Blue"]);
  await expect(page.locator("#fdView .dretsec + .dlist .nm")).toHaveText(["Old Red"]);
});

test("bringing a retired deck back gives you exactly the deck you retired", async ({ page }) => {
  const d = deck("z", "Zombies", ghoul, { retired: T("2026-12-20"), side: [{ name: lich.name, cid: lich.id, n: 2 }] });
  await setup(page, [d, game("n1", "2026-12-11", "Zombies")]);
  await page.click("#deckBtn");
  await page.click('[data-open="deck:z"]');
  await expect(page.locator("#dkTips")).toContainText("won 1 of 1"); // its record, not tips on changing it
  await page.click(".dretnote button");
  await expect(page.locator(".dretnote")).toHaveCount(0);
  const now = saved(page, "deck:z");
  expect([now.name, now.cards, now.side, now.lands].map(x => JSON.stringify(x))).toEqual([d.name, d.cards, d.side, d.lands].map(x => JSON.stringify(x)));
});
