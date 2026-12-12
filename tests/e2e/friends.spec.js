// Friends: read-only sharing, comparing collections, and treating a friend's data as untrusted.
const { test, expect } = require("@playwright/test");
const { FakeScryfall, FakeSupabase, world, openApp, signIn } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

const ME = "u-me", BEN = "u-ben";
function setup() {
  const angel = sfCard({ name: "Serra Angel", set: "fdn", eur: 10 }), beast = sfCard({ name: "Questing Beast", set: "eld", eur: 8 }), ring = sfCard({ name: "Sol Ring", set: "cmm", eur: 5 });
  const row = (user_id, it) => ({ user_id, id: it.id, data: it });
  const sb = new FakeSupabase({
    profiles: [{ user_id: BEN, name: "Ben" }, { user_id: ME, name: "Adam" }, { user_id: "u-cara", name: "Cara" }],
    shares: [{ owner: BEN, viewer: ME }],
    cards: [
      row(ME, item(angel, { id: "m1" })), row(ME, item(ring, { id: "m2", qty: 2 })), row(ME, item(beast, { id: "m3", wish: true, target: 30 })),
      row(BEN, item(beast, { id: "b1", finish: "foil" })), row(BEN, item(angel, { id: "b2", qty: 3, base: { eur: "5" } })), row(BEN, item(ring, { id: "b4", wish: true, target: 12 })),
      row(BEN, { id: "b3", qty: 7, card: { id: "evil", name: '<img src=x onerror="window.pwned=1">', set: "X", code: "x", num: "1", colors: [], finishes: ["nonfoil"], img: "https://evil.example/p.gif", prices: { eur: "2" } } }),
      row(BEN, { bogus: true }),
    ],
  });
  return { sb, sf: new FakeScryfall({ cards: [angel, beast, ring], sets: [{ code: "eld", name: "Throne of Eldraine", size: 269 }] }) };
}

test.beforeEach(async ({ page }) => {
  const { sb, sf } = setup();
  await world(page, { scryfall: sf, supabase: sb });
  await openApp(page);
  await signIn(page);
  page.sb = sb;
});

test("friend requests: one-way until accepted, a count on the button, and unfriending removes both sides", async ({ page }) => {
  // Ben has shared with us, which is a friend request waiting for us
  await expect(page.locator("#friendsBtn")).toHaveText("Friends · 1");
  await page.click("#friendsBtn");
  await expect(page.locator("#reqList")).toContainText("Ben");
  await page.locator('#reqList [data-acc="u-ben"]').click();
  await expect(page.locator("#fMsg")).toContainText("You and Ben are friends now");
  expect(page.sb.T.shares).toContainEqual({ owner: ME, viewer: BEN });
  await expect(page.locator("#frList")).toContainText("Ben");
  await expect(page.locator("#reqWrap")).toBeHidden();
  await expect(page.locator("#friendsBtn")).toHaveText("Friends");

  await page.fill("#shareName", "nobody");
  await page.click("#shareForm button");
  await expect(page.locator("#fMsg")).toContainText('No one is called "nobody"');
  await page.fill("#shareName", "cara");
  await page.click("#shareForm button");
  await expect(page.locator("#fMsg")).toContainText("Request sent. Cara can see your collection now");
  expect(page.sb.T.shares).toContainEqual({ owner: ME, viewer: "u-cara" });
  await expect(page.locator("#sentList")).toContainText("Cara");
  await expect(page.locator("#frList")).not.toContainText("Cara"); // not a friend until she accepts

  const unf = page.locator('#frList [data-unf="u-ben"]');
  await unf.click();
  await expect(unf).toHaveText("Tap again to unfriend");
  await unf.click();
  await expect(page.locator("#fMsg")).toContainText("Unfriended");
  expect(page.sb.T.shares.filter(x => [x.owner, x.viewer].includes(BEN))).toEqual([]);
});

test("Compare finds trades both ways and never runs a friend's text as code", async ({ page }) => {
  await page.click("#friendsBtn");
  await page.click(`[data-cmp="${BEN}"]`);
  const body = page.locator("#cmpBody");
  await expect(body).toContainText("On Ben's wishlist, and you have it");
  await expect(body.locator(".mini").first()).toContainText("Sol Ring");
  await expect(body).toContainText("On your wishlist, and Ben has it");
  await expect(body).toContainText('<img src=x onerror="window.pwned=1">'); // shown as text
  expect(await page.evaluate(() => window.pwned)).toBeUndefined();
  expect(await page.evaluate(() => [...document.querySelectorAll("#cmpDlg img")].some(i => i.src.includes("evil")))).toBe(false);
});

test("from a friend's card you can open the whole set, with both of your counts", async ({ page }) => {
  await page.click("#friendsBtn");
  await page.click(`[data-cmp="${BEN}"]`);
  await page.click('[data-tab="all"]');
  await page.locator("#cmpBody .mini .card", { hasText: "Questing Beast" }).click();
  await page.click("#zSet");
  await expect(page.locator("#setDlg")).toBeVisible();
  await expect(page.locator("#sdCount")).toContainText("Ben has 1");
  await expect(page.locator(".frc")).toHaveText("Ben ×1");
  await page.click("#setDlg [data-close]");
  await expect(page.locator("#cmpDlg")).toBeVisible();
});

test("Compare's biggest movers show what each card is worth now, not just the change", async ({ page }) => {
  await page.click("#friendsBtn");
  await page.click(`[data-cmp="${BEN}"]`);
  const mover = page.locator("#cmpBody .mov", { hasText: "Serra Angel" });
  await expect(mover).toContainText("100.0%"); // bought at €5, now €10
  const now = await mover.locator(".now").innerText(); // Ben has 3, so "3 × £x = £y"
  const m = now.match(/^3 × £([\d.]+) = £([\d.]+)$/);
  expect(m, now).not.toBeNull();
  expect(Number(m[2]).toFixed(2)).toBe((Number(m[1]) * 3).toFixed(2)); // the sum shown always adds up
  await page.evaluate(() => { const it = CMP.tOwn.find(i => i.card.name === "Serra Angel"); it.card.prices.eur = "0.067"; it.base = { eur: "0.05" }; });
  const shown = await page.evaluate(() => { const it = CMP.tOwn.find(i => i.card.name === "Serra Angel"); const div = document.createElement("div"); div.innerHTML = nowVal(it, calc(it)); return div.textContent; });
  const [, a, b] = shown.match(/^3 × £([\d.]+) = £([\d.]+)$/);
  expect((Number(a) * 3).toFixed(2)).toBe(Number(b).toFixed(2));
});
