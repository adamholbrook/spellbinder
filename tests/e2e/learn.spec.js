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

test("what a card does: removal means dealing with a creature on the battlefield, and every card gets an honest description", async ({ page }) => {
  await world(page);
  await openApp(page);
  const got = await page.evaluate(() => {
    const C = [
      ["Immersturm Predator", "Creature — Vampire Dragon", "Flying\nWhenever Immersturm Predator becomes tapped, exile up to one target card from a graveyard and put a +1/+1 counter on Immersturm Predator.\nSacrifice another creature: Immersturm Predator gains indestructible until end of turn. Tap it.", ["Flying"], "4", "4"],
      ["Lobelia Sackville-Baggins", "Legendary Creature — Halfling Citizen", "When Lobelia Sackville-Baggins enters the battlefield, exile target artifact or creature card from an opponent's graveyard.", [], "2", "2"],
      ["Viashino Pyromancer", "Creature — Lizard Wizard", "When Viashino Pyromancer enters the battlefield, it deals 2 damage to target player or planeswalker.", [], "2", "1"],
      ["Goblin Trashmaster", "Creature — Goblin Warrior", "Other Goblins you control get +1/+1.\nSacrifice a Goblin: Destroy target artifact.", [], "3", "3"],
      ["Parasitic Impetus", "Enchantment — Aura", "Enchant creature\nEnchanted creature gets +2/+0.\nWhenever enchanted creature attacks, each opponent loses 2 life and you gain 2 life."],
      ["Supernatural Stamina", "Instant", "Until end of turn, target creature gets +2/+0 and gains \"When this creature dies, return it to the battlefield tapped under its owner's control.\""],
      ["Demonic Pact", "Enchantment", "At the beginning of your upkeep, choose one that hasn't been chosen —\n• Demonic Pact deals 4 damage to any target and you gain 4 life.\n• Target opponent discards two cards.\n• Draw two cards.\n• You lose the game."],
      ["Murder", "Instant", "Destroy target creature."],
      ["Wrath of God", "Sorcery", "Destroy all creatures. They can't be regenerated."],
      ["Swathcutter Giant", "Creature — Giant Soldier", "Vigilance\nWhenever this creature attacks, it deals 1 damage to each creature defending player controls.", ["Vigilance"], "5", "5"],
      ["Claustrophobia", "Enchantment — Aura", "Enchant creature\nWhen this Aura enters, tap enchanted creature.\nEnchanted creature doesn't untap during its controller's untap step."],
      ["Imprisoned in the Moon", "Enchantment — Aura", "Enchant creature, land, or planeswalker\nEnchanted permanent is a colorless land with \"{T}: Add {C}\" and loses all other card types and abilities."],
      ["Utopia Sprawl", "Enchantment — Aura", "Enchant Forest\nWhenever enchanted Forest is tapped for mana, its controller adds an additional one mana of the chosen color. {T}: Add {G}."],
      ["Small Sweep", "Sorcery", "Small Sweep deals 1 damage to each creature."],
      ["Big Sweep", "Sorcery", "Big Sweep deals 3 damage to each creature."],
      ["Ground Sweep", "Sorcery", "Ground Sweep deals X damage to each creature without flying and each player."],
      ["One-sided Sweep", "Sorcery", "One-sided Sweep deals 2 damage to each creature you don't control."],
      ["Sweeping Giant", "Creature — Giant", "When Sweeping Giant enters, it deals 3 damage to each other creature.", [], "5", "5"],
    ];
    return Object.fromEntries(C.map(([name, type_line, oracle_text, keywords = [], power, toughness]) => [name, cardJob({ name, type_line, oracle_text, keywords, power, toughness })]));
  });
  expect(got["Immersturm Predator"]).toEqual({ roles: [], job: "4/4 with flying" }); // a graveyard card isn't a creature in play
  expect(got["Lobelia Sackville-Baggins"].roles).toEqual([]);
  expect(got["Viashino Pyromancer"]).toEqual({ roles: [], job: "2/1, burns a player for 2" }); // face damage isn't removal
  expect(got["Goblin Trashmaster"]).toEqual({ roles: [], job: "Answer: destroys an artifact" });
  expect(got["Parasitic Impetus"].job).toBe("Aura: buffs one of your creatures");
  expect(got["Supernatural Stamina"].job).toBe("Combat trick: pumps a creature for a turn");
  expect(got["Demonic Pact"]).toEqual({ roles: ["removal", "draw"], job: "Removal: 4 damage to any target" });
  expect(got["Murder"]).toEqual({ roles: ["removal"], job: "Removal: takes out a creature" });
  expect(got["Wrath of God"]).toEqual({ roles: ["removal"], job: "Board wipe: clears the creatures" });
  // Auras that switch a creature off are removal, whatever else their text mentions
  for (const n of ["Claustrophobia", "Imprisoned in the Moon"]) expect(got[n], n).toEqual({ roles: ["removal"], job: "Removal: shuts down one of theirs while it's attached" });
  expect(got["Utopia Sprawl"].roles).toEqual(["ramp"]);
  // 1 damage to everything isn't a board wipe, or removal; bigger sweeps say how much, and to whom
  expect(got["Swathcutter Giant"]).toEqual({ roles: [], job: "5/5 with vigilance, pings each of their creatures for 1" });
  expect(got["Small Sweep"]).toEqual({ roles: [], job: "Pings each creature for 1" });
  expect(got["Big Sweep"]).toEqual({ roles: ["removal"], job: "Board wipe: 3 damage to each creature" });
  expect(got["Ground Sweep"]).toEqual({ roles: ["removal"], job: "Board wipe: X damage to each creature without flying" });
  expect(got["One-sided Sweep"]).toEqual({ roles: ["removal"], job: "Board wipe: 2 damage to each of their creatures" });
  expect(got["Sweeping Giant"]).toEqual({ roles: ["removal"], job: "5/5 that deals 3 damage to each creature" });
});

test("cards saved before the classifier changed get their details fetched again on load", async ({ page }) => {
  const c = sfCard({ name: "Murder", colors: ["B"], type: "Instant", cmc: 3, oracle: "Destroy target creature." });
  await world(page, { scryfall: new FakeScryfall({ cards: [c] }) });
  const it = item(c);
  it.card.rv = 1; // an old save
  it.card.roles = [];
  await openApp(page, { items: [it] });
  await expect.poll(() => page.evaluate(() => S.items[0].card.rv)).toBe(5);
  expect(await page.evaluate(() => S.items[0].card)).toMatchObject({ roles: ["removal"], job: "Removal: takes out a creature" });
});
