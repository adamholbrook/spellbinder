// The installed app: opening and working with no connection (signed out and signed in), saving up changes and sending
// them later, plain messages when something needs the internet, moving to a new version, and the install prompts.
const { test, expect } = require("@playwright/test");
const { AxeBuilder } = require("@axe-core/playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const { FakeSupabase, FakeScryfall, world, openApp, signIn } = require("../helpers/world");
const { sfCard, item } = require("../helpers/cards");
const axe = async page => expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze()).violations.map(v => [v.id, v.nodes[0].html])).toEqual([]);

const ME = "u-me", CHRIS = "u-chris";
const rat = sfCard({ name: "Typhoid Rats", colors: ["B"], cmc: 1, cost: "{B}", oracle: "Deathtouch" });
const deck = (id, name, o = {}) => ({ id: "deck:" + id, kind: "deck", name, cols: ["B"], theme: "", size: 60, lands: { B: 24 }, updated: 1, cards: [{ name: rat.name, cid: rat.id, n: 4, why: "" }], side: [], ...o });
const game = { id: "g1", date: "2026-12-20", format: "Casual", note: "a good one", players: [{ name: "Adam", uid: ME, deck: "Mono Black", won: true }, { name: "Chris", uid: CHRIS, deck: "", won: false }] };

/** No signal: every request fails, including the fakes', and the browser knows it's offline. */
async function goOffline(page) {
  page.dead = page.dead || (r => ["localhost", "cdn.jsdelivr.net"].includes(new URL(r.request().url()).hostname) ? /* both come from the app's own copy */ r.fallback() : r.abort("internetdisconnected"));
  await page.route("**/*", page.dead);
  await page.context().setOffline(true);
}
async function goOnline(page) { await page.unroute("**/*", page.dead); await page.context().setOffline(false); }

async function signedIn(page) {
  const it = item(rat, { qty: 4 });
  page.sb = new FakeSupabase({ profiles: [{ user_id: ME, name: "Adam" }, { user_id: CHRIS, name: "Chris" }], shares: [{ owner: ME, viewer: CHRIS }, { owner: CHRIS, viewer: ME }],
    games: [deck("mb", "Mono Black"), game].map(d => ({ user_id: ME, id: d.id, data: d })).concat({ user_id: CHRIS, id: "deck:red", data: deck("red", "Mono Red") }), cards: [{ user_id: ME, id: it.id, data: it }] });
  await world(page, { supabase: page.sb, scryfall: new FakeScryfall({ cards: [rat] }) });
  await openApp(page);
  await signIn(page);
  await page.waitForFunction(() => badgesReady && G.loaded);
}
/** Reload the way a phone does with no signal, an hour later: the page comes from its own copy, and the sign-in has expired. */
async function reopenOffline(page) {
  await page.evaluate(() => { const k = Object.keys(localStorage).find(x => /^sb-/.test(x)), s = JSON.parse(localStorage.getItem(k)); s.expires_at = 1000; localStorage.setItem(k, JSON.stringify(s)); });
  await page.context().setOffline(false);
  await page.addInitScript(() => Object.defineProperty(navigator, "onLine", { configurable: true, get: () => !!window.__on }));
  await page.reload();
}

test("signed in with no signal, an hour after you last opened it: still you, with your cards, decks and games", async ({ page }) => {
  await signedIn(page);
  await goOffline(page);
  await reopenOffline(page);
  await page.waitForFunction(() => user && user.id === "u-me", null, { timeout: 4000 }); // straight away, not after 30s of retries
  await expect(page.locator("#netMsg")).toContainText("You're offline. This is your saved copy");
  await expect(page.locator("#count")).toHaveText("4");
  await axe(page);
  await page.click("#deckBtn");
  await expect(page.locator(".dcard .nm", { hasText: "Mono Black" })).toBeVisible();
  await expect(page.locator("#dkFriends")).toContainText("Mono Red"); // friends' too
  await page.click("#deckDlg [data-close]");
  await page.click("#logBtn");
  await expect(page.locator(".vgame")).toContainText("a good one");
  await expect(page.locator("#toast")).toBeHidden(); // nothing nagging about failed syncs
});

test("changes made offline show straight away, survive closing the app, and reach your account when you're back", async ({ page }) => {
  await signedIn(page);
  await goOffline(page);
  await reopenOffline(page);
  await page.waitForFunction(() => user && G.loaded && badgesReady);
  await page.click("#deckBtn"); await page.click('[data-open="deck:mb"]');
  await page.click('[data-dl="B"][data-d="-1"]'); await page.click("#dkSave");
  await expect(page.locator("#toast")).toHaveText("Deck saved");
  await page.click("#deckDlg [data-close]");
  await page.evaluate(() => saveGame(cleanGame({ id: "g2", date: "2026-12-21", format: "Casual", note: "played on the train", players: [{ name: "Adam", uid: "u-me", won: true }, { name: "Chris", uid: "u-chris" }] })));
  await page.evaluate(() => delGame("g1"));
  await page.evaluate(() => { const i = S.items[0]; i.qty = 3; queue(i.id, "put"); changed(); });
  const row = id => page.sb.T.games.find(r => r.user_id === ME && r.id === id);
  expect(row("deck:mb").data.lands.B).toBe(24); // the account knows nothing yet

  await page.reload();
  await page.waitForFunction(() => user && G.loaded && badgesReady);
  expect(await page.evaluate(() => [D.list[0].lands.B, G.mine.map(g => g.id), S.items[0].qty])).toEqual([23, ["g2"], 3]);

  await goOnline(page);
  await page.evaluate(() => { window.__on = true; window.dispatchEvent(new Event("online")); });
  await expect.poll(() => row("deck:mb").data.lands.B).toBe(23);
  await expect.poll(() => !!row("g2") && !row("g1")).toBe(true);
  await expect.poll(() => page.sb.T.cards[0].data.qty).toBe(3);
  await expect(page.locator("#toast")).toContainText("Back online: your changes are saved to your account.");
  await expect(page.locator("#netMsg")).toBeHidden();
  expect(await page.evaluate(() => outbox("u-me"))).toEqual([]);
  expect(await page.evaluate(() => verRows("deck:mb").then(v => v.length))).toBe(2); // its history went too
});

test("signing out clears this device's offline copy, but not while something's still waiting to be sent", async ({ page }) => {
  await signedIn(page);
  await page.evaluate(() => localStorage.setItem(OUTKEY + "u-me", JSON.stringify([{ k: "x", m: "POST", q: "", b: '{"user_id":"u-me","id":"g9","data":{"players":[]}}', p: "" }])));
  await goOffline(page);
  await page.click("#accBtn"); await page.click("#signOut");
  await expect(page.locator("#syncMsg")).toContainText("Some changes haven't synced");
  await goOnline(page);
  await page.click("#syncNow");
  await page.evaluate(() => backOnline());
  await page.click("#signOut");
  await page.waitForFunction(() => !user);
  expect(page.sb.T.games.some(r => r.id === "g9")).toBe(true);
  await expect.poll(() => page.evaluate(async () => (await (await caches.open("spellbinder-data")).keys()).length)).toBe(0);
});

test("anything that needs the internet says so, instead of 'not found' or a browser error", async ({ page }) => {
  await world(page, { scryfall: new FakeScryfall({ cards: [rat] }) });
  await openApp(page, { items: [item(rat, { qty: 4 })], extra: { "spellbinder.decks": [deck("mb", "Mono Black")] } });
  await goOffline(page);
  await expect(page.locator("#netMsg")).toContainText("card search and prices need a connection");
  const off = /You're offline/;
  // the main card search
  await page.click("#addBtn"); await page.fill("#q", "Serra Angel"); await page.press("#q", "Enter");
  await expect(page.locator("#status")).toContainText(off);
  await page.click("#addDlg [data-close]");
  // a card's rules: the short version we already have
  await page.locator("#grid .card").first().click();
  await expect(page.locator("#eRules")).toContainText("offline, so that's the short version");
  await page.click("#editDlg [data-close]");
  // prices
  await page.click("#refresh");
  await expect(page.locator("#toast")).toContainText(off);
  // inside a deck: suggestions, swaps and searching for cards you don't own
  await page.click("#deckBtn"); await page.click('[data-open="deck:mb"]');
  await expect(page.locator("#dkWorth")).toContainText(off);
  await expect(page.locator("#dkUp")).toContainText(off);
  await page.fill("#dkFind", "angel");
  await expect(page.locator("#dkAny")).toContainText(off);
  await page.click("#deckDlg [data-close]");
  // combat simulator, and signing out/in is covered above
  await page.click("#playBtn"); await page.click('[data-pt="combat"]');
  await page.locator('[data-cbs="att"] .cbn').fill("Serra Angel"); await page.locator('[data-cbs="att"] .cbn').press("Tab");
  await expect(page.locator("#combatView")).toContainText(off);
  await expect(page.locator("body")).not.toContainText(/Failed to fetch|NetworkError/);
});

test.describe("service worker", () => {
  test.use({ serviceWorkers: "allow" });
  const root = path.resolve(__dirname, "../..");
  let server, port, over = {};
  test.beforeEach(async () => {
    over = {};
    const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
    server = http.createServer((q, r) => {
      const p = q.url.split("?")[0].slice(1) || "index.html", f = path.join(root, p);
      if (!(p in over) && !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { "Content-Type": types[path.extname(p)] || "text/plain" }); r.end(p in over ? over[p] : fs.readFileSync(f));
    });
    await new Promise(ok => server.listen(0, ok));
    port = server.address().port;
  });
  test.afterEach(async () => { server.closeAllConnections(); await new Promise(ok => server.close(ok)); });
  const lib = () => fs.readFileSync(require.resolve("@supabase/supabase-js/dist/umd/supabase.js"), "utf8");
  async function start(page) {
    const cors = { "access-control-allow-origin": "*" };
    await page.context().route(u => u.hostname !== "localhost", r => {
      const h = new URL(r.request().url()).hostname;
      if (h === "cdn.jsdelivr.net") return r.fulfill({ contentType: "text/javascript", body: lib(), headers: cors });
      if (h.endsWith("scryfall.io")) return r.fulfill({ contentType: "image/svg+xml", headers: cors, body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 488 680"><rect width="488" height="680" fill="#36a"/></svg>' });
      if (h.includes("googleapis")) return r.fulfill({ contentType: "text/css", body: "/* fonts */", headers: cors });
      return r.abort();
    });
    await page.addInitScript(i => { if (!localStorage.getItem("spellbinder.v1")) { localStorage.setItem("spellbinder.nopop", "1"); localStorage.setItem("spellbinder.v1", JSON.stringify({ updated: Date.now(), fx: { eur: 1, usd: 1.25, at: Date.now() }, source: "eur", pending: {}, history: [], items: [i] })); } }, item(rat, { qty: 4 }));
    await page.goto(`http://localhost:${port}/`);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
  }
  /** A new release: one changed file, stamped the way scripts/stamp.mjs would. */
  function release(title) {
    const crypto = require("crypto"), h = b => crypto.createHash("sha256").update(b).digest("hex").slice(0, 16);
    over["index.html"] = fs.readFileSync(path.join(root, "index.html"), "utf8").replace("<title>Spellbinder</title>", `<title>${title}</title>`);
    over["sw.js"] = fs.readFileSync(path.join(root, "sw.js"), "utf8").replace(/"index\.html":\s*"\w+"/, `"index.html":"${h(over["index.html"])}"`).replace(/const VERSION = "\w+"/, `const VERSION = "${h(title)}"`);
  }

  test("opens with no connection at all, styled and working, with the card pictures it's seen", async ({ page }) => {
    await start(page);
    await page.reload(); // pictures are kept from the first visit after it's installed
    await expect(page.locator("#grid img").first()).toBeVisible();
    await page.waitForFunction(async () => (await (await caches.open("spellbinder-pics")).keys()).length > 0);
    await new Promise(ok => { server.closeAllConnections(); server.close(ok); }); // the website itself is gone
    await page.context().unrouteAll();
    await page.context().setOffline(true);
    await page.reload();
    await expect(page.locator("#count")).toHaveText("4");
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(17, 18, 29)");
    await expect.poll(() => page.locator("#grid img").first().evaluate(i => i.naturalWidth)).toBeGreaterThan(0);
    await page.click("#playBtn"); await page.click('[data-pt="life"]');
    await expect(page.locator(".lp")).toHaveCount(2);
    await page.context().setOffline(false);
    await new Promise(ok => server.listen(0, ok)); // so tidying up has something to close
  });

  test("everything it needs, sign-in included, is kept from the very first visit", async ({ page }) => {
    await start(page);
    const kept = await page.evaluate(async () => (await (await caches.open("spellbinder-lib")).keys()).map(r => new URL(r.url).hostname));
    expect(kept).toContain("cdn.jsdelivr.net");
    const missing = await page.evaluate(async () => {
      const c = await caches.open((await caches.keys()).find(k => k.startsWith("spellbinder-app-"))), out = [];
      for (const el of document.querySelectorAll("script[src], link[href]")) { const u = el.src || el.href; if (u.startsWith(location.origin) && !(await c.match(u))) out.push(u); }
      return out;
    });
    expect(missing).toEqual([]);
  });

  test("a new version: reloading picks it up by itself, but mid-use it asks first", async ({ page }) => {
    await start(page);
    release("Spellbinder two");
    await page.reload();
    await expect(page).toHaveTitle("Spellbinder two"); // you hadn't touched anything, so it just moves over
    await page.mouse.click(5, 5);
    release("Spellbinder three");
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()));
    await expect(page.locator("#updBar")).toBeVisible();
    await expect(page).toHaveTitle("Spellbinder two");
    await axe(page);
    await page.click("#updGo");
    await expect(page).toHaveTitle("Spellbinder three");
    await expect(page.locator("#updBar")).toBeHidden();
  });

  test("a new version doesn't wait for card pictures: with a page still full of slow ones, a refresh moves over", async ({ page }) => {
    // a real, slow picture server: Playwright's stand-in network holds the page up by itself
    const pics = require("http").createServer((q, r) => setTimeout(() => { r.writeHead(200, { "content-type": "image/svg+xml", "access-control-allow-origin": "*" }); r.end('<svg xmlns="http://www.w3.org/2000/svg"/>'); }, 3000));
    await new Promise(ok => pics.listen(0, ok));
    const at = `localhost:${pics.address().port}`, slow = () => (over["sw.js"] = (over["sw.js"] || fs.readFileSync(path.join(root, "sw.js"), "utf8")).replace('"cards.scryfall.io"', `"${at}"`));
    try {
      slow();
      await page.addInitScript(at => addEventListener("load", () => setTimeout(() => { // always another picture on the way, as in a big collection
        if (location.pathname.endsWith("update.html")) return;
        const next = () => { const m = new Image(); m.onload = m.onerror = next; m.src = `http://${at}/normal/${Math.random()}.jpg`; };
        for (let k = 0; k < 20; k++) next();
      }, 50)), at);
      await start(page);
      release("Spellbinder two"); slow();
      await page.reload();
      await expect(page).toHaveTitle("Spellbinder two", { timeout: 8000 });
      // and the same when it asks first
      await page.mouse.click(5, 5);
      release("Spellbinder three"); slow();
      await page.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()));
      await page.click("#updGo");
      await expect(page).toHaveTitle("Spellbinder three", { timeout: 8000 });
      await expect(page).toHaveURL(/\/$/);
    } finally { pics.closeAllConnections(); pics.close(); }
  });

  test("half a new version is never used: if a file doesn't match, everyone stays on the old one", async ({ page }) => {
    await start(page);
    release("Spellbinder two");
    over["index.html"] = over["index.html"].replace("Spellbinder two", "Spellbinder broken"); // still arriving
    await page.reload();
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()).catch(() => {}));
    await page.waitForTimeout(1500);
    await expect(page).toHaveTitle("Spellbinder");
    await expect(page.locator("#updBar")).toBeHidden();
  });
});

test("full screen on a phone with a notch: no title or button sits under the clock or the home bar", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await world(page, { scryfall: new FakeScryfall({ cards: [rat] }) });
  await openApp(page, { items: [item(rat, { qty: 4 })], extra: { "spellbinder.decks": [deck("mb", "Mono Black")] } });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 59, topMax: 59, bottom: 34, bottomMax: 34, left: 0, right: 0 } });
  const clear = async (what, sel) => expect((await page.locator(sel).first().boundingBox()).y, what).toBeGreaterThanOrEqual(59);
  await clear("main page", "header");
  for (const [btn, dlg] of [["#deckBtn", "#deckDlg"], ["#playBtn", "#playDlg"], ["#logBtn", "#playDlg"], ["#badgeBtn", "#badgeDlg"], ["#addBtn", "#addDlg"], ["#grid .card", "#editDlg"]]) {
    await page.locator(btn).first().click();
    const close = page.locator(`${dlg} [data-close]`), tab = !(await close.isVisible()); // tabs have no Close: the bar is the way out
    await clear(dlg, tab ? `${dlg} h2:visible` : `${dlg} [data-close]`);
    const box = await page.locator(dlg).boundingBox();
    if (dlg === "#editDlg") expect(await page.locator(dlg).evaluate(d => parseFloat(getComputedStyle(d).paddingBottom))).toBeGreaterThanOrEqual(34); // a sheet reaches the bottom edge, with room for the home bar inside
    else if (box.height < 800) expect(box.y + box.height, dlg).toBeLessThanOrEqual(844 - 34); // popups stop above the home bar
    if (dlg === "#editDlg") { await page.click("#eArt"); await clear("enlarged card", "#zClose"); await page.click("#zClose"); }
    if (tab) await page.click("#cardsBtn"); else await close.click();
  }
});

test("the app is installable, and says how: a prompt on Android, steps on iPhone, nothing once it's done", async ({ page, browser }) => {
  await world(page); await openApp(page, { items: [item(rat)] });
  const m = await page.evaluate(() => fetch("manifest.webmanifest").then(r => r.json()));
  expect(m).toMatchObject({ name: "Spellbinder", display: "standalone", start_url: "./" });
  for (const i of m.icons) expect((await page.request.get("/" + i.src)).status(), i.src).toBe(200);
  await expect(page.locator("#instCard")).toBeHidden(); // a computer: not in the way
  const ctx = await browser.newContext({ baseURL: "http://localhost:4173", serviceWorkers: "block", viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1" });
  const p = await ctx.newPage();
  await world(p); await openApp(p, { items: [item(rat)] });
  await expect(p.locator("#instCard")).toBeVisible();
  await p.click("#instGo");
  await expect(p.locator("#instDlg")).toContainText("Add to Home Screen");
  await axe(p);
  await p.click("#instDlg [data-close]");
  await p.click("#instNo");
  await p.reload();
  await expect(p.locator("#instCard")).toBeHidden(); // it asked once
  await expect(p.locator("#instBtn")).toBeVisible();  // and it's still in the footer
  await ctx.close();
});

test("waking up with a sign-in that ran out and no signal yet: syncing renews it instead of reusing the dead one", async ({ page }) => {
  const sb = new FakeSupabase(); await world(page, { supabase: sb }); await openApp(page, { items: [] }); await signIn(page);
  await page.waitForFunction(() => /^Synced at/.test(syncState));
  /* the account refuses everything but a renewed sign-in; the first attempts to renew never get through */
  const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url"), fresh = `${b64({ alg: "HS256" })}.${b64({ sub: "u-me", exp: 2e9, renewed: 1 })}.sig`; let signal = false, refused = 0;
  await page.route("https://fake.supabase.co/**", async route => {
    const q = route.request(), url = q.url(), headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (q.method() === "OPTIONS") return route.fallback();
    if (url.includes("grant_type=refresh_token")) return signal ? route.fulfill({ headers, json: { access_token: fresh, refresh_token: "r2", expires_in: 3600, expires_at: 2e9, token_type: "bearer", user: sb.user } }) : route.abort();
    if (url.includes("/rest/") && q.headers().authorization !== "Bearer " + fresh) { refused++; return route.fulfill({ status: 401, headers, json: { code: "PGRST303", message: "JWT expired" } }); }
    return route.fallback();
  });
  await page.evaluate(async it => { await db.auth.refreshSession(); S.items.push(it); queue(it.id, "put"); persist(); sync(); }, item(sfCard({ name: "Added While Asleep" })));
  await page.waitForFunction(() => /^Not synced/.test(syncState)); expect(refused).toBeGreaterThan(0);
  expect(await page.evaluate(() => syncState)).toBe("Not synced: your sign-in is still being renewed. Changes are kept here and will retry.");
  expect(await page.evaluate(() => S.items.length)).toBe(1);
  /* signal's back: nobody presses anything */
  signal = true; await page.waitForFunction(() => /^Synced at/.test(syncState), null, { timeout: 15000 });
  expect(sb.T.cards.map(c => c.data.card.name)).toEqual(["Added While Asleep"]); expect(await page.evaluate(() => !!user)).toBe(true);
});
