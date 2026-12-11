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
