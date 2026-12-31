// Commander: choosing a legend to lead, building 100 cards round it, sticking to its colours, and how strong the result is.
const { test, expect } = require("@playwright/test");
const { AxeBuilder } = require("@axe-core/playwright");
const { world, openApp, FakeScryfall } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

const many = (n, f) => Array.from({ length: n }, (_, i) => sfCard(f(i)));
const boss = () => sfCard({ name: "Vito, Bat Lord", type: "Legendary Creature — Vampire", colors: ["B"], ci: "BR", cmc: 3, cost: "{2}{B}", rarity: "mythic", pt: "3/3", oracle: "Whenever you gain life, each opponent loses 1 life.\n{R}: Bat Lord gains haste." });
/* `short` leaves too few cards for a hundred */
const cards = (short = false) => [
  boss(),
  sfCard({ name: "Oona, Lost", type: "Legendary Creature — Faerie", colors: ["U"], cmc: 4, cost: "{3}{U}", rarity: "rare", oracle: "Flying" }),
  ...many(short ? 10 : 26, i => ({ name: `Blood Bat ${i}`, type: "Creature — Bat", colors: ["B"], cmc: 1 + (i % 5), cost: "{1}{B}", keywords: ["Lifelink"], oracle: "Lifelink" })),
  ...many(short ? 3 : 12, i => ({ name: `Ogre ${i}`, type: "Creature — Ogre", colors: ["R"], cmc: 2 + (i % 4), cost: "{2}{R}" })),
  ...many(short ? 2 : 12, i => ({ name: `Murder ${i}`, type: "Instant", colors: ["B"], cmc: 3, cost: "{1}{B}{B}", oracle: "Destroy target creature." })),
  ...many(short ? 2 : 12, i => ({ name: `Rock ${i}`, type: "Artifact", colors: [], cmc: 2, cost: "{2}", oracle: "{T}: Add {B} or {R}." , ci: "BR" })),
  ...many(short ? 2 : 11, i => ({ name: `Lore ${i}`, type: "Sorcery", colors: ["B"], cmc: 3, cost: "{2}{B}", oracle: "Draw two cards." })),
  /* black to cast, but its text has a blue symbol: not allowed with a black-red commander */
  sfCard({ name: "Sneaky Rogue", type: "Creature — Rogue", colors: ["B"], ci: "UB", cmc: 2, cost: "{1}{B}", rarity: "mythic", keywords: ["Lifelink"], oracle: "Lifelink\n{U}: Draw a card." }),
  sfCard({ name: "Banned Thing", type: "Artifact", colors: [], ci: "", cmc: 0, legal: "banned", rarity: "mythic", oracle: "Draw three cards." }),
  sfCard({ name: "Both Peaks", type: "Land", colors: [], ci: "BR", cmc: 0, produced: ["B", "R"], oracle: "{T}: Add {B} or {R}." }),
  sfCard({ name: "Anyone's Tower", type: "Land", colors: [], ci: "", cmc: 0, produced: ["B", "G", "R", "U", "W"], oracle: "{T}: Add one mana of any color in your commander's color identity." }),
  sfCard({ name: "Sea Swamp", type: "Land", colors: [], ci: "UB", cmc: 0, produced: ["B", "U"], oracle: "{T}: Add {U} or {B}." }),
];
const start = async (page, c = cards(), { wish = [], more = [] } = {}) => {
  /* saved before the app knew about commanders, so this also proves everyone's cards get read again */
  const raw = (x, o) => { const it = item(x, o); for (const k of ["syn", "ci", "led"]) delete it.card[k]; it.card.rv = 8; return it; };
  await world(page, { scryfall: new FakeScryfall({ cards: [...more, ...c, ...wish, ...["Swamp", "Mountain"].map(n => sfCard({ name: n, type: `Basic Land — ${n}`, colors: [], ci: n[0] === "S" ? "B" : "R" }))] }) });
  await openApp(page, { items: [...c.map(x => raw(x, { qty: 2 })), ...wish.map(x => raw(x, { wish: true }))] });
  await page.waitForFunction(() => S.items.length && S.items.every(i => i.card.rv === ROLE_V && i.card.ci != null));
  await page.click("#deckBtn");
};
const leaders = async page => { await page.click('[data-dpage="ideas"]'); await page.click('[data-idsize="100"]'); };
const deck = page => page.evaluate(() => ({ ...DK, total: deckInfo(DK).total, landN: deckInfo(DK).lands, names: DK.cards.map(c => c.name) }));
const axe = async page => expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze()).violations.map(v => [v.id, v.nodes[0].html.slice(0, 120)])).toEqual([]);

test("pick a commander and it builds a hundred round it: one of each, only its colours, only what you own", async ({ page }) => {
  await start(page); await leaders(page);
  const first = page.locator("[data-lead]").first(); await expect(first).toContainText("Vito, Bat Lord"); await expect(first).toContainText(/\d+ cards go with it: Life gain/); await expect(first).toContainText("Enough for a full deck");
  await expect(page.locator("[data-lead]", { hasText: "Oona" })).toContainText("short of a full deck"); await axe(page);
  await first.click(); const d = await deck(page);
  expect(d.total).toBe(100); expect(d.landN).toBe(37); expect(d.cols).toEqual(["B", "R"]); expect(d.name).toBe("Vito, Bat Lord");
  expect(d.cards.filter(c => c.why === "Commander").map(c => c.name)).toEqual(["Vito, Bat Lord"]); expect(d.cards.every(c => c.n === 1)).toBe(true);
  for (const no of ["Oona, Lost", "Sneaky Rogue", "Banned Thing", "Sea Swamp"]) expect(d.names, no).not.toContain(no);
  for (const yes of ["Both Peaks", "Anyone's Tower"]) expect(d.names, yes).toContain(yes);
  expect(await page.evaluate(() => deckNeeds(DK).n)).toBe(0);
  await expect(page.locator(".dcmd")).toContainText("Leads the deck"); await axe(page);
  /* saved, opened again, still led by the same card */
  await page.click("#dkSave"); await page.click("#dkBack"); await expect(first).toBeVisible(); await page.click("#dkBack"); await page.locator(".dcard[data-open]").click();
  await expect(page.locator(".dcmd")).toContainText("Vito, Bat Lord"); await expect(page.locator("#dkState")).toContainText("saved"); await expect(page.locator("#dkState")).not.toContainText("unsaved");
});

test("not enough cards: it says how many short instead of padding, and Fill the gaps stays within the rules", async ({ page }) => {
  const shop = [...many(60, i => ({ name: `Shop Ghoul ${i}`, type: "Creature — Zombie", colors: ["B"], cmc: 2, cost: "{1}{B}", eur: 0.2 })), sfCard({ name: "Shop Spy", type: "Creature — Spy", colors: ["B"], ci: "UB", cmc: 2, cost: "{1}{B}", eur: 0.1 })];
  await start(page, cards(true), { more: shop }); await leaders(page);
  const first = page.locator("[data-lead]").first(); await expect(first).toContainText(/\d+ cards short of a full deck/); await first.click();
  const d = await deck(page); expect(d.total).toBeLessThan(70); await expect(page.locator(".dfill")).toContainText(`${100 - d.total} short of 100`);
  await page.click('.dfill [data-src="any"]'); await page.click('[data-fill="1"]'); await expect.poll(async () => (await deck(page)).total).toBeGreaterThan(d.total + 20);
  const e = await deck(page); expect(e.names).not.toContain("Shop Spy"); expect(e.cards.every(c => c.n === 1)).toBe(true);
});

test("the switch at the top: a commander from your wishlist, marked as one", async ({ page }) => {
  const want = sfCard({ name: "Dream Boss", type: "Legendary Creature — Bat", colors: ["B"], cmc: 4, cost: "{3}{B}", rarity: "mythic", eur: 12, oracle: "Other Bats you control get +1/+1." });
  await start(page, cards(), { wish: [want] }); await leaders(page); const it = page.locator("[data-lead]", { hasText: "Dream Boss" });
  await expect(page.locator("[data-lead]").first()).toBeVisible(); await expect(it).toHaveCount(0);
  await page.click('[data-idsrc="both"]'); await expect(it).toContainText("On your wishlist"); await it.click();
  expect(await page.evaluate(() => deckNeeds(DK))).toMatchObject({ n: 1, w: 1 }); await expect(page.locator(".dneed")).toContainText("1 card missing");
});

test("asking for one in your own words: by name it's built, otherwise you choose from the ones that match", async ({ page }) => {
  await start(page);
  await page.fill("#dkTheme", "a commander deck around Vito"); await expect(page.locator("#dkSize")).toHaveValue("100"); await expect(page.locator("#dkSays")).toContainText("100-card Commander deck"); await page.click("#dkGo");
  expect((await deck(page)).cards[0]).toMatchObject({ name: "Vito, Bat Lord", why: "Commander" });
  await page.click("#dkBack"); await page.fill("#dkTheme", "red commander deck"); await expect(page.locator("#dkSays")).toContainText("Next you pick who leads it"); await page.click("#dkGo");
  await expect(page.locator(".cmdask")).toContainText("Only showing red"); await expect(page.locator("[data-lead]")).toHaveCount(1);
  await page.click("[data-cmdclear]"); await expect(page.locator("[data-lead]")).toHaveCount(2);
});

test("a blank one: add a legend, make it the commander, and the deck takes its colours; change your mind", async ({ page }) => {
  await start(page); await page.selectOption("#dkSize", "100"); await page.click("#dkBlank");
  await expect(page.locator("[data-cmdgo]")).toBeVisible(); await expect(page.locator(".dfill")).toHaveCount(0); await axe(page); // who leads it comes first
  await page.fill("#dkFind", "oona"); await page.keyboard.press("Enter"); await page.fill("#dkFind", "vito"); await page.keyboard.press("Enter");
  await expect(page.locator("[data-cmdset]")).toHaveCount(2); await page.locator("[data-cmdset]", { hasText: "Vito" }).click();
  let d = await deck(page); expect(d.cols).toEqual(["B", "R"]); expect(d.name).toBe("Vito, Bat Lord");
  await expect(page.locator("#dkTips")).toContainText("1 card outside Vito's colours: Oona, Lost");
  await page.fill("#dkFind", "sneaky"); await expect(page.locator("#dkPick")).toContainText("Nothing else in these colours"); // black to cast, but not black enough
  await page.click("[data-cmdoff]"); await expect(page.locator("#dkTips")).toContainText("no commander yet"); await page.locator("[data-cmdset]", { hasText: "Oona" }).click();
  d = await deck(page); expect(d.cols).toEqual(["U"]);
  await page.click('[data-fill="1"]'); d = await deck(page); expect(d.landN).toBe(37); expect(d.lands.U).toBe(37); expect(d.names.some(n => /Blood|Ogre|Murder|Sneaky/.test(n))).toBe(false); // lands first, and only blue
});

test("how strong is it: Wizards' levels, with the cards that make people groan named", async ({ page }) => {
  await start(page);
  const at = l => page.evaluate(l => { const c = o => ({ name: o.n, why: "", c: { rv: ROLE_V, type: "Sorcery", job: o.j || "Spell", ...(o.pw ? { pw: [o.pw] } : {}) } }); const s = strengthOf({ rows: l.map(o => ({ ...c(o), c: { ...c(o).c, name: o.n } })) }); return s.level; }, l);
  const gc = n => ["Farewell", "Rhystic Study", "Demonic Tutor", "Cyclonic Rift", "Smothering Tithe", "The One Ring", "Entomb"].slice(0, n).map(n => ({ n }));
  expect(await at([{ n: "Bear" }])).toBe(2); expect(await at(gc(1))).toBe(3); expect(await at(gc(3))).toBe(3); expect(await at(gc(4))).toBe(4); expect(await at(gc(7))).toBe(5);
  expect(await at([{ n: "Mana Vault" }])).toBe(4); // fast mana isn't allowed at 3
  expect(await at([{ n: "Armageddon", pw: "lands" }])).toBe(5); expect(await at([{ n: "Turn", pw: "turn" }])).toBe(2); expect(await at([1, 2].map(i => ({ n: "Turn " + i, pw: "turn" })))).toBe(4);
  /* read from real wording */
  const read = await page.evaluate(() => Object.fromEntries(Object.entries({
    farewell: "Choose one or more —\n• Exile all artifacts.\n• Exile all creatures.\n• Exile all enchantments.\n• Exile all graveyards.", cultivate: "Search your library for up to two basic land cards, reveal those cards.", tutor: "Search your library for a card, put that card into your hand, then shuffle.",
    ruin: "Destroy all lands.", bomb: "Destroy all nonland permanents.", again: "Take an extra turn after this one.", titan: "Annihilator 6" }).map(([k, oracle_text]) => { const c = { name: k, type_line: "Sorcery", oracle_text, colors: [] }; return [k, [cmdOf(c).pw || [], /^Board wipe/.test(cardJob(c).job)]]; })));
  expect(read).toMatchObject({ farewell: [[], true], cultivate: [[], false], tutor: [["tutor"], false], ruin: [["lands"], false], again: [["turn"], false], titan: [["huge"], false] }); expect(read.bomb[0]).toEqual([]);
  /* on the deck itself */
  await leaders(page); await page.locator("[data-lead]").first().click(); await expect(page.locator(".dstrong")).toContainText("Level 2 of 5: Battlecruiser");
  await page.evaluate(() => { const c = { ...own()[2].card, id: "x1", name: "Clear Out", type: "Sorcery", job: "Board wipe: clears the creatures" }, g = { ...c, id: "x2", name: "Rhystic Study", job: "Spell" }; for (const x of [c, g]) { DCARD.set(x.id, x); DK.cards.push({ name: x.name, cid: x.id, n: 1, why: "" }); } drawKeep(); });
  await expect(page.locator(".dstrong")).toContainText("Level 3 of 5: Clash"); await expect(page.locator(".dstrong")).toContainText("1 Game Changer Rhystic Study"); await expect(page.locator(".dstrong")).toContainText("1 board wipe Clear Out"); await axe(page);
});

test("an imported or AI-made Commander deck gets its commander's full colours", async ({ page }) => {
  await start(page);
  const back = await page.evaluate(() => readAnswer("Here you go!\n```\nDeck: Bat Night\nCommander: Vito, Bat Lord\n1 Vito, Bat Lord\n1 Blood Bat 1\n1 Ogre 2\n1 Murder 3\n20 Swamp\n```"));
  expect(back.list.slice(0, 3)).toEqual(["Commander", "1 Vito, Bat Lord", "Deck"]); expect(back.list.filter(x => /Vito/.test(x))).toHaveLength(1);
  const d = await page.evaluate(async l => (await importDeck(l.join("\n"), "")).d, back.list); expect(d).toMatchObject({ size: 100, cols: ["B", "R"] }); expect(d.cards.find(c => c.why === "Commander").name).toBe("Vito, Bat Lord");
  expect(await page.evaluate(() => aiText("", [], 100))).toContain("exactly 100 cards including the commander"); expect(await page.evaluate(() => aiText("", [], 60))).toContain("No more than 4 of any card");
});

test("switching to Commander while the 60-card ideas are still loading shows commanders, and back again", async ({ page }) => {
  await start(page); await page.click('[data-dpage="ideas"]'); await page.click('[data-idsize="100"]'); await expect(page.locator("[data-lead]").first()).toBeVisible();
  await page.waitForTimeout(1500); await expect(page.locator("[data-lead]").first()).toBeVisible(); await expect(page.locator("[data-idea]")).toHaveCount(0);
  await page.click('[data-idsize="60"]'); await expect(page.locator("[data-lead]")).toHaveCount(0); await expect(page.locator(".idfoot, .idnone, .idbar").first()).toBeVisible();
});

test("opened before your cards have been read: a loading bar, never \"no legends\", then the list by itself; and a way back from a failure", async ({ page }) => {
  const old = x => { const it = item(x); for (const k of ["syn", "ci", "led"]) delete it.card[k]; it.card.rv = 8; return it; };
  const all = [boss(), ...many(300, i => ({ name: `Blood Bat ${i}`, type: "Creature — Bat", colors: ["B"], cmc: 1 + (i % 5), cost: "{1}{B}", oracle: "Lifelink" }))], sf = new FakeScryfall({ cards: all });
  await world(page, { scryfall: sf });
  let gate = 1; const waiting = []; // lets one batch of 75 through, then holds the rest
  await page.route("https://api.scryfall.com/cards/collection", async r => { if (gate-- > 0 || r.request().method() === "OPTIONS") return r.fallback(); waiting.push(r); });
  await openApp(page, { items: all.map(old) }); await page.click("#deckBtn"); await leaders(page);
  const bar = page.locator("#cmdLoad"); await expect(bar).toContainText("Reading your cards… 24%"); await expect(bar).toContainText("75 of 301"); await expect(bar.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "24"); await axe(page);
  await expect(page.locator(".idnone")).toHaveCount(0); await expect.poll(() => waiting.length).toBe(1);
  /* the signal goes: what's been read is kept, the legend still shows, and it says so */
  await waiting.pop().abort(); await expect(page.locator("[data-lead]")).toHaveCount(1); await expect(page.locator("[data-cmdread]")).toBeVisible(); await expect(page.locator(".cmdask")).toContainText("226 cards couldn't be read");
  /* back again: it carries on from there and draws itself, nobody presses anything */
  gate = 99; await page.click("[data-cmdread]"); await expect(bar).toContainText("of 226"); await expect(page.locator("[data-lead]")).toContainText("Enough for a full deck", { timeout: 15000 });
  await expect(page.locator(".cmdask")).toHaveCount(0); expect(await page.evaluate(() => S.items.every(i => i.card.rv === ROLE_V))).toBe(true);
});

test("how strong should it be: relaxed leaves the big guns out, stepping up puts them in, and it says if you haven't any", async ({ page }) => {
  const guns = ["Demonic Tutor", "Necropotence", "Entomb", "Jeska's Will"].map(name => sfCard({ name, type: "Sorcery", colors: ["B"], cmc: 2, cost: "{1}{B}", rarity: "rare", oracle: "Search your library for a card, put it into your hand, then shuffle." })), vault = sfCard({ name: "Mana Vault", type: "Artifact", colors: [], cmc: 1, cost: "{1}", rarity: "rare", oracle: "{T}: Add {C}{C}{C}." }),
    wipes = many(4, i => ({ name: `Clear Out ${i}`, type: "Sorcery", colors: ["B"], cmc: 4, cost: "{2}{B}{B}", rarity: "mythic", oracle: "Destroy all creatures." }));
  await start(page, [...cards(), ...guns, vault, ...wipes]); await leaders(page); await expect(page.locator("[data-lead]").first()).toBeVisible();
  const build = async k => { await page.click(`[data-lvl="${k}"]`); await page.locator("[data-lead]", { hasText: "Vito" }).click(); const s = await page.evaluate(() => { const s = strengthOf(deckInfo(DK)); return { level: s.level, gc: s.gc.length, fast: s.fast.length, wipes: s.wipes.length, total: deckInfo(DK).total }; }); await page.click("#dkBack"); return s; };
  await expect(page.locator('[data-lvl="2"]')).toHaveAttribute("aria-pressed", "true"); let s = await build(2); expect(s).toMatchObject({ level: 2, gc: 0, total: 100 }); expect(s.wipes).toBeLessThanOrEqual(2);
  s = await build(3); expect(s).toMatchObject({ level: 3, gc: 3, fast: 0, total: 100 }); await expect(page.locator(".cmdlvl")).toContainText("You have 5"); await axe(page);
  s = await build(4); expect(s).toMatchObject({ level: 4, gc: 5, fast: 1 });
  await page.evaluate(() => { S.items = S.items.filter(i => !isGC(i.card)); drawIdeas(); }); await expect(page.locator(".cmdlvl")).toContainText("You don't have any, so whatever you build will still count as level 2");
});

test("Ask your AI for a Commander deck: who leads, how strong, only cards that fit, and the answer comes back led by them", async ({ page }) => {
  await start(page, [...cards(), sfCard({ name: "Farewell", type: "Sorcery", colors: ["W"], cmc: 6, oracle: "Exile all creatures." }), sfCard({ name: "Entomb", type: "Instant", colors: ["B"], cmc: 1, oracle: "Search your library for a card." })]);
  await page.click('[data-dpage="ai"]'); await expect(page.locator("#aiLead")).toHaveCount(0); await expect(page.locator("[data-ailvl]")).toHaveCount(0);
  await page.click('[data-aisize="100"]'); const msg = () => page.evaluate(() => aiMessage());
  expect(await msg()).toContain("Suggest three commanders"); expect(await msg()).toContain("1 Farewell".replace("1", "2")); await expect(page.locator("[data-aic]")).toHaveCount(5);
  await page.selectOption("#aiLead", "Vito, Bat Lord"); await page.click('[data-ailvl="3"]'); await expect(page.locator("[data-aic]")).toHaveCount(0); await axe(page);
  const m = await msg(); expect(m).toContain("The commander is Vito, Bat Lord"); expect(m).toContain("bracket 3, Clash"); expect(m).toContain("Commander: Vito, Bat Lord"); expect(m).toMatch(/Entomb \|.*Game Changer/); expect(m).not.toContain("Farewell |"); expect(m).not.toContain("Sneaky Rogue");
  /* it forgot to say who leads: the app remembers */
  await page.fill("#aiBack", "```\nDeck: Bat Night\n1 Vito, Bat Lord\n1 Blood Bat 1\n1 Ogre 2\n1 Murder 3\n1 Lore 1\n30 Swamp\n```"); await page.click("#aiGo"); await expect(page.locator(".dcmd")).toContainText("Vito, Bat Lord"); expect(await deck(page)).toMatchObject({ size: 100, name: "Bat Night", cols: ["B", "R"] });
  await page.click("#dkBack"); // 60 cards is as it was
  await page.evaluate(() => openDeckPage("ai")); await page.click('[data-aisize="60"]'); await expect(page.locator("#aiLead")).toHaveCount(0); expect(await msg()).not.toContain("How strong it should be");
});
