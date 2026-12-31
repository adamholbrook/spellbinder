/* Spellbinder's service worker: keeps a complete copy of the app so it opens without a connection.
   The list below is written by scripts/stamp.mjs (npm run stamp). Each file is listed with a fingerprint of its contents,
   so a new version is only used once every file has arrived and matches: you never get half of one and half of another. */
const FILES = {"index.html":"bf5aff1f4f27f9f7","update.html":"6f4578d55ff9ad18","styles.css":"53030ff43dd82882","config.js":"da03131ca00f67f5","manifest.webmanifest":"3b3cdd2c8ca8040a","js/00-offline.js":"4741473947fa1f73","js/01-core.js":"d113e067c4ae00db","js/02-card-info.js":"dd8dfa8a03cbed12","js/02-keywords.js":"eae37a6f31eae058","js/03-collection.js":"6b7804f44d9584bd","js/04-card-view.js":"fa42c7a5f4c7b20b","js/05-collection-tools.js":"ecc4b54552106d21","js/06-friends.js":"31d67ec33318c769","js/07-play.js":"7550fe5d6cf1b98d","js/08-builder.js":"46d43922b76c25e0","js/08-commander.js":"3c735d1c74226c45","js/08-decks.js":"bb1c9479e5232b39","js/08-ideas.js":"bdf70a97ab60843e","js/08-synergy.js":"90f0dd9abba6efe8","js/09-goldfish.js":"045d4e15f1cd6098","js/10-bulk-add.js":"1c062eb2ba054c07","js/11-sets.js":"69a74e38465bd451","js/12-packs.js":"a7079bbf4716da28","js/13-badges.js":"cbc4d0a46e18ae96","js/14-since.js":"a8d6a706d080a165","js/15-premade-decks.js":"76b47edee2dc9464","js/16-sync.js":"521711d20f5126ac","js/17-deck-coach.js":"82cc287c395ec235","js/18-app.js":"70f5354a05b8b06f","js/19-startup.js":"782ed4893bf826cf","icons/icon-180.png":"13e1a96983e836c3","icons/icon-192.png":"a4a34628ffa951b6","icons/icon-512.png":"06a26ba48a4beb2f","icons/icon.svg":"5fd080ab103add56","icons/mark.svg":"ec429f8e3683cdfa","icons/maskable-512.png":"0c7d419b17c81769"}; /* stamped */
const VERSION = "ad5997fe39d3816d"; /* stamped */
const SHELL = "spellbinder-app-" + VERSION,
  LIB = "spellbinder-lib",
  PICS = "spellbinder-pics",
  MAX_PICS = 1000;
const here = p => new URL(p, self.registration.scope).href;

async function hash(buf) {
  const d = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(d)]
    .slice(0, 8)
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}
self.addEventListener("install", e =>
  e.waitUntil(
    (async () => {
      const c = await caches.open(SHELL);
      await Promise.all(
        Object.entries(FILES).map(async ([p, h]) => {
          const old = await caches.match(here(p), { ignoreSearch: true }).catch(() => null),
            r = old || (await fetch(here(p) + "?v=" + h, { cache: "no-cache" }));
          if (!r.ok) throw new Error(p + " " + r.status);
          const buf = await r.arrayBuffer();
          if ((await hash(buf)) !== h) {
            if (!old) throw new Error(p + " isn't the expected version yet");
            const again = await fetch(here(p) + "?v=" + h, { cache: "no-cache" }),
              b2 = await again.arrayBuffer();
            if ((await hash(b2)) !== h) throw new Error(p + " isn't the expected version yet");
            return c.put(here(p), new Response(b2, { headers: { "Content-Type": again.headers.get("Content-Type") } }));
          }
          return c.put(here(p), new Response(buf, { headers: { "Content-Type": r.headers.get("Content-Type") } }));
        })
      );
      await outside(await (await c.match(here("index.html"))).text());
    })()
  )
);
/* What index.html loads from elsewhere. The sign-in library is part of the app, so there's no installing without it;
   fonts are nice to have. Fetched now because the first visit's own copies arrived before this worker existed. */
async function outside(html) {
  const lib = await caches.open(LIB),
    get = async u => {
      const hit = await lib.match(u);
      if (hit) return hit;
      const r = await fetch(u, { mode: "cors", credentials: "omit" });
      if (!r.ok) throw new Error(u + " " + r.status);
      await lib.put(u, r.clone());
      return r;
    };
  for (const [, u] of html.matchAll(/<script src="(https:[^"]+)"/g)) await get(u);
  try {
    for (const [, u] of html.matchAll(/<link rel="stylesheet" href="(https:[^"]+)"/g)) {
      const css = await (await get(u)).text(),
        latin = css.split("/*").filter(x => x.startsWith(" latin */"));
      for (const b of latin) for (const [, f] of b.matchAll(/url\((https:[^)]+)\)/g)) await get(f);
    }
  } catch (err) {}
}
self.addEventListener("activate", e =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith("spellbinder-app-") && k !== SHELL) await caches.delete(k);
      await self.clients.claim();
    })()
  )
);
self.addEventListener("message", e => {
  if (e.data === "go") self.skipWaiting();
  if (e.data === "stop") {
    stopping.abort();
    stopping = new AbortController();
  }
});
/* A browser won't swap to a new version until this one has finished every download it's started. On the way to one,
   update.html says "stop", because nobody's waiting for those pictures any more. */
let stopping = new AbortController();

/* things that never change at their address (a pinned library, fonts, card pictures): keep the first copy */
async function keepFirst(req, name, max) {
  const c = await caches.open(name),
    { signal } = stopping,
    hit = await c.match(req.url);
  if (hit) return hit;
  let r;
  try {
    r = await fetch(req.url, { mode: "cors", credentials: "omit", signal });
  } catch (err) {
    if (signal.aborted) throw err;
    return fetch(req); // no permission to read it (or offline): let the page have the plain request
  }
  if (r.ok) {
    const copy = r.clone();
    c.put(req.url, copy)
      .then(async () => {
        if (!max || Math.random() > 0.05) return;
        const ks = await c.keys();
        if (ks.length > max) await Promise.all(ks.slice(0, ks.length - max + 100).map(k => c.delete(k)));
      })
      .catch(() => {});
  }
  return r;
}
async function netFirst(req, name = LIB, max) {
  const c = await caches.open(name);
  try {
    const r = await fetch(req, { signal: stopping.signal });
    if (r.ok)
      c.put(req.url, r.clone())
        .then(async () => {
          const ks = max ? await c.keys() : [];
          if (ks.length > max) await Promise.all(ks.slice(0, ks.length - max).map(k => c.delete(k)));
        })
        .catch(() => {});
    return r;
  } catch (err) {
    const hit = await c.match(req.url);
    if (hit) return hit;
    throw err;
  }
}
self.addEventListener("fetch", e => {
  const req = e.request,
    u = new URL(req.url);
  if (req.method !== "GET") return;
  if (u.origin === location.origin) {
    const root = new URL(self.registration.scope).pathname;
    if (!u.pathname.startsWith(root)) return;
    const p = u.pathname.slice(root.length) || "index.html";
    if (p in FILES)
      return e.respondWith(caches.open(SHELL).then(async c => (await c.match(here(p))) || fetch(req)));
    if (p.startsWith("precons/")) e.respondWith(netFirst(req));
    return;
  }
  if (["cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com"].includes(u.host))
    return e.respondWith(keepFirst(req, LIB));
  /* card details: always the latest when there's a connection, otherwise what you last looked up */
  if (u.host === "api.scryfall.com") return e.respondWith(netFirst(req, "spellbinder-api", 300));
  /* card pictures and symbols; the huge versions used for zooming in aren't kept */
  if (u.host === "svgs.scryfall.io" || (u.host === "cards.scryfall.io" && !/^\/(large|png)\//.test(u.pathname)))
    e.respondWith(keepFirst(req, PICS, MAX_PICS));
});
