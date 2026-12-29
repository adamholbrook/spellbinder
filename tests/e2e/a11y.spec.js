// Accessibility: axe-core scans every main screen and popup, at desktop and phone size, against WCAG 2.2 AA
// plus axe's best-practice rules. Any violation fails the build, with the rule and the element named.
const { test, expect } = require("@playwright/test");
const AxeBuilder = require("@axe-core/playwright").default;
const { FakeSupabase, world, openApp, signIn } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");

const items = Array.from({ length: 10 }, (_, i) => item(sfCard({ name: `Knight ${i}`, colors: ["W"], type: "Creature — Knight", cmc: 1 + (i % 4) }), { qty: 3, tags: ["knights deck"] }));
const deck = async p => { await p.click("#deckBtn"); await p.click('[data-pc="W"]'); await p.click("#dkGo"); };
// a menu on a computer, a row of buttons on a phone
const show = async (p, v) => (await p.locator("#view").isVisible()) ? p.selectOption("#view", v) : p.click(`[data-vc="${v}"]`);
const screens = {
  "value and filters": async p => { if (await p.locator("#fltBtn").isVisible()) { await p.click('[data-pane="value"]'); await p.click("#fltBtn"); } },
  "collection": async () => {},
  "binder view": async p => { await show(p, "binder"); },
  "set view": async p => { await show(p, "sets"); },
  "card popup": async p => { await p.locator("#grid .card").first().click(); },
  "add card + voice/list": async p => { await p.click("#addBtn"); await p.click("#bulkBtn"); },
  "decks + import": async p => { await p.click("#deckBtn"); await p.click(".dimport summary"); },
  "deck list view": deck,
  "deck curve view": async p => { await deck(p); await p.click('[data-dview="curve"]'); },
  "deck being swapped": async p => { await deck(p); await p.click('[data-adj="cheap"]'); await p.click("[data-swapon]"); await p.locator("[data-swap]").first().click(); await p.evaluate(() => ($("deckView").scrollTop = 0)); /* or the pinned tabs sit half over a button */ },
  "what can I build": async p => { await p.click("#deckBtn"); await p.click('[data-dpage="ideas"]'); await p.click('[data-idsize="40"]'); await expect(p.locator(".idea").first()).toBeVisible(); },
  "ask your AI": async p => { await p.click("#deckBtn"); await p.click('[data-dpage="ai"]'); },
  "goldfish mulligan": async p => { await deck(p); await p.click("#dkFish"); await p.click("#fMull"); },
  "life counter + pod": async p => { await p.click("#playBtn"); await p.click('[data-pt="life"]'); await p.click("#lPodB"); },
  "game log form": async p => { await p.click("#logBtn"); await p.click("#gNew"); },
  "keywords": async p => { await p.click("#playBtn"); await p.click('[data-pt="keywords"]'); },
  "combat helper": async p => { await p.click("#playBtn"); await p.click('[data-pt="combat"]'); },
  "badges": async p => { await p.click("#badgeBtn"); },
  "friends": async p => { await p.click("#friendsBtn"); await expect(p.locator("#fBody")).toBeVisible(); },
  "wrapped": async p => { await p.evaluate(() => openWrapped([])); },
  "wrapped with games": async p => { await p.evaluate(() => { const g = (id, w, md, cd) => ({ id, date: today(), format: "Casual", note: "", players: [{ name: "Adam", uid: user.id, deck: md, won: w }, { name: "Chris", uid: "u-chris", deck: cd, won: !w }] });
    openWrapped([g("a", true, "Mono white", "Mono black"), g("b", true, "Mono white", "Green"), g("c", false, "Blue / Black", "Mono Red"), g("d", false, "Mono white", "Mono Red")]); }); },
};

for (const [w, h] of [[1280, 900], [390, 844]]) for (const [name, go] of Object.entries(screens)) {
  test(`no accessibility violations: ${name} (${w}px)`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    page.sb = new FakeSupabase({ cards: items.map(it => ({ user_id: "u-me", id: it.id, data: it })), profiles: [{ user_id: "u-me", name: "Adam" }, { user_id: "u-chris", name: "Chris" }],
      shares: [{ owner: "u-me", viewer: "u-chris" }, { owner: "u-chris", viewer: "u-me" }] });
    await world(page, { supabase: page.sb });
    await openApp(page);
    await page.emulateMedia({ reducedMotion: "reduce" }); // scan finished states, not mid-animation
    await signIn(page);
    await page.waitForSelector("#grid .card");
    await go(page);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
    expect(violations.map(v => `${v.id} (${v.impact}): ${v.help} → ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });
}

test("no accessibility violations: case study page", async ({ page }) => {
  await page.route("**/*", r => (new URL(r.request().url()).hostname === "localhost" ? r.continue() : r.abort()));
  for (const [w, h] of [[1280, 900], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/case-study.html");
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
    expect(violations.map(v => `${w}px ${v.id}: ${v.help} → ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join(", ")}`)).toEqual([]);
  }
});
