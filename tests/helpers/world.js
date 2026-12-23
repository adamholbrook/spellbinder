// A fake outside world for the app: Scryfall, exchange rates, images and (optionally) Supabase.
// Every network call the page makes is answered here, so tests are fast, repeatable and never hit real services.
const fs = require("fs"), path = require("path");
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 488 680"><rect width="488" height="680" fill="#36a"/></svg>';
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };

class FakeScryfall {
  constructor({ cards = [], sets = [], oracle = {}, rulings = {}, delay = 0 } = {}) { Object.assign(this, { cards, sets, oracle, rulings, delay, calls: [] }); }
  find(id) {
    if (id.id) return this.cards.find(c => c.id === id.id);
    if (id.collector_number) return this.cards.find(c => c.set === id.set && c.collector_number === id.collector_number);
    return this.cards.find(c => c.name.toLowerCase() === id.name.toLowerCase() && (!id.set || c.set === id.set));
  }
  async handle(route, url) {
    const p = url.pathname, json = (body, status = 200) => route.fulfill({ status, json: body, headers: CORS });
    this.calls.push(p + url.search);
    if (this.delay) await new Promise(r => setTimeout(r, this.delay));
    if (p === "/sets") return json({ data: this.sets.map(s => ({ code: s.code, name: s.name, printed_size: s.size, card_count: s.size, set_type: s.type || "expansion", released_at: s.released || "2024-01-01", digital: false, icon_svg_uri: `https://svgs.scryfall.io/sets/${s.code}.svg` })) });
    if (p === "/cards/autocomplete") { const q = url.searchParams.get("q").toLowerCase(); return json({ data: [...new Set(this.cards.map(c => c.name).filter(n => n.toLowerCase().includes(q)))] }); }
    if (p === "/cards/collection") { const ids = JSON.parse(route.request().postData()).identifiers; return json({ data: ids.map(i => this.find(i)).filter(Boolean), not_found: [] }); }
    if (p === "/cards/named") { // fuzzy: every word of the query appears in the name; exact: same name
      const fz = url.searchParams.get("fuzzy"), ex = url.searchParams.get("exact"), norm = t => t.toLowerCase().replace(/[^a-z0-9 ]/g, "");
      const c = ex ? this.cards.find(c => c.name.toLowerCase() === ex.toLowerCase()) : this.cards.find(c => norm(fz).split(" ").filter(Boolean).every(w => norm(c.name).includes(w)));
      return c ? json(c) : json({ object: "error", status: 404, details: "No cards found" }, 404);
    }
    if (p === "/cards/search") {
      const q = url.searchParams.get("q") || "", e = q.match(/(?:^|\s)e:(\w+)/), name = q.match(/!"([^"]+)"/), cn = q.match(/cn:"?([^"\s]+)"?/);
      // with a collector number, the other bare words must all appear in the name (as Scryfall does)
      const words = cn ? q.split(/\s+/).filter(t => t && !t.includes(":") && !t.includes('"')).map(t => t.toLowerCase()) : [];
      let list = this.cards.filter(c => (!e || c.set === e[1]) && (!name || c.name.toLowerCase() === name[1].toLowerCase())
        && (!cn || c.collector_number.toLowerCase() === cn[1]) && words.every(w => c.name.toLowerCase().includes(w)));
      return list.length ? json({ data: list, has_more: false }) : json({ object: "error", status: 404 }, 404);
    }
    const r = p.match(/^\/cards\/([0-9a-f-]{36})(\/rulings)?$/);
    if (r) { const c = this.cards.find(x => x.id === r[1]); if (r[2]) return json({ data: this.rulings[r[1]] || [] });
      return c ? json({ ...c, oracle_text: this.oracle[c.id] ?? c.oracle_text, rulings_uri: "x" }) : json({}, 404); }
    return json({ object: "error" }, 404);
  }
}

/** A small in-memory Supabase: email sign-in plus the REST calls the app makes (filters, upserts, deletes, counts). */
class FakeSupabase {
  constructor(tables = {}) { this.T = { cards: [], history: [], profiles: [], shares: [], games: [], ...tables }; this.user = { id: "u-me", email: "me@example.com", aud: "authenticated", role: "authenticated" }; }
  filter(rows, sp) {
    for (const [k, v] of sp) {
      if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k)) continue;
      // jsonb comparison, e.g. data->added=gt.123 (a row without the field never matches)
      if (v.startsWith("gt.")) { const [col, key] = k.split("->"); rows = rows.filter(r => typeof r[col]?.[key] === "number" && r[col][key] > +v.slice(3)); }
      else if (v.startsWith("eq.")) rows = rows.filter(r => String(r[k]) === v.slice(3));
      else if (v.startsWith("in.(")) rows = rows.filter(r => v.slice(4, -1).split(",").map(x => x.replace(/"/g, "")).includes(String(r[k])));
      else if (v.startsWith("like.")) { const re = new RegExp("^" + v.slice(5).replace(/\\(.)|([.*+?^${}()|[\]])|%|_/g, (m, esc, sp) => esc ? esc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : sp ? "\\" + sp : m === "%" ? ".*" : ".") + "$"); rows = rows.filter(r => re.test(String(r[k]))); }
      else if (v.startsWith("ilike.")) rows = rows.filter(r => String(r[k]).toLowerCase() === v.slice(6).replace(/\\(.)/g, "$1").toLowerCase());
    }
    return rows;
  }
  key(t, r) { return t === "profiles" ? r.user_id : t === "shares" ? r.owner + "|" + r.viewer : r.user_id + "|" + r.id; }
  async handle(route, url) {
    const q = route.request(), m = q.method(), json = (body, status = 200, h = {}) => route.fulfill({ status, json: body, headers: { ...CORS, ...h } });
    if (m === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    if (url.pathname.startsWith("/auth/v1/token")) {
      const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
      return json({ access_token: `${b64({ alg: "HS256" })}.${b64({ sub: this.user.id, exp: 2e9 })}.sig`, refresh_token: "r", expires_in: 3600, expires_at: 2e9, token_type: "bearer", user: this.user });
    }
    if (url.pathname.startsWith("/auth/v1/logout")) return route.fulfill({ status: 204, headers: CORS });
    if (url.pathname.startsWith("/rest/v1/rpc/")) return json(1);
    const t = url.pathname.split("/").pop(); if (!this.T[t]) return json({ code: "PGRST205", message: `Could not find the table 'public.${t}' in the schema cache` }, 404);
    const rows = this.filter(this.T[t], url.searchParams);
    if (m === "HEAD") return route.fulfill({ status: 200, headers: { ...CORS, "content-range": `0-${Math.max(0, rows.length - 1)}/${rows.length}` } });
    if (m === "GET") { if ((q.headers()["accept"] || "").includes("vnd.pgrst.object")) return rows.length ? json(rows[0]) : json({ code: "PGRST116" }, 406); return json(rows); }
    if (m === "POST") {
      for (const r of [].concat(q.postDataJSON())) {
        // games.sql caps each row's data at 16 KB (check constraint); mirror it so oversized writes fail here too.
        if (t === "games" && JSON.stringify(r.data).length > 16000) return json({ code: "23514", message: 'new row for relation "games" violates check constraint "games_data_check"' }, 400);
        if (t === "profiles" && this.T.profiles.some(p => p.user_id !== r.user_id && p.name.toLowerCase() === r.name.toLowerCase())) return json({ code: "23505", message: "duplicate" }, 409);
        this.T[t] = this.T[t].filter(x => this.key(t, x) !== this.key(t, r)); this.T[t].push(r);
      }
      return json([], 201);
    }
    if (m === "PATCH") { const body = q.postDataJSON(); rows.forEach(r => Object.assign(r, body)); return json([]); }
    if (m === "DELETE") { const gone = new Set(rows); this.T[t] = this.T[t].filter(r => !gone.has(r)); return json([]); }
    return json({}, 400);
  }
}

/**
 * Point every outside request at fakes. Pass `supabase` to run signed-in flows; omit it to run as a guest.
 * `precons` lets a test supply its own pre-made deck index and files.
 */
async function world(page, { scryfall = new FakeScryfall(), supabase = null, precons = null } = {}) {
  const lib = fs.readFileSync(require.resolve("@supabase/supabase-js/dist/umd/supabase.js"), "utf8");
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.hostname === "localhost") {
      if (url.pathname.endsWith("/config.js")) return route.fulfill({ contentType: "text/javascript", body: supabase ? 'window.SPELLBINDER_CONFIG={url:"https://fake.supabase.co",key:"sb_publishable_test"}' : "" });
      if (precons && url.pathname.includes("/precons/")) { const f = url.pathname.split("/precons/")[1]; return f in precons ? route.fulfill({ json: precons[f] }) : route.fulfill({ status: 404, body: "" }); }
      return route.continue();
    }
    if (url.hostname === "cdn.jsdelivr.net") return route.fulfill({ contentType: "text/javascript", body: lib });
    if (url.hostname.endsWith("scryfall.io")) return route.fulfill({ contentType: "image/svg+xml", body: SVG });
    if (url.hostname === "api.scryfall.com") return scryfall.handle(route, url);
    if (url.hostname.includes("frankfurter")) return route.fulfill({ json: { rates: { EUR: 1, USD: 1.25 } }, headers: CORS });
    if (supabase && url.hostname === "fake.supabase.co") return supabase.handle(route, url);
    return route.abort();
  });
  return { scryfall, supabase };
}

/** Start the app with a saved guest collection, as if the person had used it before. */
async function openApp(page, { items = [], history = [], extra = {}, badgePops = false } = {}) {
  if (!badgePops) extra = { "spellbinder.nopop": "1", ...extra };
  await page.addInitScript(([state, extra]) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("spellbinder.v1", JSON.stringify({ updated: Date.now(), fx: { eur: 1, usd: 1.25, at: Date.now() }, source: "eur", pending: {}, ...state }));
    for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
  }, [{ items, history }, extra]);
  await page.goto("/index.html");
  await page.waitForFunction(() => typeof S !== "undefined" && document.readyState === "complete");
}

/** Sign in through the real account dialog. */
async function signIn(page) {
  await page.click("#accBtn");
  await page.fill("#email", "me@example.com");
  await page.fill("#pass", "password123");
  await page.click("#signIn");
  await page.waitForFunction(() => typeof user !== "undefined" && user && user.id === "u-me");
  await page.keyboard.press("Escape");
}

const popoverOpen = (page, id) => page.evaluate(id => document.getElementById(id).matches(":popover-open"), id);

module.exports = { FakeScryfall, FakeSupabase, world, openApp, signIn, popoverOpen };
