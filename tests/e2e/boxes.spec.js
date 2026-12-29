// Logging a whole box (prerelease pack, bundle…) as its packs plus a promo, and seeing what friends have opened.
const { test, expect } = require("@playwright/test");
const { FakeScryfall, FakeSupabase, world, openApp, signIn } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

const ME = "u-me", CHRIS = "u-chris";
const trek = (name, o = {}) => sfCard({ name, set: "trk", set_name: "Star Trek", released: "2026-11-13", ...o });
const kirk = trek("Captain Kirk", { eur: 12 }), tribble = trek("Tribble", { eur: 0.2 }), bones = trek("Bones", { eur: 3, finishes: ["foil"], promo_types: ["bundle"] });
const promo = sfCard({ name: "Captain Kirk", set: "ptrk", set_name: "Star Trek Promos", num: "1s", finishes: ["foil"], promo_types: ["prerelease", "datestamped"], eur: 5 }); // foil 15
const stardate = sfCard({ name: "Stardate Bolt", set: "std", set_name: "Stardates", eur: 7 });
const scryfall = () => new FakeScryfall({ cards: [kirk, tribble, bones, promo, stardate], sets: [{ code: "trk", name: "Star Trek", size: 3, type: "expansion", released: "2026-11-13" }] });
const grid = (page, n) => page.locator(".pkres button", { hasText: n });
const openBox = async (page, set = "Star Trek") => {
  await page.evaluate(() => $("packBtn").click()); await page.click("[data-pknew=box]");
  await page.fill("#pkSet", set); await expect(grid(page, "Tribble")).toBeVisible();
};
const pulled = (x, o = {}) => ({ id: x.id, name: x.name, finish: "nonfoil", n: 1, img: x.image_uris.normal, v: +x.prices.eur, ...o });
const dayAgo = n => new Date(Date.now() - n * 864e5).toLocaleDateString("en-CA");

test("a prerelease pack goes in as six packs and its promo, and reads back as one box", async ({ page }) => {
  await world(page, { scryfall: scryfall() }); await openApp(page, { items: [] });
  await openBox(page);
  await expect(page.locator(".pkparts button")).toHaveCount(7); await expect(page.locator("#pkN")).toHaveValue("6");
  await page.fill("#pkPaid", "30"); await page.dispatchEvent("#pkPaid", "change");
  await grid(page, "Tribble").click(); await grid(page, "Tribble").click();
  await page.click(".pknext"); await expect(page.locator('[data-pkat="1"]').first()).toHaveAttribute("aria-pressed", "true");
  await grid(page, "Captain Kirk").click(); await grid(page, "Tribble").click();
  // a card from another set, found by name
  await page.fill("#pkQ", "stardate"); await page.click('[data-pkall="1"]'); await expect(grid(page, "Stardate Bolt")).toContainText("Stardates");
  await grid(page, "Stardate Bolt").click();
  await expect(page.locator("#pkQ")).toBeFocused(); expect(await page.evaluate(() => getSelection().toString() || $("pkQ").value.slice($("pkQ").selectionStart, $("pkQ").selectionEnd))).toBe("stardate");
  // the promo: only the ones that come in this kind of box, always foil
  await page.click('.pkparts [data-pkat="promo"]');
  await expect(page.locator(".pkres button")).toHaveCount(1); await expect(grid(page, "Captain Kirk")).toContainText("£15.00");
  await grid(page, "Captain Kirk").click();
  await expect(page.locator(".pkfoot")).toContainText("Pulled £34.60 · paid £30.00 · 6 cards");
  await page.click("#pkSave");
  const row = page.locator(".pkrow"); await expect(row).toHaveCount(1);
  await expect(row).toContainText("Prerelease pack"); await expect(row).toContainText("6 packs · 6 cards"); await expect(row).toContainText("+£4.60");
  await expect(page.locator(".pkstats")).toContainText("6 packs · paid £30.00");
  expect(await page.evaluate(() => own().map(i => [i.card.name, i.finish, i.qty]).sort())).toEqual([["Captain Kirk", "foil", 1], ["Captain Kirk", "nonfoil", 1], ["Stardate Bolt", "nonfoil", 1], ["Tribble", "nonfoil", 3]]);
  await page.click(".pkopen");
  await expect(page.locator(".pkc b")).toHaveText(["Captain Kirk", "Captain Kirk", "Stardate Bolt", "Tribble"]); await expect(page.locator(".pkc").last()).toContainText("×3"); // one tile, though they came from two packs
  await page.click('[data-pkby="1"]'); await expect(page.locator(".pkgh")).toHaveText([/Pack 1 £0\.40/, /Pack 2 £19\.20/, /Promo & extras £15\.00/]);
  await page.click("#pkBack");
  await page.click("[data-pkdel]"); await page.click("[data-pkdel]"); await expect(page.locator(".pkrow")).toHaveCount(0); // the whole box at once
  expect(await page.evaluate(() => JSON.parse(localStorage["spellbinder.packs"]))).toEqual([]);
});

test("a bundle offers its own promo; changing the size or kind of box never loses cards", async ({ page }) => {
  await world(page, { scryfall: scryfall() }); await openApp(page, { items: [] });
  await openBox(page);
  await page.click('.pkparts [data-pkat="5"]'); await grid(page, "Tribble").click(); await grid(page, "Captain Kirk").click();
  await page.selectOption("#pkType", "Bundle"); await expect(page.locator(".pkparts button")).toHaveCount(10);
  await page.click('.pkparts [data-pkat="promo"]'); await expect(page.locator(".pkres button")).toHaveCount(1); await grid(page, "Bones").click();
  await page.fill("#pkN", "2"); await page.dispatchEvent("#pkN", "change");
  await expect(page.locator(".pkparts button")).toHaveText(["Pack 1", "Pack 22", "Promo & extras1"]);
  await page.click('[data-pkmode=""]'); await expect(page.locator(".pkgot h3")).toHaveText("Pulled (3)"); // and back to a single pack
});

test("a half-logged box is still there after closing or reloading, until it's saved or discarded", async ({ page }) => {
  await world(page, { scryfall: scryfall() }); await openApp(page, { items: [] });
  await openBox(page); await grid(page, "Tribble").click(); await page.click(".pknext"); await grid(page, "Captain Kirk").click();
  await page.locator("#packDlg [data-close]").click(); await page.reload(); await page.waitForFunction(() => typeof S !== "undefined" && $("packBtn").onclick);
  await page.evaluate(() => $("packBtn").click());
  await expect(page.locator(".pkdraft")).toContainText("Star Trek prerelease pack, 2 cards so far");
  await page.click("[data-pkresume]"); await expect(page.locator('.pkparts [data-pkat="1"]')).toHaveAttribute("aria-pressed", "true"); await expect(grid(page, "Tribble")).toBeVisible();
  await page.click("#pkSave"); await expect(page.locator(".pkrow")).toContainText("2 cards"); await expect(page.locator(".pkdraft")).toHaveCount(0);
});

test("a full box is saved in pieces small enough for the database, in one go", async ({ page }) => {
  const sb = new FakeSupabase();
  await world(page, { supabase: sb, scryfall: scryfall() }); await openApp(page, { items: [] }); await signIn(page);
  await openBox(page);
  await page.evaluate(() => { const c = PN.list[0]; for (let k = 0; k < 130; k++) PN.packs[0].push({ id: "x".repeat(30) + k, name: "A Card With Quite A Long Name Indeed " + k, img: "https://cards.scryfall.io/normal/front/0/0/00000000-0000-4000-8000-000000000001.jpg?1234567890", finish: "nonfoil", fins: ["nonfoil"], n: 1, v: 0.25, card: { ...c, id: "x".repeat(30) + k } }); drawPackForm(); });
  await page.click("#pkSave"); await expect(page.locator(".pkrow")).toContainText("130 cards");
  const rows = sb.T.games.filter(r => r.id.startsWith("pack:")); expect(rows.length).toBe(3); expect(new Set(rows.map(r => r.data.box.id)).size).toBe(1);
});

test("friends' packs and boxes show up in Packs, Friends, New cards and since you were last here, with every card's value", async ({ page }) => {
  const box = { id: "box:c", type: "Prerelease pack", n: 6 }, base = { kind: "pack", date: dayAgo(1), at: Date.now() - 864e5, code: "trk", setName: "Star Trek" };
  const row = (id, data) => ({ user_id: CHRIS, id, data: { ...base, id, ...data } });
  const sb = new FakeSupabase({
    cards: [{ user_id: ME, id: "i-1", data: { ...item(tribble), id: "i-1" } }],
    profiles: [{ user_id: ME, name: "Adam" }, { user_id: CHRIS, name: "Chris" }], shares: [{ owner: ME, viewer: CHRIS }, { owner: CHRIS, viewer: ME }],
    games: [
      row("pack:1", { type: "Play booster", paid: 30, box: { ...box, k: 0 }, cards: [pulled(tribble, { n: 2 }), pulled(kirk, { v: 10 })] }), // Kirk has gone up £2 since
      row("pack:2", { type: "Promo", paid: 0, box: { ...box, k: 6 }, cards: [pulled(promo, { finish: "foil", v: 15 })] }),
      { user_id: ME, id: "pack:m", data: { ...base, id: "pack:m", date: dayAgo(3), at: 1, type: "Play booster", paid: 4, cards: [pulled(tribble)] } },
    ],
  });
  await world(page, { supabase: sb, scryfall: scryfall() });
  await openApp(page, { items: [item(tribble)] });
  await page.evaluate(me => (localStorage["spellbinder.since." + me] = JSON.stringify({ at: Date.now() - 2 * 864e5, total: 0, vals: {}, hits: [], nb: 0 })), ME);
  await signIn(page);
  const since = page.locator("#since [data-pkgo]"); await expect(since).toHaveText("🎁 Chris opened a Star Trek prerelease pack worth £25.40 ›");
  await since.click(); await expect(page.locator(".pksum")).toContainText("Chris opened this"); await page.click("#pkBack");
  const rows = page.locator(".pkrow"); await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("Chris opened"); await expect(rows.first()).toContainText("6 packs · 4 cards"); await expect(rows.first()).toContainText("Paid £30.00 · worth £25.40 when opened");
  await expect(rows.first().locator("[data-pkdel], [data-pkedit]")).toHaveCount(0); await expect(rows.nth(1).locator("[data-pkedit]")).toHaveCount(1); // theirs isn't yours to change
  await page.click('[data-pkwho="me"]'); await expect(rows).toHaveCount(1); await page.click(`[data-pkwho="${CHRIS}"]`); await expect(rows).toHaveCount(1);
  await page.click(".pkopen");
  await expect(page.locator(".pksum")).toContainText("Chris opened this"); await expect(page.locator(".pksum")).toContainText("£27.40"); await expect(page.locator(".pksum")).toContainText("£25.40 when opened"); // today's prices, fetched
  await expect(page.locator(".pkc", { hasText: "£12.00" })).toContainText("£10.00 when opened"); await expect(page.locator(".pkc .pkfin, #packView [data-pkedit]")).toHaveCount(0);
  await page.locator("[data-pkc]").first().click(); await expect(page.locator("#zTitle")).toHaveText("Captain Kirk · Chris"); await expect(page.locator("#zWish [data-star]")).toBeVisible();
  await page.evaluate(() => $("zoomDlg").close()); await page.locator("#packDlg [data-close]").click();
  // the Friends screen, and that friend's new cards
  await page.click("#friendsBtn"); await expect(page.locator("#fPacks")).toContainText("Chris opened Star Trek"); await expect(page.locator("#fPacks")).toContainText("£25.40");
  await page.click(`[data-newc="${CHRIS}"]`); await page.click("#nwBody [data-pkgo]");
  await expect(page.locator("#pkTitle")).toHaveText("Star Trek"); await expect(page.locator(".pksum")).toContainText("Chris opened this");
});

test("packs logged one by one can be grouped into the box they came in, given their promo, and split up again", async ({ page }) => {
  await world(page, { scryfall: scryfall() });
  const one = (id, o = {}) => ({ id: "pack:" + id, kind: "pack", date: dayAgo(0), code: "trk", setName: "Star Trek", type: "Play booster", paid: 5, cards: [pulled(tribble, { n: 13 }), pulled(kirk)], ...o });
  await openApp(page, { items: [item(tribble, { qty: 26 }), item(kirk, { qty: 2 })], extra: { "spellbinder.packs": [one("a"), one("b", { paid: 5.5 }), one("c", { code: "std", setName: "Stardates" })] } });
  await page.evaluate(() => $("packBtn").click());
  await page.click("[data-pkgroup]"); await expect(page.locator(".pkpick")).toHaveCount(3); await expect(page.locator("[data-pgok]")).toBeDisabled();
  await page.locator(".pkpick", { hasText: "Star Trek" }).first().click(); await expect(page.locator(".pkpick")).toHaveCount(2); // a box is all one set
  await page.locator(".pkpick").nth(1).click();
  await expect(page.locator("#pgPaid")).toHaveValue("10.5"); await expect(page.locator(".pkgrpbar")).toContainText("2 packs ticked · a prerelease pack usually has 6");
  await page.fill("#pgPaid", "30"); await page.click("[data-pgok]");
  await expect(page.locator(".pksum")).toContainText("Prerelease pack"); await expect(page.locator(".pksum")).toContainText("2 packs · 28 cards"); await expect(page.locator(".pksum")).toContainText("You paid £30.00");
  const have = () => page.evaluate(() => own().map(i => [i.card.name, i.finish, i.qty]).sort());
  expect(await have()).toEqual([["Captain Kirk", "nonfoil", 2], ["Tribble", "nonfoil", 26]]); // nothing added twice
  // the promo, added afterwards
  await page.click("[data-pkadd]"); await expect(page.locator("#pkSet")).toBeHidden(); await expect(page.locator(".pkres button")).toHaveCount(1);
  await grid(page, "Captain Kirk").click(); await page.click("#pkSave");
  await expect(page.locator(".pksum")).toContainText("2 packs · 29 cards · 1 foil"); await expect(page.locator(".pksum")).toContainText("You paid £30.00");
  expect(await have()).toEqual([["Captain Kirk", "foil", 1], ["Captain Kirk", "nonfoil", 2], ["Tribble", "nonfoil", 26]]);
  await expect(page.locator("[data-pksplit]")).toHaveCount(0); // it has cards now that were never a pack of their own
  await page.click("#pkBack"); await expect(page.locator(".pkrow")).toHaveCount(2);
});

test("a promo logged on its own joins the box as its promo, and splitting puts everything back as it was", async ({ page }) => {
  await world(page, { scryfall: scryfall() });
  const base = { kind: "pack", date: dayAgo(0), at: 0, code: "trk", setName: "Star Trek" };
  const list = [{ id: "pack:a", ...base, type: "Play booster", paid: 5, cards: [pulled(tribble, { n: 14 })] }, { id: "pack:p", ...base, type: "Other", paid: 1, cards: [pulled(promo, { finish: "foil", v: 15 })] }];
  await openApp(page, { items: [], extra: { "spellbinder.packs": list } });
  await page.evaluate(() => $("packBtn").click()); await page.click("[data-pkgroup]");
  await page.locator(".pkpick").first().click(); await page.locator(".pkpick").nth(1).click(); await expect(page.locator(".pkgrpbar")).toContainText("1 pack and the promo ticked");
  await page.click("[data-pgok]"); await page.click('[data-pkby="1"]'); await expect(page.locator(".pkgh")).toHaveText([/Pack 1/, /Promo & extras/]);
  await page.click("[data-pksplit]"); await expect(page.locator(".pkrow")).toHaveCount(2);
  expect((await page.evaluate(() => JSON.parse(localStorage["spellbinder.packs"]))).sort((a, b) => a.id.localeCompare(b.id))).toEqual(list);
});

test("clearing the set's name stops showing its cards, without losing what you've added", async ({ page }) => {
  await world(page, { scryfall: scryfall() }); await openApp(page, { items: [] });
  await openBox(page); await grid(page, "Tribble").click();
  await page.fill("#pkSet", ""); await expect(page.locator(".pkres")).toHaveCount(0); await expect(page.locator("#pkSave")).toBeDisabled(); await expect(page.locator(".pkgot")).toContainText("Tribble");
  await page.fill("#pkSet", "star trek"); await expect(grid(page, "Tribble")).toBeVisible(); await expect(page.locator("#pkSave")).toBeEnabled();
});

test("save for later keeps several half-logged entries apart, adds nothing to the collection, and says if it can't save", async ({ page }) => {
  await world(page, { scryfall: scryfall() }); await openApp(page, { items: [] });
  await openBox(page); await expect(page.locator("#pkLater")).toHaveCount(0); await page.click('.pkparts [data-pkat="3"]'); await grid(page, "Tribble").click();
  await expect(page.locator(".pkkept")).toContainText("Saved on this device"); await page.click("#pkLater");
  await expect(page.locator(".pkdraft")).toContainText("1 card so far, up to Pack 4"); await expect(page.locator(".pkrow")).toHaveCount(0);
  // a single pack started in between doesn't touch it
  await page.click("[data-pknew=pack]"); await page.fill("#pkSet", "Star Trek"); await grid(page, "Captain Kirk").click(); await page.click("#pkLater");
  await expect(page.locator(".pkdraft")).toHaveCount(2); expect(await page.evaluate(() => own().length)).toBe(0);
  await page.locator(".pkdraft", { hasText: "play booster" }).locator("[data-pkresume]").click(); await page.click("#pkSave");
  await expect(page.locator(".pkdraft")).toHaveCount(1); await expect(page.locator(".pkdraft")).toContainText("prerelease pack");
  await page.click("[data-pkresume]"); await expect(page.locator('.pkparts [data-pkat="3"]')).toHaveAttribute("aria-pressed", "true"); await expect(page.locator(".pkgot")).toContainText("Tribble");
  // storage full: it says so, and stays put rather than pretending
  await page.evaluate(() => (Storage.prototype.setItem = () => { throw new Error("full"); }));
  await grid(page, "Tribble").click(); await expect(page.locator(".pkkept")).toContainText("finish this in one sitting"); await page.click("#pkLater"); await expect(page.locator(".pkgot")).toContainText("Tribble");
});

test("an entry half-logged before there could be more than one is still there", async ({ page }) => {
  await world(page, { scryfall: scryfall() }); await openApp(page, { items: [] });
  await openBox(page); await grid(page, "Tribble").click(); await page.click("#pkLater");
  await page.evaluate(() => { const k = "spellbinder.packDraft.guest", [p] = JSON.parse(localStorage[k]); delete p.did; delete p.kept; localStorage[k] = JSON.stringify(p); }); // as it was saved then
  await page.reload(); await page.waitForFunction(() => typeof S !== "undefined" && $("packBtn").onclick); await page.evaluate(() => $("packBtn").click());
  await page.click("[data-pkresume]"); await grid(page, "Captain Kirk").click(); await page.click("#pkLater"); await expect(page.locator(".pkdraft")).toHaveCount(1); await expect(page.locator(".pkdraft")).toContainText("2 cards so far");
  await page.click("[data-pkresume]"); await page.click("#pkSave"); await expect(page.locator(".pkrow")).toContainText("2 cards"); await expect(page.locator(".pkdraft")).toHaveCount(0);
});

// Typed key by key, as people do. fill() sets a box in one go, which hid a redraw wiping whatever was being typed.
for (const [kind, typed] of [["pack", "star trek"], ["pack", "star"], ["box", "Star Trek"], ["box", "trek"]])
  test(`typing "${typed}" and pressing Enter picks the set for a ${kind}, and every box keeps what's typed in it`, async ({ page }) => {
    await world(page, { scryfall: new FakeScryfall({ cards: [kirk, tribble], sets: [{ code: "trc", name: "Star Trek Commander", size: 1, type: "commander", released: "2026-11-13" }, { code: "trk", name: "Star Trek", size: 2, type: "expansion", released: "2026-11-13" }] }) });
    await openApp(page, { items: [] }); await page.evaluate(() => $("packBtn").click()); await page.click(`[data-pknew=${kind}]`);
    const set = page.locator("#pkSet"), q = page.locator("#pkQ"); await expect(set).toBeFocused(); await page.waitForFunction(() => SETS);
    await page.keyboard.type(typed, { delay: 15 }); await page.keyboard.press("Enter");
    await expect(set).toHaveValue("Star Trek"); await expect(page.locator(".pkres button")).toHaveCount(2); await expect(q).toBeFocused(); // straight on to the cards
    await page.keyboard.type("trib", { delay: 15 }); await expect(q).toHaveValue("trib"); await expect(page.locator(".pkres button")).toHaveCount(1);
    await grid(page, "Tribble").click(); await expect(q).toBeFocused(); await page.keyboard.type("kirk", { delay: 15 }); await expect(q).toHaveValue("kirk"); await grid(page, "Captain Kirk").click();
    await page.click("#pkPaid"); await page.keyboard.type("4.50", { delay: 15 }); await page.evaluate(() => drawPackForm()); // as when something finishes loading
    await expect(page.locator("#pkPaid")).toHaveValue("4.50"); await expect(page.locator("#pkPaid")).toBeFocused(); await page.keyboard.press("Tab");
    await expect(set).toHaveValue("Star Trek"); await expect(page.locator("#pkType")).toHaveValue(kind === "box" ? "Prerelease pack" : "Play booster");
    await page.click("#pkSave"); await expect(page.locator(".pkrow")).toContainText("Star Trek"); await expect(page.locator(".pkrow")).toContainText("2 cards"); await expect(page.locator(".pkrow")).toContainText("Paid £4.50");
  });

test("a set's name still being typed survives the page redrawing underneath", async ({ page }) => {
  await world(page, { scryfall: scryfall() }); await openApp(page, { items: [] });
  await page.evaluate(() => $("packBtn").click()); await page.click("[data-pknew=box]");
  await page.keyboard.type("Star", { delay: 15 }); await page.evaluate(() => drawPackForm()); await page.keyboard.type(" Trek", { delay: 15 });
  await expect(page.locator("#pkSet")).toHaveValue("Star Trek"); await expect(grid(page, "Tribble")).toBeVisible();
});

test("pressing Enter before the list of sets has loaded still picks the set", async ({ page }) => {
  await world(page, { scryfall: scryfall() }); await openApp(page, { items: [] });
  await page.evaluate(() => { SETS = null; const real = loadSets; loadSets = () => new Promise(ok => (window.letGo = () => real().then(ok))); }); // a slow connection
  await page.evaluate(() => { localStorage.removeItem(SETS_KEY); $("packBtn").onclick(); }); await page.click("[data-pknew=pack]");
  await page.keyboard.type("star", { delay: 15 }); await page.keyboard.press("Enter"); await expect(page.locator("#pkSet")).toHaveValue("star");
  await page.evaluate(() => letGo()); await expect(page.locator("#pkSet")).toHaveValue("Star Trek"); await expect(grid(page, "Tribble")).toBeVisible();
});

test("tokens can be found and added, and a name with its number works as it does in Add a card", async ({ page }) => {
  const eoe = (name, num, o = {}) => sfCard({ name, num, set: "eoe", set_name: "Edge of Eternities", ...o }), tok = (name, num, set = "teoe") => sfCard({ name, num, set, set_name: set === "teoe" ? "Edge of Eternities Tokens" : "Other Tokens", type: "Token Artifact Creature — Robot", prices: {} });
  await world(page, { scryfall: new FakeScryfall({ cards: [eoe("Robot Maker", 10), eoe("Robot Maker", 210), eoe("Sothera", 11), tok("Robot", 10), tok("Lander", 4), tok("Robot", 12, "ttmt")], sets: [{ code: "eoe", name: "Edge of Eternities", size: 3, type: "expansion", released: "2025-08-01" }] }) });
  await openApp(page, { items: [] }); await page.evaluate(() => $("packBtn").click()); await page.click("[data-pknew=pack]"); await page.waitForFunction(() => SETS);
  await page.keyboard.type("edge", { delay: 15 }); await page.keyboard.press("Enter"); await expect(page.locator("#pkQ")).toBeFocused();
  const found = page.locator(".pkres button"), look = async q => { await page.locator("#pkQ").fill(""); await page.locator("#pkQ").pressSequentially(q, { delay: 10 }); };
  await expect(found).toHaveCount(3); // tokens don't crowd the set until you look for one
  await look("lander"); await expect(found).toHaveCount(1); await expect(found).toContainText("Edge of Eternities Tokens");
  await look("robot 10"); await expect(found).toHaveCount(2); await expect(found.nth(0)).toContainText("Robot Maker"); await expect(found.nth(1)).toContainText("Tokens");
  await look("#0010 eoe robot"); await expect(found).toHaveCount(2); await look("210"); await expect(found).toHaveCount(1);
  await look("robot 12"); await expect(found).toHaveCount(0); await page.click('[data-pkall="1"]'); await expect(found).toHaveCount(1); await expect(found).toContainText("Other Tokens"); // another set's, by name and number
  await look("robot 10"); await found.nth(1).click(); await expect(page.locator(".pkgot")).toContainText("Robot");
  await page.click("#pkSave"); await expect(page.locator(".pkrow")).toContainText("1 card");
  expect(await page.evaluate(() => own().map(i => [i.card.name, i.card.code]))).toEqual([["Robot", "teoe"]]);
});

const saved = page => page.evaluate(() => JSON.parse(localStorage["spellbinder.packs"]));
const haveCards = page => page.evaluate(() => own().map(i => [i.card.name, i.finish, i.qty]).sort());

test("a pack you've logged can be edited: cards, foils, set and price, with the collection following", async ({ page }) => {
  await world(page, { scryfall: scryfall() });
  const pack = { id: "pack:a", kind: "pack", date: "2026-12-20", at: 77, code: "trk", setName: "Star Trek", type: "Play booster", paid: 5, cards: [pulled(tribble, { n: 14, v: 0.1 }), pulled(stardate)] };
  await openApp(page, { items: [item(tribble, { qty: 16, cond: "Near Mint" })], extra: { "spellbinder.packs": [pack] } }); // two of the Tribbles came from elsewhere; the Stardate has gone
  await page.evaluate(() => $("packBtn").click()); await page.click(".pkopen"); await page.click(".pkeditb");
  await expect(page.locator("#pkTitle")).toHaveText("Edit pack"); await expect(page.locator("#pkSet")).toHaveValue("Star Trek"); await expect(page.locator("#pkPaid")).toHaveValue("5"); await expect(page.locator(".pkgot")).toContainText("Tribble"); await expect(page.locator(".pksync")).toHaveCount(0);
  const row = n => page.locator(".pkform .drow", { hasText: n });
  for (let k = 0; k < 13; k++) await row("Tribble").locator('[data-d="-1"]').click();
  await grid(page, "Captain Kirk").click(); await expect(page.locator(".pksync")).toContainText("Also add 1 card to and take 13 cards out of my collection");
  await page.fill("#pkPaid", "4"); await page.click("#pkSave");
  await expect(page.locator("#pkTitle")).toHaveText("Star Trek"); await expect(page.locator(".pksum")).toContainText("3 cards"); await expect(page.locator(".pksum")).toContainText("You paid £4.00");
  expect(await haveCards(page)).toEqual([["Captain Kirk", "nonfoil", 1], ["Tribble", "nonfoil", 3]]);
  const [s, ...rest] = await saved(page); expect(rest).toEqual([]); expect([s.id, s.date, s.at, s.cards.map(c => [c.name, c.n, c.v])]).toEqual(["pack:a", "2026-12-20", 77, [["Tribble", 1, 0.1], ["Stardate Bolt", 1, 7], ["Captain Kirk", 1, 12]]]); // same pack, same day, and what was there keeps its price from then
  // leaving the collection alone, if that's already been put right by hand
  await page.click(".pkeditb"); await row("Captain Kirk").locator('[data-d="-1"]').click(); await page.uncheck("#pkSync"); await page.click("#pkSave");
  await expect(page.locator(".pksum")).toContainText("2 cards"); expect(await haveCards(page)).toEqual([["Captain Kirk", "nonfoil", 1], ["Tribble", "nonfoil", 3]]);
});

test("a box can be edited pack by pack; cancelling changes nothing, and unsaved changes wait for you", async ({ page }) => {
  await world(page, { scryfall: scryfall() }); const b = { id: "box:z", type: "Prerelease pack", n: 3 }, base = { kind: "pack", date: dayAgo(2), at: 5, code: "trk", setName: "Star Trek", type: "Play booster" };
  const list = [{ id: "pack:1", ...base, paid: 30, box: { ...b, k: 0 }, cards: [pulled(tribble)] }, { id: "pack:2", ...base, paid: 0, box: { ...b, k: 1 }, cards: [pulled(kirk)] }];
  await openApp(page, { items: [item(tribble), item(kirk)], extra: { "spellbinder.packs": list } });
  await page.evaluate(() => $("packBtn").click()); await page.click(".pkrow [data-pkedit]");
  await expect(page.locator(".pkparts button")).toHaveText(["Pack 11", "Pack 21", "Pack 3", "Promo & extras"]);
  await page.click('.pkparts [data-pkat="1"]'); await page.click('.pkgot [data-d="-1"]');
  await page.click("#pkCancel"); await page.click("#pkCancel"); await expect(page.locator(".pksum")).toContainText("2 cards"); expect(await saved(page)).toEqual(list); expect(await haveCards(page)).toHaveLength(2);
  // closed halfway through, then carried on
  await page.click(".pkeditb"); await page.click('.pkparts [data-pkat="1"]'); await page.click('.pkgot [data-d="-1"]'); await page.locator("#packDlg [data-close]").click();
  await page.evaluate(() => $("packBtn").click()); await expect(page.locator(".pkdraft")).toContainText("Changes not saved yet"); await page.click("[data-pkresume]"); await page.click("#pkSave");
  await expect(page.locator(".pksum")).toContainText("3 packs · 1 card"); await expect(page.locator(".pksum")).toContainText("You paid £30.00");
  expect((await saved(page)).map(r => [r.id, r.box.id])).toEqual([["pack:1", "box:z"]]); expect(await haveCards(page)).toEqual([["Tribble", "nonfoil", 1]]);
  await page.click("#pkBack"); await expect(page.locator(".pkdraft")).toHaveCount(0);
});
