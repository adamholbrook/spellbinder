// Game nights: pod mode (friends linked to seats, decks, commander damage, who goes first, auto-logging),
// deck-vs-deck matchups, the monthly table, night MVP and Spellbinder Wrapped.
const { test, expect } = require("@playwright/test");
const { FakeSupabase, world, openApp, signIn } = require("../helpers/world");

const ME = "u-me", CHRIS = "u-chris";
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("en-CA"); };
const lastMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); d.setDate(10); return d.toLocaleDateString("en-CA"); };
const P = (name, o = {}) => ({ name, uid: "", deck: "", won: false, ...o });
const g = (id, date, players) => ({ id, date, format: "Casual", note: "", players });
const row = game => ({ user_id: ME, id: game.id, data: game });
const A = o => P("Adam", { uid: ME, ...o }), C = o => P("Chris", { uid: CHRIS, ...o });

async function setup(page, games = []) {
  page.sb = new FakeSupabase({ profiles: [{ user_id: ME, name: "Adam" }, { user_id: CHRIS, name: "Chris" }], shares: [{ owner: ME, viewer: CHRIS }, { owner: CHRIS, viewer: ME }], games: games.map(row) });
  await world(page, { supabase: page.sb });
  await openApp(page);
  await signIn(page);
  await page.click("#playBtn");
}

test("pod mode: link Chris to a seat with decks, and Game over logs the game by itself", async ({ page }) => {
  await setup(page);
  await page.click('[data-pt="life"]');
  await page.click("#lPodB");
  await expect(page.locator('[data-pw="0"]')).toHaveValue(ME); // your seat is linked to you
  await page.selectOption('[data-pw="1"]', CHRIS);
  await expect(page.locator('[data-pn="1"]')).toHaveValue("Chris");
  await page.fill('[data-pd="0"]', "Mono white"); await page.fill('[data-pd="1"]', "Mono black");
  await page.click("#lPodDone");
  await expect(page.locator('.lp[data-i="1"] .ldeck')).toContainText("Mono black");
  await page.evaluate(() => (L.p[0].name = "You")); // as it is when you're quicker than your friends list
  await page.click("#lEnd");
  await page.click('[data-win="0"]');
  await expect(page.locator(".vgame")).toHaveCount(1); // straight into the log, no form to fill in
  const saved = page.sb.T.games.find(r => r.data.players).data;
  expect(saved.players.map(p => [p.name, p.uid, p.deck, p.won])).toEqual([["Adam", ME, "Mono white", true], ["Chris", CHRIS, "Mono black", false]]);
  expect(await page.evaluate(() => flags().podlog)).toBe(1);
});

test("commander damage: tapping lowers life too, 21 from one commander knocks you out", async ({ page }) => {
  await setup(page);
  await page.click('[data-pt="life"]');
  await page.selectOption("#lS", "40");
  const p2 = page.locator('.lp[data-i="1"]');
  await p2.locator('[data-cm="0"][data-d="1"]').click();
  await expect(p2.locator(".n")).toContainText("39");
  await expect(p2.locator('[data-cm="0"][data-d="1"]')).toContainText("1");
  await page.evaluate(() => { L.p[1].cmd = { 0: 20 }; drawLife(); });
  await page.locator('.lp[data-i="1"] [data-cm="0"][data-d="1"]').click();
  await expect(page.locator('.lp[data-i="1"]')).toHaveClass(/dead/);
  expect(await page.evaluate(() => flags().cmdkill)).toBe(1);
  await page.locator('.lp[data-i="1"] [data-cm="0"][data-d="-1"]').click(); // a mis-tap can be undone
  await expect(page.locator('.lp[data-i="1"]')).not.toHaveClass(/dead/);
});

test("who goes first picks one player and says so", async ({ page }) => {
  await setup(page);
  await page.click('[data-pt="life"]');
  await page.click("#lSpin");
  await expect(page.locator(".lp.first")).toHaveCount(1, { timeout: 8000 });
  await expect(page.locator("#toast")).toContainText("goes first");
});

test("matchups, the monthly table, night MVP and Wrapped all come from the log", async ({ page }) => {
  await setup(page, [
    g("a1", day(0), [A({ deck: "Mono white", won: true }), C({ deck: "Mono black" })]),
    g("a2", day(0), [A({ deck: "Mono white", won: true }), C({ deck: "Mono black" })]),
    g("a3", day(0), [A({ deck: "Mono white" }), C({ deck: "Mono black", won: true })]),
    g("a4", day(0), [A({ deck: "Blue / Black" }), C({ deck: "Green", won: true })]),
  ]);
  await page.click("#playDlg [data-close]");
  await page.click("#logBtn");
  const mu = page.locator(".gcard table.mu");
  await expect(mu.locator("tr").first()).toContainText("Mono white");
  await expect(mu.locator("tr").first()).toContainText("vs Chris's");
  await expect(mu.locator("tr").first()).toContainText("2–1");
  await expect(page.locator(".nmvp")).toContainText("Night MVP: Adam & Chris · 2 wins");
  const table = page.locator(".ltab");
  await expect(table.locator("tr.me")).toContainText("Adam");
  await expect(table).toContainText("Chris");
  await page.click("#gWrap");
  const wrap = page.locator("#wrapView");
  await expect(wrap.locator(".wcard.w1")).toContainText("4");
  await expect(wrap).toContainText("Most-played deck");
  await expect(wrap).toContainText("Rival");
  await expect(wrap).toContainText("Nemesis deck");
  expect(await page.evaluate(() => flags().wrapped)).toBe(1);
});

test("new badges: night MVP, champion of a finished month, and a 3–0 matchup", async ({ page }) => {
  const lm = lastMonth(), games = [];
  for (let i = 0; i < 5; i++) games.push(g("m" + i, lm, [A({ deck: "Mono white", won: true }), C({ deck: "Mono black" })]));
  await setup(page, games);
  await page.click("#playDlg [data-close]");
  await page.click("#logBtn");
  await page.waitForFunction(() => badgesReady && BG);
  await page.evaluate(() => checkBadges());
  const got = await page.evaluate(() => Object.keys(BG));
  expect(got).toEqual(expect.arrayContaining(["mvp", "champ", "matchup"]));
  expect(got).not.toContain("mvp5"); // one night with 5 games is one MVP, not five
});
