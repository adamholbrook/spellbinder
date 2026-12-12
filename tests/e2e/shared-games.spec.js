// Shared game history between friends: picking friends as players, seeing games they logged,
// never double-counting a game you both logged, and linking games typed before you were friends.
const { test, expect } = require("@playwright/test");
const { FakeSupabase, world, openApp, signIn } = require("../helpers/world");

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

async function setup(page, { games = [], shares = [{ owner: ME, viewer: CHRIS }, { owner: CHRIS, viewer: ME }] } = {}) {
  page.sb = new FakeSupabase({ profiles: [{ user_id: ME, name: "Adam" }, { user_id: CHRIS, name: "Chris" }, { user_id: EVE, name: "Eve" }], shares, games });
  await world(page, { supabase: page.sb });
  await openApp(page);
  await signIn(page);
  await page.click("#playBtn");
  await page.click('[data-pt="log"]');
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
