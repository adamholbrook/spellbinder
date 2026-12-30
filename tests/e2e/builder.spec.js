// The deck builder's brain: reading what cards do, building a plan with both halves, ideas, your own AI, and tap-to-change.
const { test, expect } = require("@playwright/test");
const { world, openApp, FakeScryfall } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

/* A collection where a lifelink deck exists but isn't obvious: plenty of cards that gain life, a few that reward it, and
   shinier cards that have nothing to do with it. Real wording, because the wording is what's being read. */
const many = (n, f) => Array.from({ length: n }, (_, i) => sfCard(f(i)));
const cards = () => [
  ...many(8, i => ({ name: `Bloodbond Bat ${i}`, type: "Creature — Vampire Bat", colors: ["B"], cmc: 1 + (i % 4), cost: "{1}{B}", keywords: ["Flying", "Lifelink"], oracle: "Flying, lifelink" })),
  ...many(3, i => ({ name: `Pridemate ${i}`, type: "Creature — Vampire Soldier", colors: ["B"], cmc: 2, cost: "{1}{B}", oracle: `Whenever you gain life, put a +1/+1 counter on Pridemate ${i}.` })),
  sfCard({ name: "Blood Lord", type: "Creature — Vampire Knight", colors: ["B"], cmc: 4, cost: "{2}{B}{B}", rarity: "rare", oracle: "Other Vampires you control get +1/+1." }),
  ...many(4, i => ({ name: `Murder ${i}`, type: "Instant", colors: ["B"], cmc: 3, cost: "{1}{B}{B}", oracle: "Destroy target creature." })),
  ...many(10, i => ({ name: `Shiny Ogre ${i}`, type: "Creature — Ogre", colors: ["B"], cmc: 2 + (i % 4), cost: "{2}{B}", rarity: "mythic", eur: 20, oracle: "" })),
  ...many(8, i => ({ name: `Hill Goblin ${i}`, type: "Creature — Goblin", colors: ["R"], cmc: 1 + (i % 4), cost: "{1}{R}", keywords: ["Haste"], oracle: "Haste" })),
  sfCard({ name: "Goblin Chief", type: "Creature — Goblin", colors: ["R"], cmc: 3, cost: "{2}{R}", oracle: "Other Goblins you control get +1/+1 and have haste." }),
  ...many(4, i => ({ name: `Bolt ${i}`, type: "Instant", colors: ["R"], cmc: 1, cost: "{R}", oracle: `Bolt ${i} deals 3 damage to any target.` })),
];
/* saved before the app knew how to read cards for themes, so opening it also proves they're fetched again */
const start = async (page, o = {}) => {
  const c = cards(),
    items = c.map(x => { const it = item(x, { qty: 2 }); delete it.card.syn; it.card.rv = 5; return it; });
  const w = await world(page, { scryfall: new FakeScryfall({ cards: [...c, sfCard({ name: "Not Mine", type: "Creature — Vampire", colors: ["B"] }), sfCard({ name: "Swamp", type: "Basic Land — Swamp", colors: [] })] }) });
  await openApp(page, { items, ...o });
  await page.waitForFunction(() => S.items.length && S.items.every(i => i.card.rv === ROLE_V && i.card.syn));
  await page.click("#deckBtn");
  return w;
};
const deck = page => page.evaluate(() => ({ ...DK, n: deckInfo(DK).total, names: DK.cards.flatMap(c => Array(c.n).fill(c.name)) }));

test("reads what a card does from its rules text, not from its name or its reminder text", async ({ page }) => {
  await world(page, {}); await openApp(page);
  const syn = (oracle_text, o = {}) => page.evaluate(c => synOf(c), { name: "Some Card", type_line: "Creature — Human", oracle_text, ...o });
  expect(await syn("Whenever you gain life, draw a card.")).toEqual(["life*"]);
  expect(await syn("When Some Card enters, you gain 3 life.")).toEqual(expect.arrayContaining(["life+", "blink*"]));
  expect(await syn("Other Elves you control get +1/+1.")).toEqual(["@Elf*"]);
  expect(await syn("Create two 1/1 black Rat creature tokens.")).toEqual(expect.arrayContaining(["tokens+", "@Rat+"]));
  expect(await syn("Destroy target Vampire.")).toEqual([]); // hates them, doesn't help them
  expect(await syn("Deathtouch (If you gain life, this reminder isn't what it does.)")).toEqual([]);
  expect(await syn("Whenever another creature dies, you lose 1 life.")).toEqual(["sac*"]);
  expect(await syn("Return target creature to its owner's hand.")).toEqual([]); // bouncing theirs isn't blinking yours
  expect(await syn("As Some Card enters, choose a creature type. Creatures of the chosen type get +1/+1.")).toContain("@*");
  expect(await syn("Vampire Lore gets it wrong: Vampire Lore has flying.", { name: "Vampire Lore" })).toEqual([]); // its own name
});

test("understands a request in plain words, shows what it heard, and builds it", async ({ page }) => {
  await start(page);
  await page.locator("#dkTheme").pressSequentially("from my cards can you help me build a black vampire deck");
  await expect(page.locator("#dkSays")).toHaveText("I'll build: Black · Vampires · 60 cards");
  await expect(page.locator('[data-pc="B"]')).toHaveAttribute("aria-pressed", "true");
  await page.fill("#dkTheme", "a quick 40 card red goblin deck, no blue");
  await expect(page.locator("#dkSays")).toContainText("Red · Goblins · fast · no blue · 40 cards");
  await expect(page.locator('[data-pc="B"]')).toHaveAttribute("aria-pressed", "false"); await expect(page.locator("#dkSize")).toHaveValue("40");
  await page.fill("#dkTheme", "vampires with flumph"); await expect(page.locator("#dkSays")).toContainText("I don't know “flumph”");
  await page.fill("#dkTheme", "a deck around blood lord"); await expect(page.locator("#dkSays")).toContainText("built around Blood Lord");
  await page.press("#dkTheme", "Enter"); await expect(page.locator("#dkName")).toBeVisible();
  const d = await deck(page); expect(d.names).toContain("Blood Lord"); expect(d.cols).toEqual(["B"]);
});

for (const [say, c, p, k] of [
  ["white elves", "W", "@Elf", 60], ["something orzhov with lifelink", "WB", "life", 60], ["Hey, could you make me a really good dragon deck please?", "", "@Dragon", 60],
  ["big green monsters", "G", "ramp", 60], ["+1/+1 counters", "", "counters", 60], ["ub zombies", "UB", "@Zombie", 60], ["blue wizards and spells", "U", "spells,@Wizard", 60], ["zombies, bringing things back, and some control", "", "yard,@Zombie", 60], ["fairies or mice", "", "@Faerie,@Mouse", 60],
]) test(`asking for "${say}"`, async ({ page }) => {
  await world(page, {}); await openApp(page);
  const a = await page.evaluate(s => readAsk(s), say); expect([a.cols.join(""), a.plan.join(","), a.odd]).toEqual([c, p, []]);
});

test("a lifelink deck has cards that gain life and the cards that reward it, ahead of shinier ones", async ({ page }) => {
  await start(page); await page.fill("#dkTheme", "lifelink"); await page.click('[data-pc="B"]'); await page.selectOption("#dkSize", "40"); await page.click("#dkGo");
  const d = await deck(page), n = re => d.names.filter(x => re.test(x)).length;
  expect(d.n).toBe(40); expect(n(/Bat/)).toBeGreaterThan(8); expect(n(/Pridemate/)).toBeGreaterThan(3); expect(n(/Murder/)).toBeGreaterThan(1);
  expect(n(/Ogre/)).toBeLessThan(n(/Pridemate/)); // worth £20 each, and no use here
  await expect(page.locator(".drow", { hasText: "Pridemate 0" })).toContainText("Better when you gain life");
});

test("a fast deck still comes out at exactly the right size", async ({ page }) => {
  await start(page);
  for (const [t, n] of [["a fast deck", "40"], ["vampires", "40"]]) {
    await page.fill("#dkTheme", t); await page.selectOption("#dkSize", n); await page.click("#dkGo"); expect((await deck(page)).n).toBe(+n); await page.click("#dkBack");
  }
});

test("What can I build? finds the decks in your cards; open one, come back, and save it", async ({ page }) => {
  await start(page); await page.click('[data-dpage="ideas"]'); await expect(page.locator("#dkTitle")).toHaveText("What can I build?");
  await page.click('[data-idsize="40"]'); const ideas = page.locator(".idea"); await expect(ideas.first()).toBeVisible();
  const black = ideas.filter({ hasText: /Vampires|Life gain/ }).first(); await expect(black).toContainText(/\d+ (Vampires|cards that gain you life),/); await expect(ideas.filter({ hasText: "Goblins" })).toHaveCount(1);
  const names = await page.locator(".idn").allTextContents(); expect(new Set(names).size).toBe(names.length);
  await black.click(); await expect(page.locator("#dkBack")).toHaveText("‹ Ideas");
  const d = await deck(page); expect(d.n).toBe(40); expect(await page.evaluate(() => deckNeeds(DK).n)).toBe(0); // only cards you own
  await page.click("#dkBack"); await expect(ideas.filter({ hasText: "Goblins" })).toBeVisible(); await black.click();
  await page.click("#dkSave"); await page.click("#dkBack"); await page.click("#dkBack"); await expect(page.locator(".dcard[data-open]")).toHaveCount(1);
});

test("ideas use only your own cards unless you say otherwise, and say what the rest would cost", async ({ page }) => {
  const c = cards(), angel = many(14, i => ({ name: `Wanted Vampire ${i}`, type: "Creature — Vampire", colors: ["B"], cmc: 1 + (i % 4), cost: "{1}{B}", rarity: "mythic", eur: 10, keywords: ["Lifelink"], oracle: "Lifelink" }));
  const raw = (x, o) => { const it = item(x, o); delete it.card.syn; it.card.rv = 5; return it; };
  await world(page, { scryfall: new FakeScryfall({ cards: [...c, ...angel] }) });
  /* Chris's case: "Wishlist" was ticked in the builder once, and is remembered */
  await openApp(page, { items: [...c.map(x => raw(x, { qty: 2 })), ...angel.map(x => raw(x, { wish: true, qty: 2 }))], extra: { "spellbinder.dkSrc": { own: true, wish: true, any: false } } });
  await page.waitForFunction(() => S.items.length && S.items.every(i => i.card.rv === ROLE_V && i.card.syn));
  await page.click("#deckBtn"); await page.click('[data-dpage="ideas"]'); await page.click('[data-idsize="40"]');
  const ideas = page.locator(".idea"), src = k => page.locator(`[data-idsrc="${k}"]`), needs = () => page.evaluate(() => IDEAS.list.map(o => deckNeeds(o.d).n));
  await expect(src("own")).toHaveAttribute("aria-pressed", "true"); await expect(ideas.first()).toBeVisible();
  expect((await needs()).every(n => n === 0)).toBe(true); await expect(page.locator(".idneed")).toHaveCount(0); await expect(page.locator("#deckView")).not.toContainText("Wanted Vampire");
  /* changing one with a tap doesn't slip in something you'd have to buy */
  await ideas.filter({ hasText: /Vampires|Life gain/ }).first().click(); await page.locator('[data-adj="t0"]').click(); expect(await page.evaluate(() => deckNeeds(DK).n)).toBe(0); await page.click("#dkBack");
  await src("both").click(); await expect(page.locator(".idneed").first()).toContainText(/\d+ cards? to buy from your wishlist, about £\d/);
  const both = await needs(); await expect(page.locator(".idok")).toHaveCount(await page.evaluate(() => IDEAS.list.filter(o => !deckNeeds(o.d).n && !thinOf(o.r, o.plan, 40).length).length)); expect(Math.max(...both)).toBeGreaterThan(0);
  await src("wish").click(); await expect(page.locator(".idhead")).toContainText("the 14 different cards on your wishlist"); await expect(ideas.first()).toBeVisible();
  expect(await page.evaluate(() => IDEAS.list.every(o => o.d.cards.every(x => x.name.startsWith("Wanted"))))).toBe(true);
  await page.click("#dkBack"); await page.click('[data-dpage="ideas"]'); await expect(src("own")).toHaveAttribute("aria-pressed", "true");
});

test("too few cards for a deck says so and what to do about it", async ({ page }) => {
  await world(page, {}); await openApp(page, { items: [item(sfCard({ name: "Lonely" }))] }); await page.click("#deckBtn"); await page.click('[data-dpage="ideas"]');
  await expect(page.locator(".idnone")).toContainText("Not quite enough cards");
});

test("your own AI: copies your cards with what they do, and turns its answer back into a deck", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await start(page); await page.fill("#dkTheme", "a black vampire deck"); await page.click('[data-dpage="ai"]');
  await expect(page.locator("#aiWant")).toHaveValue("a black vampire deck"); await expect(page.locator("#aiLoad")).toContainText("Your 26 cards are ready"); // black ones only
  await page.click("#aiCopy"); await expect(page.locator("#aiCopy")).toHaveText("✓ Copied");
  const t = await page.evaluate(() => navigator.clipboard.readText());
  expect(t).toContain("What I want: a black vampire deck"); expect(t).toContain("2 Blood Lord | {2}{B}{B} | Creature - Vampire Knight | rare | Other Vampires you control get +1/+1."); expect(t).not.toContain("Goblin");
  await page.fill("#aiBack", "Great choice! Here's your deck:\n\n```\nDeck: Night Shift\n2 Blood Lord\n2x Bloodbond Bat 0\n2 Pridemate 1\n1 Not Mine\n1 Totally Invented Card\n17 Swamp\n```\nWant me to tweak it?");
  await page.click("#aiGo"); await expect(page.locator("#dkName")).toHaveValue("Night Shift");
  const d = await deck(page); expect(d.lands.B).toBe(17); expect(d.names.sort()).toEqual(["Blood Lord", "Blood Lord", "Bloodbond Bat 0", "Bloodbond Bat 0", "Not Mine", "Pridemate 1", "Pridemate 1"]);
  await expect(page.locator("#toast")).toContainText("1 of them not yours yet"); await expect(page.locator("#toast")).toContainText("No such card: Totally Invented Card");
  await expect(page.locator(".drow.need")).toHaveCount(1);
});

test("an AI's answer is read however it's laid out", async ({ page }) => {
  await start(page); const read = t => page.evaluate(t => readAnswer(t).list, t);
  const want = ["2 Blood Lord", "1 Murder 0", "2 Pridemate 1", "10 Swamp"];
  expect(await read("**Creatures (4)**\n* 2x **Blood Lord** – boosts the team\n* 2 *Pridemate 1* (2 mana)\n\n**Removal**\n- 1 Murder 0: kills things\n\n**Lands**\n- 10 Swamp\n\nIn 2 turns you'll be ahead.").then(l => l.sort())).toEqual(want.slice().sort());
  expect(await read("| Qty | Card | Why |\n|---|---|---|\n| 2 | Blood Lord | lord |\n| 1 | Murder 0 | removal |\n| 2 | Pridemate 1 | grows |\n| 10 | Swamp | |")).toEqual(want);
  expect(await read("1. 2x Blood Lord\n2. 1x Murder 0\n3. 2x Pridemate 1\n4. 10x Swamp\n\nThe 2 Blood Lord copies are your best cards.")).toEqual(want);
  expect(await read("Blood Lord x2\nMurder 0 x1\nPridemate 1 (2)\nSwamp x10")).toEqual(want);
  expect(await read("What sort of deck do you like? I have 3 ideas for you.")).toEqual([]);
});

test("give a deck more of something: the weakest cards make way, the size stays put, and Undo puts it back", async ({ page }) => {
  await start(page); await page.fill("#dkTheme", "black vampires"); await page.selectOption("#dkSize", "40"); await page.click("#dkGo");
  await page.evaluate(() => { DK.cards = DK.cards.filter(c => !/Murder [12]/.test(c.name)); const n = 40 - deckInfo(DK).total; DK.lands.B += n; drawDeck(); });
  const was = await deck(page), rem = d => d.names.filter(x => /Murder/.test(x)).length;
  await page.click('[data-adj="rem"]'); const now = await deck(page);
  expect(now.n).toBe(40); expect(rem(now)).toBe(rem(was) + 3); await expect(page.locator(".adjnote")).toContainText("In: "); await expect(page.locator(".adjnote")).toContainText("Out: ");
  expect(now.names.filter(x => /Bat|Pridemate|Lord/.test(x)).length).toBeGreaterThanOrEqual(was.names.filter(x => /Bat|Pridemate|Lord/.test(x)).length - 3);
  await page.click("[data-undo]"); expect((await deck(page)).names).toEqual(was.names); await expect(page.locator(".adjnote")).toHaveCount(0);
  for (let i = 0; i < 4; i++) await page.click('[data-adj="rem"]');
  await expect(page.locator(".adjnote")).toContainText("no more removal"); const end = await deck(page); expect(end.n).toBe(40);
  for (const c of end.cards) expect(c.n).toBeLessThanOrEqual(2); // never more than you own
});

test("swap one card for the nearest thing you own", async ({ page }) => {
  await start(page); await page.fill("#dkTheme", "black vampires"); await page.selectOption("#dkSize", "40"); await page.click("#dkGo");
  const was = await deck(page), out = was.cards.find(c => /Murder|Bat/.test(c.name)).name;
  await page.click("[data-swapon]"); await page.click(`[data-swap="${out}"]`); const first = page.locator(".swo").first(), inn = await first.getAttribute("data-swapin");
  await first.click();
  const now = await deck(page), n = (d, x) => d.names.filter(y => y === x).length; expect(now.n).toBe(40); // as many copies as you have spare change places
  expect(n(now, out)).toBeLessThan(n(was, out)); expect(n(now, inn) - n(was, inn)).toBe(n(was, out) - n(now, out));
  await page.click("[data-undo]"); expect((await deck(page)).names.slice().sort()).toEqual(was.names.slice().sort());
  await page.click("[data-swapon]"); await expect(page.locator("[data-swap]")).toHaveCount(0); await expect(page.locator(".drow [data-dq]").first()).toBeVisible();
});

test("tokens are never offered as deck cards: not to your AI, not by the builder, not as an idea", async ({ page }) => {
  const tok = sfCard({ name: "Mighty Robot", type: "Token Artifact Creature — Robot", colors: [], rarity: "mythic", eur: 30, oracle: "Flying, lifelink", keywords: ["Flying", "Lifelink"] }), c = [...cards(), tok];
  await world(page, { scryfall: new FakeScryfall({ cards: c }) }); await openApp(page, { items: c.map(x => item(x, { qty: 4 })) }); await page.click("#deckBtn");
  const r = await page.evaluate(async () => ({ ai: aiText("", [], 60).includes("Mighty Robot"), deck: buildDeck([], "robots", 60, { own: true }).cards.some(o => o.name === "Mighty Robot"),
    ideas: (await findIdeas(60, { own: true })).some(o => o.d.cards.some(x => x.name === "Mighty Robot")), around: readAsk("around mighty robot").around, owned: pool().has("mighty robot") }));
  expect(r).toEqual({ ai: false, deck: false, ideas: false, around: "", owned: true });
});

test("leans towards the rarer cards that suit the deck, and never hands you one that loses you the game", async ({ page }) => {
  const z = (name, rarity, oracle, o = {}) => sfCard({ name, rarity, oracle, type: "Creature — Zombie", colors: ["B"], cmc: 3, cost: "{2}{B}", ...o });
  const c = [
    ...Array.from({ length: 24 }, (_, i) => z(`Plain Shambler ${i}`, "common", "", { cmc: 1 + (i % 5) })),
    z("Dread Champion", "rare", ""), z("Bone Tyrant", "mythic", "", { cmc: 5 }),
    z("Open Graves", "rare", "Whenever a nontoken creature you control dies, create a 2/2 black Zombie creature token.", { type: "Enchantment", cmc: 5 }),
    z("Cursed Pact", "mythic", "At the beginning of your upkeep, choose one that hasn't been chosen — • This enchantment deals 4 damage to any target. • Draw two cards. • You lose the game.", { type: "Enchantment", cmc: 4 }),
    z("Shiny Statue", "mythic", "", { type: "Creature — Golem", eur: 40 }),
  ];
  await world(page, { scryfall: new FakeScryfall({ cards: c }) }); await openApp(page, { items: c.map(x => item(x, { qty: 2 })) });
  await page.evaluate(async l => { S.items.forEach((it, i) => (it.card = slim(l[i]))); }, c);
  const names = await page.evaluate(() => buildDeck(["B"], "zombies", 40, { own: true }).cards.map(o => o.name));
  for (const n of ["Dread Champion", "Bone Tyrant", "Open Graves"]) expect(names).toContain(n);
  expect(names).not.toContain("Cursed Pact"); expect(names).not.toContain("Shiny Statue");
  expect(await page.evaluate(() => aiText("zombies", [], 40))).toMatch(/2 Bone Tyrant .*\| mythic \|/);
});

test("how do you want to play? the same request builds four different decks, and the answer goes everywhere it should", async ({ page }) => {
  const z = (name, o) => sfCard({ name, colors: ["B"], type: "Creature — Zombie", cost: "{B}", ...o });
  const c = [
    ...Array.from({ length: 24 }, (_, i) => z(`Shambler ${i}`, { cmc: 1 + (i % 4), oracle: "" })), ...Array.from({ length: 6 }, (_, i) => z(`Colossus ${i}`, { cmc: 5 + (i % 3), oracle: "" })),
    ...Array.from({ length: 8 }, (_, i) => z(`Slay ${i}`, { cmc: 2 + (i % 2), type: "Instant", oracle: "Destroy target creature." })), ...Array.from({ length: 4 }, (_, i) => z(`Study ${i}`, { cmc: 3, type: "Sorcery", oracle: "Draw two cards." })),
    ...Array.from({ length: 4 }, (_, i) => z(`Rock ${i}`, { cmc: 2, colors: [], type: "Artifact", oracle: "{T}: Add {B}.", produced_mana: ["B"] })),
  ];
  await world(page, { scryfall: new FakeScryfall({ cards: c }) }); await openApp(page, { items: c.map(x => item(x, { qty: 2 })) });
  await page.evaluate(l => S.items.forEach((it, i) => (it.card = slim(l[i]))), c); await page.click("#deckBtn"); const got = {};
  for (const [k, name] of [["fast", "Fast"], ["bal", "Balanced"], ["control", "Control"], ["big", "Go big"]]) {
    await page.fill("#dkTheme", "black zombies"); await page.locator(".plays").getByRole("button", { name }).click(); await page.click("#dkGo");
    got[k] = await page.evaluate(() => { const P = pool(), r = DK.cards.map(o => [o.n, P.get(fname(o.name)).it.card]), s = f => r.reduce((a, [n, c]) => a + (f(c) ? n : 0), 0);
      return { n: deckInfo(DK).total, avg: deckInfo(DK).avg, rem: s(c => /Slay/.test(c.name)), big: s(c => /Colossus/.test(c.name)), play: cleanDeck(DK).play }; });
    expect(got[k].n).toBe(60); await page.click("#dkBack");
  }
  expect(got.fast.avg).toBeLessThan(got.bal.avg); expect(got.fast.big).toBe(0); expect(got.control.rem).toBeGreaterThan(got.bal.rem); expect(got.big.big).toBeGreaterThan(got.bal.big);
  expect([got.fast.play, got.bal.play, got.control.play]).toEqual(["fast", undefined, "control"]); // kept with the deck, so its tips can allow for it
  /* saying it presses the button, and pressing another wins */
  await page.fill("#dkTheme", "fast zombies"); await expect(page.locator('[data-play="fast"]')).toHaveAttribute("aria-pressed", "true"); await expect(page.locator("#dkSays")).toContainText("fast");
  await page.click('[data-play="control"]'); await expect(page.locator("#dkSays")).toContainText("control"); await expect(page.locator("#dkSays")).not.toContainText("fast");
  await page.click('[data-dpage="ai"]'); await expect(page.locator('[data-aiplay="control"]')).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => aiText("zombies", [], 60, AIQ.play))).toContain("How I want it to play: Control");
});

test("a land that fetches a basic counts for the colours it can fetch", async ({ page }) => {
  await world(page, {}); await openApp(page);
  const r = await page.evaluate(() => {
    const land = (name, t) => slim({ id: name, name, type_line: "Land", oracle_text: t, prices: {}, finishes: ["nonfoil"] }), any = land("Passage", "{T}, Sacrifice this land: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle."),
      strand = land("Strand", "{T}, Pay 1 life, Sacrifice this land: Search your library for a Plains or Island card, put it onto the battlefield, then shuffle."), slow = land("Landscape", "{2}, {T}, Sacrifice this land: Search your library for up to two basic land cards that share a land type, put them onto the battlefield tapped, then shuffle.");
    const spell = k => ({ n: 4, name: k, c: { type: "Instant", colors: [k], mc: `{${k}}`, cmc: 1 } }), I = { total: 60, lands: 24, rows: [spell("U"), spell("B")], lrows: [{ n: 2, c: any }, { n: 1, c: strand }, { n: 3, c: slow }] };
    return { syn: [any, strand, slow].map(c => c.syn.find(x => x.startsWith("fetch")) || ""), have: Object.fromEntries(colourAsks({ lands: { U: 5, B: 9 } }, I).map(a => [a.k, a.have])) };
  });
  expect(r).toEqual({ syn: ["fetch", "fetch:WU", ""], have: { U: 8, B: 11 } });
});

test("the buttons under a deck put its creature type first and never say the same thing twice", async ({ page }) => {
  await start(page); await page.fill("#dkTheme", "black vampires, graveyard and card draw"); await page.click("#dkGo");
  const l = await page.locator(".adjs button").allTextContents(); expect(l[0]).toBe("Vampires"); expect(l).toContain("Graveyard"); expect(new Set(l).size).toBe(l.length);
  await page.locator(".adjs button").first().click(); await expect(page.locator(".adjnote")).toBeVisible();
});

test("getting your cards ready for your AI: one lookup, whatever you press meanwhile, and it's remembered next time", async ({ page }) => {
  const c = Array.from({ length: 300 }, (_, i) => sfCard({ name: `Page ${i}`, colors: [i % 2 ? "B" : "G"], oracle: `Draw ${i} cards.` }));
  await world(page, { scryfall: new FakeScryfall({ cards: c }) }); await openApp(page, { items: c.map(x => item(x)) });
  await page.waitForTimeout(500); await page.evaluate(() => { RTXT.clear(); window.asked = 0; const was = fetch; window.fetch = (u, o) => (/cards\/collection/.test(String(u?.url || u)) && window.asked++, was(u, o)); });
  await page.click("#deckBtn"); await page.click('[data-dpage="ai"]'); const pc = () => page.evaluate(() => +document.querySelector("#aiLoad .idbar").getAttribute("aria-valuenow"));
  await expect(page.locator("#aiLoad")).toContainText("Reading your 300 cards"); await expect(page.locator("#aiCopy")).toBeDisabled(); await expect.poll(pc).toBeGreaterThan(20);
  let was = await pc(); for (const k of ["fast", "control", "big", "bal", "fast"]) { await page.click(`[data-aiplay="${k}"]`); const now = await pc(); expect(now).toBeGreaterThanOrEqual(was); was = now; }
  await page.click('[data-aisize="40"]'); expect(await pc()).toBeGreaterThanOrEqual(was); await page.fill("#aiWant", "anything");
  await expect(page.locator("#aiCopy")).toBeEnabled(); await expect(page.locator("#aiLoad")).toContainText("Your 300 cards are ready"); await expect(page.locator("#aiCopy")).toHaveText("Copy the message");
  expect(await page.evaluate(() => window.asked)).toBe(4); // 75 at a time, and not one asked for twice
  expect(await page.evaluate(() => aiText("", [], 60))).toContain("| Draw 299 cards.");
  await page.click('[data-aic="B"]'); await expect(page.locator("#aiLoad")).toContainText("Your 150 cards are ready"); expect(await page.evaluate(() => window.asked)).toBe(4);
  /* kept on the device: opening it again has nothing to look up */
  await page.evaluate(() => { keepTexts(); return new Promise(r => setTimeout(r, 300)); }); await page.evaluate(() => { RTXT.clear(); rtxtBack = null; window.asked = 0; });
  await page.click("#dkBack"); await page.click('[data-dpage="ai"]'); await expect(page.locator("#aiCopy")).toBeEnabled(); expect(await page.evaluate(() => [window.asked, RTXT.size])).toEqual([0, 300]);
});

test("your AI's message still works when Scryfall can't be reached, and says what's missing", async ({ page }) => {
  await start(page); await page.evaluate(() => { RTXT.clear(); rtxtBack = { who: me_(), p: Promise.resolve() }; });
  await page.route("https://api.scryfall.com/**", r => r.abort()); await page.click('[data-dpage="ai"]');
  await expect(page.locator("#aiLoad")).toContainText("Ready, with a few gaps"); await expect(page.locator("#aiCopy")).toBeEnabled(); expect(await page.evaluate(() => aiText("", [], 60))).toContain("2 Murder 0 |");
});
