// Helping newer players: Goldfish (sample hands and mulligans), the combat helper's rules engine, and upgrade paths.
const { test, expect } = require("@playwright/test");
const { FakeScryfall, world, openApp } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

test.describe("combat helper rules", () => {
  test.beforeEach(async ({ page }) => { await world(page); await openApp(page); });
  // c("name", power, toughness, ...keywords)
  const run = (page, att, blk) => page.evaluate(([a, b]) => {
    const mk = ([name, p, t, ...kw]) => ({ name, p, t, kw: new Set(kw) }), A = mk(a), B = b.map(mk), r = resolveCombat(A, B);
    return { attDies: r.dead.has(A), blkDies: B.map(x => r.dead.has(x)), player: r.playerDmg, gain: r.gain, notes: r.notes.join(" "), steps: (r.steps || []).join(" ") };
  }, [att, blk]);
  const cases = [
    ["2/2 trades with 2/2", ["Bear", 2, 2], [["Bear", 2, 2]], { attDies: true, blkDies: [true], player: 0 }],
    ["first strike kills before it's hit back", ["Knight", 2, 2, "First strike"], [["Bear", 2, 2]], { attDies: false, blkDies: [true] }],
    ["double strike unblocked hits twice", ["Duelist", 2, 2, "Double strike"], [], { player: 4 }],
    ["deathtouch kills anything it damages", ["Snake", 1, 1, "Deathtouch"], [["Giant", 5, 5]], { attDies: true, blkDies: [true] }],
    ["trample: lethal to the blocker, rest to the player", ["Beast", 5, 5, "Trample"], [["Bear", 2, 2]], { blkDies: [true], player: 3, attDies: false }],
    ["trample + deathtouch: 1 is lethal, 4 trample over", ["Hydra", 5, 5, "Trample", "Deathtouch"], [["Wall", 4, 4]], { blkDies: [true], player: 4, attDies: false }],
    ["ground creature can't block a flyer", ["Bird", 1, 1, "Flying"], [["Bear", 2, 2]], { player: 1, attDies: false, blkDies: [false] }],
    ["reach can block a flyer", ["Bird", 1, 1, "Flying"], [["Spider", 1, 3, "Reach"]], { attDies: true, blkDies: [false], player: 0 }],
    ["menace can't be blocked by one creature", ["Rogue", 3, 3, "Menace"], [["Bear", 2, 2]], { player: 3, attDies: false }],
    ["indestructible survives lethal damage", ["Statue", 2, 2, "Indestructible"], [["Giant", 5, 5]], { attDies: false, blkDies: [false] }],
    ["lifelink gains what it deals", ["Cleric", 3, 3, "Lifelink"], [["Bear", 2, 2]], { blkDies: [true], gain: { att: 3, blk: 0 } }],
    ["two blockers: damage assigned in order", ["Ogre", 3, 3], [["Bear", 2, 2], ["Cub", 2, 2]], { attDies: true, blkDies: [true, false] }],
    ["double strike vs bigger blocker: both die (regular damage is simultaneous)", ["Duelist", 2, 2, "Double strike"], [["Troll", 3, 3]], { attDies: true, blkDies: [true] }],
    ["defender can't attack", ["Wall", 0, 5, "Defender"], [], { player: 0 }],
  ];
  for (const [name, att, blk, want] of cases) test(name, async ({ page }) => {
    const r = await run(page, att, blk);
    for (const k of Object.keys(want)) expect(r[k], k).toEqual(want[k]);
  });
  test("explanations say why", async ({ page }) => {
    expect((await run(page, ["Bird", 1, 1, "Flying"], [["Bear", 2, 2]])).notes).toContain("only creatures with flying or reach can block it");
    expect((await run(page, ["Knight", 2, 2, "First strike"], [["Bear", 2, 2]])).steps).toContain("before dealing regular damage");
  });
});

test("combat tab: type card names and the fight resolves with their real stats", async ({ page }) => {
  const knight = { ...sfCard({ name: "White Knight", colors: ["W"], type: "Creature — Human Knight", keywords: ["First strike"] }), power: "2", toughness: "2" };
  const bear = { ...sfCard({ name: "Grizzly Bears", colors: ["G"], type: "Creature — Bear" }), power: "2", toughness: "2" };
  await world(page, { scryfall: new FakeScryfall({ cards: [knight, bear] }) });
  await openApp(page);
  await page.click("#playBtn");
  await page.click('[data-pt="combat"]');
  await page.locator('[data-cbs="att"] .cbn').fill("White Knight"); await page.locator('[data-cbs="att"] .cbn').press("Tab");
  await expect(page.locator('[data-cbs="att"] [data-kw="First strike"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator('[data-cbs="blk:0"] .cbn').fill("Grizzly Bears"); await page.locator('[data-cbs="blk:0"] .cbn').press("Tab");
  await expect(page.locator(".cbout")).toContainText("White Knight: survives");
  await expect(page.locator(".cbout")).toContainText("Grizzly Bears: dies");
  await page.locator('[data-cbs="blk:0"] [data-kw="First strike"]').click(); // give the bear first strike too
  await expect(page.locator(".cbout")).toContainText("White Knight: dies");
});

test("goldfish: deal seven, mulligan the London way, keep, and draw; 1,000-hand test reports the split", async ({ page }) => {
  const items = []; for (let i = 0; i < 12; i++) items.push(item(sfCard({ name: `Knight ${i}`, colors: ["W"], type: "Creature — Knight", cmc: 1 + (i % 4) }), { qty: 3 }));
  await world(page); await openApp(page, { items });
  await page.click("#deckBtn"); await page.click('[data-pc="W"]'); await page.click("#dkGo");
  await page.click("#dkFish");
  await expect(page.locator(".fhand .fc")).toHaveCount(7);
  await expect(page.locator(".fverdict")).toContainText(/Keep|Risky keep|Mulligan/);
  await page.click("#fMull");
  await expect(page.locator(".fhand .fc")).toHaveCount(7); // London: draw seven again...
  await expect(page.locator("#fKeep")).toBeDisabled();      // ...then choose one for the bottom
  await page.locator(".fhand .fc").first().click();
  await page.click("#fKeep");
  await expect(page.locator(".fhand .fc")).toHaveCount(6);
  expect(await page.evaluate(() => FS.lib.length)).toBe(60 - 6);
  await page.click("#fDraw");
  await expect(page.locator(".fhand .fc")).toHaveCount(7);
  await page.click("#fSim");
  await expect(page.locator(".simk")).toContainText("% keep");
  const r = await page.evaluate(() => FS.sim);
  expect(r.keep + r.risky + r.mull).toBe(1000);
  expect(await page.evaluate(() => [flags().fish, flags().sim])).toEqual([1, 1]);
});

test("goldfish verdicts teach: no lands is a mulligan, three lands and cheap plays is a keep", async ({ page }) => {
  await world(page); await openApp(page);
  const v = await page.evaluate(() => {
    const d = { size: 60 }, land = k => ({ k, basic: "W", name: "Plains" }), spell = (k, cmc) => ({ k, name: "S" + k, c: { colors: ["W"], cmc, type: "Creature", roles: [] } });
    return [judge([1, 2, 3, 4, 5, 6, 7].map(k => spell(k, 2)), d).v, judge([land(1), land(2), land(3), spell(4, 1), spell(5, 2), spell(6, 3), spell(7, 4)], d).v, judge([1, 2, 3, 4, 5, 6, 7].map(land), d).v];
  });
  expect(v).toEqual(["mull", "keep", "mull"]);
});

test("upgrade paths: weak expensive cards out, cheap cards the deck needs in, within budget; tap either card to read it; Swap applies it", async ({ page }) => {
  const items = []; for (let i = 0; i < 10; i++) items.push(item(sfCard({ name: `Big Knight ${i}`, colors: ["W"], type: "Creature — Knight", cmc: 6 }), { qty: 3 }));
  const web = [sfCard({ name: "Tiny Squire", colors: ["W"], type: "Creature — Human", cmc: 1, eur: 0.1 }), sfCard({ name: "Pricey Angel", colors: ["W"], type: "Creature — Angel", cmc: 1, eur: 40 })];
  await world(page, { scryfall: new FakeScryfall({ cards: web }) }); await openApp(page, { items });
  await page.click("#deckBtn"); await page.click('[data-pc="W"]'); await page.click("#dkGo");
  const row = page.locator(".upr").first();
  await expect(row).toContainText("Tiny Squire");
  await expect(page.locator("#dkUp")).not.toContainText("Pricey Angel"); // over the £5 budget
  await expect(row.locator(".upo")).toContainText("Big Knight");
  await row.locator('[data-upv$=":i"]').click(); // either card opens, so you can judge the swap yourself
  await expect(page.locator("#eTitle")).toHaveText("Tiny Squire");
  await page.click("#editDlg [data-close]");
  await row.locator('[data-upv$=":o"]').click();
  await expect(page.locator("#eTitle")).toHaveText(/Big Knight/);
  await page.click("#editDlg [data-close]");
  await row.locator("[data-upgo]").click();
  expect(await page.evaluate(() => DK.cards.some(c => c.name === "Tiny Squire"))).toBe(true);
  expect(await page.evaluate(() => flags().upgrade)).toBe(1);
});
