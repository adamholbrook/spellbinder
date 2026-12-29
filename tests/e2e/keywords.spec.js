// The Keywords tab in Play: every keyword in the official rulebook, explained, searchable and filterable.
const { test, expect } = require("@playwright/test");
const { FakeScryfall, world, openApp } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

const open = async (page, items = []) => { await world(page, { scryfall: new FakeScryfall({ cards: items.map(i => i.sf).filter(Boolean) }) }); await openApp(page, { items: items.map(i => i.it) }); await page.click("#playBtn"); await page.click('[data-pt="keywords"]'); };
const names = page => page.locator(".kwc h3").allTextContents();

test("every keyword in the rulebook is there once, with an explanation", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => ({ n: KEYWORDS.length, ab: KEYWORDS.filter(k => "ea".includes(k.kind)).length, act: KEYWORDS.filter(k => k.kind === "x").length, names: KEYWORDS.flatMap(k => [k.name, ...k.also]).map(n => n.toLowerCase()), bad: KEYWORDS.filter(k => !k.name || !k.text || k.text.length < 10 || !KWKIND[k.kind]).map(k => k.name) }));
  expect(r.ab).toBe(195 + 1); expect(r.act).toBe(71); // rules 702.2 to 702.196 (and Augment, from Unstable), and 701.2 to 701.72
  expect(new Set(r.names).size).toBe(r.names.length); expect(r.bad).toEqual([]);
  await expect(page.locator(".kwc")).toHaveCount(r.n); await expect(page.locator("#kwN")).toHaveText(`${r.n} keywords`);
  await expect(page.locator(".kwsec").first()).toHaveText("A"); expect(await page.locator("#kwAZ button").count()).toBeGreaterThan(20);
});

test("finding a keyword: name first, other names and explanations too, and mana shown as symbols", async ({ page }) => {
  await open(page);
  await page.click("#kwQ"); await page.keyboard.type("ward", { delay: 15 }); await expect(page.locator("#kwQ")).toHaveValue("ward");
  expect((await names(page))[0]).toBe("Ward"); expect(await names(page)).not.toContain("Council's dilemma"); /* "towards" */ await expect(page.locator(".kwc mark").first()).toHaveText("Ward");
  await page.fill("#kwQ", "swampwalk"); expect(await names(page)).toEqual(["Landwalk"]);
  await page.fill("#kwQ", "poison"); expect(await names(page)).toEqual(expect.arrayContaining(["Poisonous", "Toxic", "Infect", "Corrupted"]));
  await page.fill("#kwQ", "convoke"); await expect(page.locator(".kwc img.ms")).toHaveAttribute("alt", "{1}");
  await page.fill("#kwQ", "zzz"); await expect(page.locator("#kwList")).toContainText("Nothing matches “zzz”");
});

test("the filters narrow the list, and work together with the search", async ({ page }) => {
  await open(page);
  await page.click('[data-kwk="e"]'); expect(await names(page)).toHaveLength(19); await expect(page.locator("#kwN")).toContainText("19 keywords");
  await page.click('[data-kwk="w"]'); expect(await names(page)).toContain("Landfall");
  await page.fill("#kwQ", "flying"); await expect(page.locator("#kwList")).toContainText("Nothing matches"); await page.click('#kwList [data-kwk=""]'); expect((await names(page))[0]).toBe("Flying");
  await expect(page.locator('[data-kwk="mine"]')).toHaveCount(0); // nothing owned yet
});

test("the ones on your own cards have a filter and a count, whatever Scryfall calls them", async ({ page }) => {
  const mk = (name, keywords) => { const sf = sfCard({ name, keywords }); return { sf, it: item(sf, { qty: 3 }) }; };
  await open(page, [mk("Angel", ["Flying", "Vigilance"]), mk("Bird", ["Flying"]), mk("Lurker", ["Swampwalk"]), mk("Tree", ["Forestcycling"])]);
  await page.click('[data-kwk="mine"]'); expect(await names(page)).toEqual(["Cycling", "Flying", "Landwalk", "Vigilance"]);
  await expect(page.locator(".kwc", { hasText: "Flying" }).first()).toContainText("On 2 cards you own"); await expect(page.locator(".kwc", { hasText: "Landwalk" })).toContainText("On 1 card you own");
});

test("a letter jumps to its section, and looking something up doesn't lose your game", async ({ page }) => {
  await open(page);
  await page.click('[data-kwl="S"]'); await expect.poll(() => page.evaluate(() => { const v = $("kwView").getBoundingClientRect(), s = $("kwl-S").getBoundingClientRect(); return s.top - v.top > 0 && s.top - v.top < 200; })).toBe(true);
  await page.click('[data-pt="life"]'); await expect(page.locator("#lifeView")).toBeVisible(); await expect(page.locator("#kwView")).toBeHidden();
  await page.click('[data-pt="keywords"]'); await page.click("#playDlg [data-close]"); await page.click("#playBtn"); await expect(page.locator("#lifeView")).toBeVisible(); // Play still opens on the game
});
