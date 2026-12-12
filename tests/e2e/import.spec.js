// CSV import: our own template plus exports from popular apps.
const { test, expect } = require("@playwright/test");
const { FakeScryfall, world, openApp } = require("../helpers/world");
const { sfCard } = require("../helpers/cards");
const fs = require("fs"), os = require("os"), path = require("path");

const cards = [sfCard({ name: "Serra Angel", set: "fdn", num: 147 }), sfCard({ name: "Lightning Bolt", set: "2xm", num: 117 }), sfCard({ name: "Sol Ring", set: "cmm", num: 400 })];
const csvFile = (name, text) => { const f = path.join(os.tmpdir(), `${Date.now()}-${name}`); fs.writeFileSync(f, text); return f; };
const collection = page => page.evaluate(() => S.items.map(i => `${i.card.name}|${i.qty}|${i.finish}|${i.cond}`).sort());

test.beforeEach(async ({ page }) => { await world(page, { scryfall: new FakeScryfall({ cards }) }); await openApp(page); });

test("the downloadable template imports cleanly", async ({ page }) => {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#tmpl")]);
  await page.setInputFiles("#csvFile", await dl.path());
  await expect.poll(() => collection(page)).toEqual(["Lightning Bolt|1|foil|Lightly Played", "Serra Angel|2|nonfoil|Near Mint", "Sol Ring|1|nonfoil|Near Mint"]);
});

test("reads a Manabox export and reports cards it can't find", async ({ page }) => {
  await page.setInputFiles("#csvFile", csvFile("manabox.csv",
    "Name,Set code,Set name,Collector number,Foil,Rarity,Quantity,Scryfall ID,Condition\n" +
    `Serra Angel,fdn,Foundations,147,normal,uncommon,1,${cards[0].id},near_mint\nSol Ring,cmm,Commander Masters,400,foil,uncommon,3,,NM\nFake Card,xxx,X,1,normal,rare,1,,NM\n`));
  await expect.poll(() => collection(page)).toEqual(["Serra Angel|1|nonfoil|Near Mint", "Sol Ring|3|foil|Near Mint"]);
  await expect(page.locator("#toast")).toContainText("Couldn't find 1: Fake Card");
});

test("reads a Moxfield export, including tags", async ({ page }) => {
  await page.setInputFiles("#csvFile", csvFile("moxfield.csv", "Count,Name,Edition,Condition,Foil,Tag,Collector Number\n2,Lightning Bolt,2xm,Lightly Played,foil,burn,117\n"));
  await expect.poll(() => collection(page)).toEqual(["Lightning Bolt|2|foil|Lightly Played"]);
  expect(await page.evaluate(() => S.items[0].tags)).toEqual(["burn"]);
});

test("explains what's wrong with a file it can't read", async ({ page }) => {
  await page.setInputFiles("#csvFile", csvFile("bad.csv", "Foo,Bar\n1,2\n"));
  await expect(page.locator("#toast")).toContainText("Couldn't find a Name column");
});

test("reads an Archidekt collection export (Edition Name/Code, Finish, Scryfall ID)", async ({ page }) => {
  await page.setInputFiles("#csvFile", csvFile("archidekt.csv",
    "Quantity,Name,Finish,Condition,Date Added,Language,Purchase Price,Tags,Edition Name,Edition Code,Multiverse Id,Scryfall ID,MTGO ID,Collector Number\n" +
    `2,Serra Angel,Normal,NM,2026-01-01,EN,,"angels deck",Foundations,fdn,,${cards[0].id},,147\n1,Sol Ring,Foil,LP,2026-01-01,EN,,,Commander Masters,cmm,,,,400\n`));
  await expect.poll(() => collection(page)).toEqual(["Serra Angel|2|nonfoil|Near Mint", "Sol Ring|1|foil|Lightly Played"]);
  expect(await page.evaluate(() => S.items.find(i => i.card.name === "Serra Angel").tags)).toEqual(["angels deck"]);
});

test("reads an Archidekt deck text export: categories aren't mistaken for sets, and the commander is spotted", async ({ page }) => {
  const rows = await page.evaluate(() => parseList([
    "1x Rocco, Street Chef (mat) 44 [Commander{top}] ^Have,#37d67a^",
    "1x Sol Ring (cmm) 400 [Ramp]",
    "2x Lightning Bolt (2xm) 117 *F* [Removal,Burn]",
    "1x Serra Angel (fdn) 147 [Maybeboard{noDeck}{noPrice}]",
    "4 Lightning Bolt [M10]", // other sites' [SET] format still works
  ].join("\n")));
  expect(rows.map(r => [r.name, r.set, r.num, r.n, r.foil, r.board])).toEqual([
    ["Rocco, Street Chef", "mat", "44", 1, false, "c"],
    ["Sol Ring", "cmm", "400", 1, false, "m"],
    ["Lightning Bolt", "2xm", "117", 2, true, "m"],
    ["Serra Angel", "fdn", "147", 1, false, "s"],
    ["Lightning Bolt", "m10", "", 4, false, "m"],
  ]);
});
