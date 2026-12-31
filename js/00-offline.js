/* Offline: what the app does when there's no signal and you're signed in.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* Your collection has always kept its own copy and queue (see sync). Everything else you save (decks, games, packs,
   badges) is a row in the "games" table, so it's handled in one place: every request the Supabase client makes comes
   through supaFetch. Online it passes straight through and keeps a copy of what came back. Offline, reads are answered
   from that copy, and saves go in a queue that's sent, in order, as soon as there's a connection. */
const NET = { off: false, stale: false };
const OUTKEY = "spellbinder.outbox.",
  DATA = "spellbinder-data";
const me_ = () => (typeof user !== "undefined" && user ? user.id : "");
const offline = () => navigator.onLine === false || NET.off;
/* what to say when something can't be done offline, instead of "nothing found" or a raw browser error */
const needNet = what => `You're offline. ${what} needs a connection, but your own cards and decks still work.`;
const noScryfall = () => (offline() ? needNet("This") : "Couldn't reach Scryfall right now.");
const offlineReply = () =>
  new Response(
    JSON.stringify({
      message: "You're offline. This needs a connection, so try again when you have signal.",
      code: "OFFLINE",
    }),
    {
      status: 400,
      headers: { "Content-Type": "application/json" },
    }
  );
const jsonReply = x =>
  new Response(JSON.stringify(x), { status: 200, headers: { "Content-Type": "application/json" } });
function setOff(v) {
  if (NET.off === v) return;
  NET.off = v;
  if (typeof drawNet === "function") drawNet();
}
/* A request that gives up: one bar of signal can otherwise hang for a minute. Throws only when there's no connection. */
async function net(url, init = {}, ms = 12000) {
  if (navigator.onLine === false) {
    setOff(true);
    throw new TypeError("offline");
  }
  const c = new AbortController(),
    t = setTimeout(() => c.abort(), ms);
  init.signal?.addEventListener("abort", () => c.abort());
  try {
    const r = await fetch(url, { ...init, signal: c.signal });
    setOff(false);
    return r;
  } catch (e) {
    if (!init.signal?.aborted) setOff(true);
    throw e;
  } finally {
    clearTimeout(t);
  }
}
/* The kept copy lives in Cache Storage, which has far more room than localStorage. One entry per person whose rows
   you can read, and per signed-in account, so accounts on a shared device never see each other's. */
const dKey = k => "https://spellbinder.local/" + encodeURIComponent(me_()) + "/" + encodeURIComponent(k);
async function dGet(k) {
  try {
    const r = await (await caches.open(DATA)).match(dKey(k));
    return r ? await r.json() : null;
  } catch (e) {
    return null;
  }
}
async function dPut(k, v) {
  try {
    await (await caches.open(DATA)).put(dKey(k), jsonReply(v));
  } catch (e) {} // private windows can refuse: offline just has less to show
}
let dQ = Promise.resolve();
const dEdit = (k, fn) => (dQ = dQ.then(async () => dPut(k, fn((await dGet(k)) || []))).catch(() => {}));
async function dropOffline(uid) {
  try {
    localStorage.removeItem(OUTKEY + uid);
    const c = await caches.open(DATA);
    for (const r of await c.keys())
      if (r.url.startsWith("https://spellbinder.local/" + encodeURIComponent(uid) + "/")) await c.delete(r);
  } catch (e) {}
}
/* The few PostgREST filters the app uses, applied to the kept copy */
const NOTFILTER = new Set(["select", "order", "limit", "offset", "on_conflict", "columns", "user_id"]);
function rowsWhere(rows, q) {
  for (const [k, v] of q) {
    if (NOTFILTER.has(k)) continue;
    let ok_ = () => false;
    if (v.startsWith("eq.")) ok_ = x => x === v.slice(3);
    else if (v.startsWith("in.(")) {
      const set = new Set([...v.slice(4, -1).matchAll(/"((?:[^"\\]|\\.)*)"|([^,]+)/g)].map(m => m[1] ?? m[2]));
      ok_ = x => set.has(x);
    } else if (v.startsWith("like.")) {
      const re = new RegExp(
        "^" +
          v
            .slice(5)
            .replace(/\\(.)|[.*+?^${}()|[\]]|%|_/g, (m, e) =>
              e ? e.replace(/[^\w]/g, "\\$&") : m === "%" ? "[^]*" : m === "_" ? "[^]" : "\\" + m
            ) +
          "$"
      );
      ok_ = x => re.test(x);
    }
    rows = rows.filter(r => ok_(String(r[k])));
  }
  return rows;
}
/* make a save or a delete to the kept copy, the way the database would */
function applyWrite(rows, w) {
  const q = new URLSearchParams(w.q);
  if (w.m === "DELETE") {
    const gone = new Set(rowsWhere(rows, q));
    return rows.filter(r => !gone.has(r));
  }
  const put = [].concat(JSON.parse(w.b)).map(r => ({ id: r.id, data: r.data })),
    ids = new Set(put.map(r => r.id));
  return rows.filter(r => !ids.has(r.id)).concat(put);
}
const outbox = uid => {
  try {
    return JSON.parse(localStorage.getItem(OUTKEY + uid) || "[]") || [];
  } catch (e) {
    return [];
  }
};
const setOutbox = (uid, l) =>
  l.length ? localStorage.setItem(OUTKEY + uid, JSON.stringify(l)) : localStorage.removeItem(OUTKEY + uid);
/* Send what was saved offline, oldest first. True when there's nothing left to send. */
let sending = null;
function sendOutbox(headers) {
  const uid = me_();
  if (!uid || !outbox(uid).length) return Promise.resolve(true);
  if (sending) return sending;
  const h = new Headers(headers);
  return (sending = (async () => {
    let n = 0;
    for (;;) {
      const w = outbox(uid)[0];
      if (!w) break;
      let r;
      try {
        r = await netAs(`${CFG.url}/rest/v1/games?${w.q}`, {
          method: w.m,
          headers: {
            apikey: h.get("apikey") || CFG.key,
            Authorization: h.get("Authorization") || "",
            "Content-Type": "application/json",
            Prefer: w.p || "return=minimal",
          },
          body: w.b || undefined,
        });
      } catch (e) {
        return false;
      }
      if (r.status === 401 || r.status === 429 || r.status >= 500) return false; // not its fault: try again later
      setOutbox(
        uid,
        outbox(uid).filter(x => x.k !== w.k)
      );
      if (r.ok) n++;
      else toast("One change you made offline couldn't be saved.");
    }
    if (n) toast("Back online: your changes are saved to your account.");
    return true;
  })().finally(() => (sending = null)));
}
/* A request to your account's tables. A phone that's been asleep can wake with a sign-in that ran out and no signal yet
   to renew it, which leaves the expired one in use (see supaFetch). So when the account says no, renew it for real and
   ask once more, rather than sending the same dead sign-in again. */
let renewing = null;
const renew = () =>
  (renewing ||= db.auth
    .refreshSession()
    .then(
      r => (!NET.stale && r.data?.session?.access_token) || "",
      () => ""
    )
    .finally(() => (renewing = null)));
async function netAs(url, init = {}, ms) {
  const r = await net(url, init, ms);
  if (r.status !== 401 || !me_()) return r;
  const t = await renew(),
    h = new Headers(init.headers);
  if (!t || h.get("Authorization") === "Bearer " + t) return r;
  h.set("Authorization", "Bearer " + t);
  return net(url, { ...init, headers: h }, ms);
}
/* the sign-in Supabase has stored on this device */
function storedSession() {
  try {
    const k = Object.keys(localStorage).find(x => /^sb-.+-auth-token$/.test(x)),
      s = k && JSON.parse(localStorage.getItem(k));
    return s && s.refresh_token && s.user ? s : null;
  } catch (e) {
    return null;
  }
}
async function supaFetch(input, init = {}) {
  const url = new URL(typeof input === "string" ? input : input.url || input),
    m = (init.method || "GET").toUpperCase();
  if (url.pathname.endsWith("/auth/v1/token") && url.searchParams.get("grant_type") === "refresh_token") {
    /* Sign-ins renew every hour. Offline that can't happen, and the client would hold everything up retrying and then
       report you as signed out. Keep the sign-in you have for a couple of minutes instead; it tries again after that. */
    try {
      const r = await net(url.href, init, 8000);
      if (r.status < 500) NET.stale = false;
      return r;
    } catch (e) {
      const s = storedSession();
      if (!s) throw e;
      NET.stale = true;
      return jsonReply({
        access_token: s.access_token,
        refresh_token: s.refresh_token,
        token_type: "bearer",
        expires_in: 150,
        user: s.user,
      });
    }
  }
  const t = url.pathname.match(/\/rest\/v1\/(\w+)$/)?.[1];
  if (!t) return url.pathname.includes("/rest/") ? netAs(url.href, init, 20000) : net(url.href, init, 20000);
  const who = (url.searchParams.get("user_id") || "").replace(/^eq\./, ""),
    uid = me_();
  if (t === "games" && m !== "GET" && uid) {
    const w = {
        k: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        m,
        q: url.searchParams.toString(),
        b: init.body || "",
        p: new Headers(init.headers).get("Prefer") || "",
      },
      keep = () => dEdit("rows/" + uid, rows => applyWrite(rows, w));
    if (await sendOutbox(init.headers))
      try {
        const r = await netAs(url.href, init);
        if (!(r.status === 401 && NET.stale)) {
          if (r.ok) keep();
          return r;
        }
      } catch (e) {}
    try {
      setOutbox(uid, [...outbox(uid), w]);
    } catch (e) {
      return offlineReply(); // no room to queue it, so say it wasn't saved
    }
    await keep();
    return new Response(null, { status: m === "DELETE" ? 204 : 201 });
  }
  const copy = t === "games" ? "rows/" + who : t === "profiles" || t === "shares" ? t + url.search : "";
  if (m === "GET" && copy && uid) {
    if (t !== "games" || who !== uid || (await sendOutbox(init.headers)))
      try {
        const r = await netAs(url.href, init);
        if (!(r.status === 401 && NET.stale)) {
          const from = +url.searchParams.get("offset") || 0;
          if (r.ok && t !== "games")
            r.clone()
              .json()
              .then(
                x => dPut(copy, x),
                () => {}
              );
          else if (r.ok && !url.searchParams.get("id")) {
            const got = await r.clone().json();
            await dEdit(copy, rows => (from ? rows.concat(got) : got));
          }
          return r;
        }
      } catch (e) {}
    await dQ;
    const kept = await dGet(copy);
    if (!kept) return offlineReply();
    if (t !== "games") return jsonReply(kept);
    const from = +url.searchParams.get("offset") || 0;
    return jsonReply(
      rowsWhere(kept, url.searchParams)
        .sort((a, b) => (a.id < b.id ? -1 : 1))
        .slice(from, from + (+url.searchParams.get("limit") || 1000))
    );
  }
  try {
    return await netAs(url.href, init, 20000);
  } catch (e) {
    return offlineReply();
  }
}
/* Signal's back: renew the sign-in if it was being stretched, then send anything waiting */
async function backOnline() {
  if (!db || !user) return;
  try {
    if (NET.stale) await db.auth.refreshSession();
    if (outbox(user.id).length) await db.from("games").select("id").eq("user_id", user.id).eq("id", "none").limit(1);
  } catch (e) {}
}
window.addEventListener("online", backOnline);
