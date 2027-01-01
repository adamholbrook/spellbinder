/* Decks: the builder, cards you don't own, list and curve views, sideboard, import, upgrade paths and filling gaps.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* Deck builder: casual decks built only from your own collection, plus "cards worth getting" from Scryfall */
const CNAME = { W: "White", U: "Blue", B: "Black", R: "Red", G: "Green" },
  BASIC = { W: "Plains", U: "Island", B: "Swamp", R: "Mountain", G: "Forest" };
let dkBudget = 5,
  dkUpKeep = null,
  dkImpOpen = false,
  DKART = false /* the deck art picker is open */,
  DKQ = "" /* the Add cards search, kept while you add card after card */,
  ANYC = new Map() /* all-card search results, so redraws don't hit Scryfall again */,
  D = { list: [], loaded: false },
  DK = null,
  dkForm = { cols: [], theme: "", size: 60, play: "bal" },
  WORTH = new Map(),
  zWho = "";
const DKEY = "spellbinder.decks";
/* Decks can hold cards you don't own. They're stored as name + Scryfall id like any other card; their details are
   fetched from Scryfall into DCARD when the deck opens, and "owned / need" is worked out live from your collection. */
const DCARD = new Map();
let DKV = lsGet("spellbinder.deckView") === "curve" ? "curve" : "list",
  DKSORT =
    lsGet("spellbinder.deckSort") === "value" ? "value" : "type" /* list view: grouped by type, or dearest first */,
  DKSEL = "",
  dkFetching = false;
const maxCopies = (d, c) => (c && isBasic(c) ? 99 : d.size === 100 ? 1 : 4);
const cardOf = (o, P) => {
  const x = P.get(fname(o.name));
  return x ? x.it.card : DCARD.get(o.cid) || null;
};
/* Where the builder and "Fill the gaps" may take cards from; any mix, remembered in this browser */
let dkSrc = { own: true, wish: false, any: false };
try {
  const o = JSON.parse(lsGet("spellbinder.dkSrc") || "null");
  if (o && (o.own || o.wish || o.any)) dkSrc = { own: !!o.own, wish: !!o.wish, any: !!o.any };
} catch (e) {}
const wishN = name =>
  wishes()
    .filter(i => fname(i.card.name) === fname(name))
    .reduce((a, i) => a + (+i.qty || 1), 0);
/* cards by name from the chosen sources, with how many copies there are to use: what you own plus what you've asked for */
function sourcePool(src) {
  const m = src.own ? pool() : new Map();
  if (src.wish)
    for (const it of wishes()) {
      const k = fname(it.card.name),
        x = m.get(k),
        n = +it.qty || 1;
      DCARD.set(it.card.id, it.card);
      if (x) {
        x.owned += n;
        x.wished = (x.wished || 0) + n;
      } else m.set(k, { name: it.card.name, it, owned: n, wished: n });
    }
  for (const [k, x] of m) if (notDeck(x.it.card)) m.delete(k);
  return m;
}
const srcOk = () => (dkSrc.own && own().length > 0) || (dkSrc.wish && wishes().length > 0) || dkSrc.any;
const srcToggles = () =>
  `<div class="srcs" role="group" aria-label="Use cards from">${[
    ["own", "My collection"],
    ["wish", `Wishlist (${copies(wishes())})`],
    ["any", "Cards I don't own"],
  ]
    .map(
      ([k, l]) =>
        `<button type="button" class="srcb" data-src="${k}" aria-pressed="${dkSrc[k]}"><span aria-hidden="true">${dkSrc[k] ? "✓" : "+"}</span> ${l}</button>`
    )
    .join("")}</div>`;
const ownedOf = (o, P) => P.get(fname(o.name))?.owned || 0;
function deckNeeds(d, P = pool()) {
  let n = 0,
    w = 0,
    gbpSum = 0,
    unknown = 0;
  for (const o of d.cards) {
    const k = Math.max(0, o.n - ownedOf(o, P));
    if (!k) continue;
    n += k;
    w += Math.min(k, wishN(o.name));
    const c = cardOf(o, P),
      v = c && unit(c, c.finishes?.includes("nonfoil") ? "nonfoil" : (c.finishes || ["nonfoil"])[0])?.v;
    if (v) gbpSum += v * k;
    else unknown += k;
  }
  return { n, w, gbp: gbpSum, unknown };
}
async function fetchDeckCards(d) {
  const P = pool(),
    ids = [
      ...new Set(
        [...d.cards, ...(d.side || [])].filter(o => o.cid && !P.has(fname(o.name)) && !DCARD.has(o.cid)).map(o => o.cid)
      ),
    ];
  if (!ids.length || dkFetching) return;
  dkFetching = true;
  try {
    for (let i = 0; i < ids.length; i += 75) {
      const j = await api("/cards/collection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifiers: ids.slice(i, i + 75).map(id => ({ id })) }),
      });
      for (const c of (j.data || []).map(slim)) DCARD.set(c.id, c);
    }
  } catch (e) {}
  dkFetching = false;
  const want = dkWant;
  dkWant = "";
  if (DK !== d || !$("deckDlg").open) return;
  drawKeep(true);
  if (want && !document.querySelector("dialog:modal:not(#deckDlg)"))
    $("deckView").querySelector(`[data-dz="${want}"]`)?.click();
}
function cleanDeck(d) {
  if (!d || d.kind !== "deck" || !Array.isArray(d.cards)) return null;
  const L = {};
  for (const c of "WUBRG") L[c] = Math.max(0, Math.min(99, parseInt(d.lands?.[c]) || 0));
  return {
    box: !!d.box,
    ...(d.cover ? { cover: String(d.cover).slice(0, 80) } : {}),
    ...(d.blank ? { blank: true } : {}),
    ...(d.auto ? { auto: true } : {}),
    ...(+d.retired > 0 ? { retired: +d.retired } : {}), // when it was retired, if it has been
    ...(d.play in PLAYS && d.play !== "bal" ? { play: d.play } : {}),
    id: String(d.id || "").slice(0, 64),
    kind: "deck",
    name: String(d.name || "Untitled deck").slice(0, 40),
    cols: (d.cols || []).filter(c => CNAME[c]),
    theme: String(d.theme || "").slice(0, 60),
    size: d.size === 40 ? 40 : d.size === 100 ? 100 : 60,
    lands: L,
    updated: +d.updated || 0,
    cards: d.cards
      .slice(0, 110)
      .map(c => ({
        name: String(c.name || "").slice(0, 80),
        cid: String(c.cid || "").slice(0, 64),
        n: Math.max(1, Math.min(99, parseInt(c.n) || 1)),
        why: String(c.why || "").slice(0, 80),
      }))
      .filter(c => c.name),
    side: (Array.isArray(d.side) ? d.side : [])
      .slice(0, 60)
      .map(c => ({
        name: String(c.name || "").slice(0, 80),
        cid: String(c.cid || "").slice(0, 64),
        n: Math.max(1, Math.min(99, parseInt(c.n) || 1)),
      }))
      .filter(c => c.name),
  };
}
async function loadDecks() {
  if (!db || !user) {
    try {
      D.list = (JSON.parse(lsGet(DKEY) || "[]") || []).map(cleanDeck).filter(Boolean);
    } catch (e) {
      D.list = [];
    }
    D.loaded = true;
    return;
  }
  try {
    D.list = (await all("games", "id,data", user.id, "id"))
      .filter(r => r.id.startsWith("deck:"))
      .map(r => cleanDeck(r.data))
      .filter(Boolean);
    D.err = "";
  } catch (e) {
    D.err = /games|schema cache|42P01|PGRST20/.test((e.message || "") + (e.code || "")) ? "setup" : "load";
    D.list = [];
  }
  D.loaded = true;
}
async function saveDeck(d) {
  setTimeout(queueBadges, 50);
  const prev = D.list.find(x => x.id === d.id);
  d.updated = Date.now();
  if (!db || !user) {
    D.list = D.list.filter(x => x.id !== d.id).concat(d);
    lsSet(DKEY, JSON.stringify(D.list));
    keepVersion(prev, d);
    return;
  }
  ok(await db.from("games").upsert({ user_id: user.id, id: d.id, data: d }));
  D.list = D.list.filter(x => x.id !== d.id).concat(d);
  keepVersion(prev, d);
}
async function delDeck(id) {
  dropVersions(id);
  if (!db || !user) {
    D.list = D.list.filter(x => x.id !== id);
    lsSet(DKEY, JSON.stringify(D.list));
    return;
  }
  ok(await db.from("games").delete().eq("user_id", user.id).eq("id", id));
  D.list = D.list.filter(x => x.id !== id);
}
/* your cards grouped by name (printings and finishes pooled), with how many you own */
function pool() {
  const m = new Map();
  for (const it of own()) {
    const k = fname(it.card.name),
      x = m.get(k);
    if (x) {
      x.owned += it.qty;
      if ((calc(it).value || 0) > (calc(x.it).value || 0)) x.it = it;
    } else m.set(k, { name: it.card.name, it, owned: it.qty });
  }
  return m;
}
/* tokens, emblems and the like: worth collecting, but they never go in a deck */
const notDeck = c => /^(Token|Emblem|Card|Dungeon)\b/.test(c.type),
  isLand = c => /\bLand\b/.test(c.type),
  isBasic = c => /\bBasic\b/.test(c.type) && isLand(c);
const fits = (c, cols) => !cols.length || c.colors.every(x => cols.includes(x));
const landFits = (c, cols) => {
  const pm = (c.pm || []).filter(x => x !== "C");
  return isLand(c) && !isBasic(c) && pm.length > 0 && pm.some(x => cols.includes(x)) && pm.every(x => cols.includes(x));
};
const landWhy = c => {
  const pm = (c.pm || []).filter(x => x !== "C");
  return pm.length >= 3
    ? `Tri-land: makes ${pm.map(x => CNAME[x].toLowerCase()).join(", ")}`
    : pm.length === 2
      ? `Dual land: makes ${pm.map(x => CNAME[x].toLowerCase()).join(" or ")}`
      : `Makes ${pm.map(x => CNAME[x].toLowerCase()).join("")} mana`;
};
/* Your decks, Arena-style: each tile shows the deck's key card art, its colour pips and a frame in its colours */
const DCOL = { W: "#e8dcae", U: "#4a8fd6", B: "#9a86b0", R: "#dc5a40", G: "#3f9a5a" };
const artOf = u =>
  typeof u === "string" && u.startsWith("https://cards.scryfall.io/") ? u.replace("/normal/", "/art_crop/") : "";
function deckCover(d, I) {
  const rows = I.rows.filter(r => r.c && r.c.img);
  const mine = d.cover && rows.find(r => fname(r.name) === fname(d.cover));
  if (mine) return mine.c; // the art you chose
  const cmd = rows.find(r => r.o?.why === "Commander" || r.why === "Commander");
  if (cmd) return cmd.c;
  const score = c =>
    (({ mythic: 40, rare: 30, uncommon: 10 })[c.rarity] || 0) + (c.cmc || 0) + (/\bCreature\b/.test(c.type) ? 3 : 0);
  return rows.filter(r => !isLand(r.c)).sort((a, b) => score(b.c) - score(a.c))[0]?.c || rows[0]?.c || null;
}
/* Choose the deck's art: Automatic (commander or standout card) or any card in the deck that has a picture */
function artPicker(d, I) {
  const auto = deckCover({ ...d, cover: "" }, I),
    cur = deckCover(d, I),
    seen = new Set(),
    opts = I.rows.filter(r => r.c && r.c.img && !isBasic(r.c) && !seen.has(fname(r.name)) && seen.add(fname(r.name)));
  const tile = (key, c, label, on) =>
    `<button type="button" class="dap" data-cover="${esc(key)}" aria-pressed="${on}"><span class="dapi">${c && artOf(c.img) ? `<img src="${esc(artOf(c.img))}" alt="" loading="lazy">` : ""}</span><span class="dapn">${esc(label)}</span></button>`;
  return `<div class="dartpick"><p class="meta" style="margin:0 0 8px">Pick the card whose art shows on this deck's tile. Automatic uses the commander, or the deck's standout card.</p><div class="daplist">${tile("", auto, "Automatic" + (auto ? ` (${auto.name.split(" // ")[0]})` : ""), !d.cover)}${opts.map(r => tile(r.name, r.c, r.name.split(" // ")[0], !!d.cover && fname(d.cover) === fname(r.name) && cur === r.c)).join("")}</div></div>`;
}
/* Retired decks: kept with their cards, history and games, but out of the way of the ones you play */
const activeDecks = () => D.list.filter(d => !d.retired),
  retiredDecks = () => D.list.filter(d => d.retired),
  retiredOn = d => new Date(d.retired).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
let dkRetOpen = lsGet("spellbinder.retiredShut") !== "1";
async function setRetired(d, on) {
  const s0 = savedOf(d);
  if (!s0 || !!s0.retired === on) return;
  /* the saved deck changes, not the copy on screen, so edits you haven't saved stay unsaved */
  const c = JSON.parse(JSON.stringify(s0));
  if (on) c.retired = Date.now();
  else delete c.retired;
  await saveDeck(cleanDeck(c));
  if (on) d.retired = c.retired;
  else delete d.retired;
}
const statusSeg = d =>
  `<div class="seg dstatus" role="group" aria-label="Deck status"><button type="button" data-dstat="active" aria-pressed="${!d.retired}">Active</button><button type="button" data-dstat="retired" aria-pressed="${!!d.retired}">Retired</button></div>`;
function deckTile(x, P = pool(), mine = ownByName()) {
  const I = deckInfo(x, P),
    c = deckCover(x, I),
    art = c ? artOf(c.img) : "",
    cols = x.cols.length ? x.cols : [],
    fr = cols.length ? cols.map(k => DCOL[k]) : ["#8d8ca0"],
    m = x.retired ? 0 : deckNeeds(x, P).n, // a retired deck isn't waiting for anything
    worth = deckTotal(I, mine);
  return `<button type="button" class="dcard${x.retired ? " dret" : ""}" data-open="${esc(x.id)}" style="--f1:${fr[0]};--f2:${fr[fr.length - 1]}"><span class="dart">${art ? `<span class="dimg"><img src="${esc(art)}" alt="" loading="lazy"></span>` : ""}${m ? `<span class="dmiss">${m} missing</span>` : ""}<span class="dpips">${cols.map(k => msym(k)).join("") || '<span class="dcless">Colourless</span>'}</span></span><span class="nm">${esc(x.name)}</span><span class="meta">${x.retired ? `Retired ${retiredOn(x)}${G.loaded ? `</span><span class="dwon">${wonHtml(x)}` : ""}` : `${I.total} cards<span class="dcre"> · ${I.types.Creatures} creatures</span> · avg ${I.avg.toFixed(1)}`}</span>${worth == null ? "" : `<span class="dprice">${gbp(worth)}</span>`}</button>`;
}
/* "Your decks" in the order you like, remembered on this device. Every order falls back to the name, so ties stay put. */
const byDeckName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
const colKey = d => {
  const c = [..."WUBRG"].map((k, i) => (d.cols.includes(k) ? i : "")).join("");
  return `${c.length || 9}${c}`; // one colour, then two, and so on, in white-blue-black-red-green order; colourless last
};
const DSORT = {
  recent: ["Last changed", (a, b) => b.updated - a.updated],
  colour: ["Colour", (a, b) => (colKey(a) < colKey(b) ? -1 : colKey(a) > colKey(b) ? 1 : 0)],
  name: ["Name", byDeckName],
  mana: ["Average mana", (a, b, I) => I(a).avg - I(b).avg],
  cards: ["Most cards", (a, b, I) => I(b).total - I(a).total],
  value: ["Most valuable", (a, b, I, V) => V(b) - V(a)],
};
let dkSort = lsGet("spellbinder.deckSort");
if (!Object.hasOwn(DSORT, dkSort)) dkSort = "recent";
function sortDecks(l, P = pool()) {
  const m = new Map(),
    vm = new Map(),
    mine = dkSort === "value" ? ownByName() : null,
    I = d => m.get(d.id) || m.set(d.id, deckInfo(d, P)).get(d.id),
    V = d => vm.get(d.id) ?? vm.set(d.id, deckTotal(I(d), mine) ?? -1).get(d.id);
  return l.slice().sort((a, b) => DSORT[dkSort][1](a, b, I, V) || byDeckName(a, b));
}
/* the tiles for your decks, after "New deck" */
function ownTiles(P = pool(), l = activeDecks()) {
  const mine = ownByName();
  return sortDecks(l, P)
    .map(x => deckTile(x, P, mine))
    .join("");
}
/* Cards in your decks that you don't own have to be looked up before a tile can count them (creatures, mana, value) */
let tilesAsked = false;
function fillTiles() {
  const P = pool(),
    short = D.list.map(d => ({ cards: d.cards.filter(o => !P.has(fname(o.name))) }));
  if (tilesAsked || !short.some(d => d.cards.some(o => !DCARD.has(o.cid)))) return;
  tilesAsked = true;
  needCards(short, () => {
    const box = $("dkNew")?.parentElement;
    if (!DK && box) patch(box, $("dkNew").outerHTML + ownTiles());
    if (!DK && $("dkRetList")) patch($("dkRetList"), ownTiles(pool(), retiredDecks()));
  })
    .catch(() => {}) // offline: they show what they can
    .finally(() => (tilesAsked = false));
}
const msym = c => `<img class="msym" src="https://svgs.scryfall.io/card-symbols/${c}.svg" alt="${CNAME[c]}">`;
function whyOf(c, t) {
  const kws = (c.kw || [])
    .filter(k => kwFor(k))
    .slice(0, 2)
    .join(", ")
    .toLowerCase();
  let say = "";
  for (const k of t ? planOf(t) : []) {
    const h = half(c, k);
    if (!h.m && !h.p) continue;
    if (k[0] === "@") {
      const T = k.slice(1);
      if (h.m && /\bCreature\b/.test(c.type))
        return `${T}${h.p ? ` that helps your ${tribes(T)}` : ""}${(c.roles || []).length && c.job ? " · " + c.job : kws ? " · " + kws : ""}`.slice(
          0,
          80
        );
      say = h.p ? `Helps your ${tribes(T)}` : `Makes ${tribes(T)}`;
    } else if (THEMES[k]) say = THEMES[k].tag[h.p ? 1 : 0];
    else if (k[0] === "~") return `Fits the ${t} theme${kws ? " · " + kws : ""}`;
    if (say) break;
  }
  const what = whatOf(c);
  return say ? (say.length + what.length < 76 ? `${say} · ${what}` : say) : what;
}
/* what a card is for when it isn't there for the theme */
function whatOf(c) {
  const r = c.roles || [];
  /* cards fetched since the classifier was rewritten carry a plain description of what they do */
  if (c.job) {
    if (/\bCreature\b/.test(c.type) && !r.length && !/takes out/.test(c.job))
      return `${c.cmc <= 2 ? "Early creature" : c.cmc >= 5 ? "Big finisher" : "Mid-game creature"}: ${c.job}`;
    return c.job;
  }
  if (r.includes("removal")) return "Removal: deals with their best creature";
  if (r.includes("draw")) return "Card draw: keeps your hand full";
  if (r.includes("ramp")) return "Ramp: gets you more mana sooner";
  if (r.includes("counter")) return "Counterspell: stops their big play";
  if (/\bCreature\b/.test(c.type))
    return c.cmc <= 2
      ? "Cheap creature for the early turns"
      : c.cmc >= 5
        ? "Big finisher"
        : "Solid creature for the middle of the game";
  return "Useful spell in your colours";
}
function deckInfo(d, P = pool()) {
  const rows = d.cards.map(o => {
    const x = P.get(fname(o.name));
    return { ...o, x, c: x ? x.it.card : DCARD.get(o.cid) || null };
  });
  const lrows = rows.filter(r => r.c && isLand(r.c)),
    spells = rows.filter(r => !(r.c && isLand(r.c))).reduce((a, r) => a + r.n, 0),
    lands = Object.values(d.lands).reduce((a, b) => a + b, 0) + lrows.reduce((a, r) => a + r.n, 0),
    curve = [0, 0, 0, 0, 0, 0, 0],
    cc = {},
    types = { Creatures: 0, "Instants & sorceries": 0, Other: 0 };
  let rem = 0,
    draw = 0,
    ramp = 0,
    cmcSum = 0;
  for (const r of rows) {
    if (!r.c || isLand(r.c)) continue;
    const c = r.c;
    curve[Math.min(6, Math.round(c.cmc || 0))] += r.n;
    cmcSum += (c.cmc || 0) * r.n;
    for (const k of c.colors) cc[k] = (cc[k] || 0) + r.n;
    if (/\bCreature\b/.test(c.type)) types.Creatures += r.n;
    else if (/\b(Instant|Sorcery)\b/.test(c.type)) types["Instants & sorceries"] += r.n;
    else types.Other += r.n;
    const ro = c.roles || [];
    if (ro.includes("removal")) rem += r.n;
    if (ro.includes("draw")) draw += r.n;
    if (ro.includes("ramp")) ramp += r.n;
  }
  return {
    rows,
    lrows,
    spells,
    lands,
    total: spells + lands,
    curve,
    cc,
    types,
    rem,
    draw,
    ramp,
    avg: spells ? cmcSum / spells : 0,
  };
}
/* what's short, in words: "On your wishlist · need 2" or "You own 1 · need 2 more, 1 on your wishlist" */
const shortBy = (name, n, owned) => {
  const k = n - owned,
    w = Math.min(k, wishN(name));
  if (!owned && w === k) return `⭐ On your wishlist · need ${k}`;
  return `${owned ? `You own ${owned} · need ${k} more` : `You don't own this yet · need ${k}`}${w ? ` · ⭐ ${w === k ? "" : w + " "}on your wishlist` : ""}`;
};
/* your cards by name, so pricing whole decks goes through the collection once */
function ownByName() {
  const m = new Map();
  for (const i of own()) {
    const k = fname(i.card.name);
    if (m.has(k)) m.get(k).push(i);
    else m.set(k, [i]);
  }
  return m;
}
/* a whole deck, basic lands not counted; null until there's a price for something in it */
function deckTotal(I, mine) {
  const l = I.rows.map(r => deckWorth(r.name, r.n, r.c, mine).sum).filter(v => v != null);
  return l.length ? l.reduce((a, v) => a + v, 0) : null;
}
/* What a card in a deck is worth. `best` is its most valuable copy, `sum` all n of them: the copies you own at their own
   prices (finish and condition included), then today's regular price for any you'd still need. */
function deckWorth(name, n, c, mine = ownByName()) {
  const vals = (mine.get(fname(name)) || [])
    .flatMap(i => Array(Math.min(n, +i.qty || 1)).fill(eachOf(i, calc(i))))
    .sort((a, b) => (b ?? -1) - (a ?? -1))
    .slice(0, n);
  const mkt = c ? (unit(c, c.finishes?.includes("nonfoil") ? "nonfoil" : c.finishes?.[0])?.v ?? null) : null;
  while (vals.length < n) vals.push(mkt);
  const known = vals.filter(v => v != null);
  return {
    n,
    best: known.length ? Math.max(...known) : null,
    sum: known.length ? known.reduce((a, v) => a + v, 0) : null,
  };
}
const valTxt = w => `<b>${gbp(w.best)}</b>${w.n > 1 && w.sum != null ? `<span>all ${w.n}: ${gbp(w.sum)}</span>` : ""}`;
const dRow = (r, ctl, k) => {
  const c = r.c;
  return `<div class="drow${!r.x || r.n > r.x.owned ? " warn need" : ""}${r.val ? " hasval" : ""}">${c && c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<button type="button" class="t" data-dz="${k}"><b>${esc(r.name)}</b><span class="why">${dots(`${!r.x && !r.n ? "Not in your collection" : r.n > (r.x?.owned || 0) ? shortBy(r.name, r.n, r.x?.owned || 0) : esc(r.why || "")}${c ? `${!r.x || r.n > r.x.owned || r.why ? " · " : ""}${+c.cmc || 0} mana` : ""}`)}</span></button>${r.val ? `<span class="dval">${valTxt(r.val)}</span>` : ""}${ctl}</div>`;
};
/* On a phone a deck is three tabs (its cards, its numbers, how to improve it) under a banner, and your decks come before
   the builder. Everything is still drawn each time; the stylesheet shows the part you're on (see data-dtab). */
let DKT = "cards",
  dkWant = "", // a card tapped before its details had arrived: opened as soon as they do
  DKNEW = false; // the "New deck" screen is open
const dkScroll = {};
function deckTab(t) {
  const v = $("deckView"),
    bar = v.querySelector(".dtabs");
  if (!bar || t === DKT) return;
  const top = bar.previousElementSibling
      ? bar.previousElementSibling.offsetTop + bar.previousElementSibling.offsetHeight
      : 0,
    stuck = v.scrollTop > top;
  dkScroll[DKT] = v.scrollTop;
  DKT = v.dataset.dtab = t;
  for (const b of bar.children) b.setAttribute("aria-pressed", b.dataset.dtab === t);
  if (dkScroll[t] != null)
    v.scrollTop = dkScroll[t]; // each tab remembers where you were
  else if (stuck) v.scrollTop = top;
}
function deckTop(d, I, { saved, ch, worth }) {
  const c = deckCover(d, I),
    art = c ? artOf(c.img) : "",
    fr = d.cols.length ? d.cols.map(k => DCOL[k]) : ["#8d8ca0"],
    tab = (t, l) => `<button type="button" data-dtab="${t}" aria-pressed="${DKT === t}">${l}</button>`;
  return `<div class="dban" style="--f1:${fr[0]};--f2:${fr[fr.length - 1]}">${art ? `<img class="dbimg" src="${esc(art)}" alt="">` : ""}
      <input id="dkName" maxlength="40" value="${esc(d.name)}" aria-label="Deck name">
      <p class="dbmeta"><span class="dbpips">${d.cols.map(k => msym(k)).join("")}</span><span>${I.total}${I.total !== d.size ? ` of ${d.size}` : ""} cards${worth ? ` · ${gbp(worth)}` : ""}<span id="dkState">${saved ? (ch ? " · unsaved changes" : " · saved") : " · not saved yet"}</span></span></p>
      <div class="row"><button type="button" id="dkFish">🐟 Goldfish</button><button type="button" id="dkMore" popovertarget="dkMenu" aria-label="More for this deck">•••</button></div>
      <div id="dkMenu" class="dmenu" popover>${saved ? `<div class="dstat"><span class="meta">Status</span>${statusSeg(d)}</div>` : ""}<button type="button" data-artpick="1">🖼 ${DKART ? "Close deck art" : "Deck art"}</button>${saved ? `<button type="button" data-hist="1">🕘 ${DKHIST ? "Close history" : "History"}</button><button type="button" id="dkDel" class="down">Delete</button>` : ""}</div></div>
    ${DKART ? artPicker(d, I) : ""}${DKHIST ? `<div class="dartpick" id="dkHist">${histHtml(d)}</div>` : ""}
    <div class="dtabs seg" role="group" aria-label="Parts of this deck">${tab("cards", "Cards")}${tab("stats", "Stats")}${d.retired ? "" : tab("improve", "Improve")}</div>`;
}
/* the Stats tab's extras: what's in it, what it's worth, how likely you are to cast things on time, and how it's done */
function deckNumbers(d, I, dear, NE) {
  const asks = I.total >= d.size ? colourAsks(d, I) : [];
  return `<div class="dnums dt-stats"><div><div class="meta">Cards</div><p>${I.total} cards: ${I.spells} spells + ${I.lands} lands${I.total !== d.size ? ` (aim for ${d.size})` : ""}${NE.n ? ` · ${I.total - NE.n} owned${NE.w ? ` · ⭐ ${NE.w} on your wishlist` : ""}` : ""}</p></div>
    ${
      dear.length
        ? `<div><div class="meta">Most valuable</div><table>${dear
            .slice(0, 5)
            .map(r => `<tr><td>${esc(r.name.split(" // ")[0])}</td><td>${gbp(r.val.best)}</td></tr>`)
            .join(
              ""
            )}<tr class="tot"><td>Whole deck <span class="meta">(basic lands not counted)</span></td><td>${gbp(dear.reduce((a, r) => a + r.val.sum, 0))}</td></tr></table></div>`
        : ""
    }
    ${asks.length ? `<div><div class="meta">Casting your cards on time</div><table>${asks.map(w => `<tr><td>${msym(w.k)} ${esc(w.name.split(" // ")[0])} <span class="meta">on turn ${w.need}</span></td><td>${pct(w.p)}</td></tr>`).join("")}</table><p class="meta">The hardest card to cast in each colour, if you've drawn enough lands. 85% or more is comfortable.</p></div>` : ""}
    <div><div class="meta">Your record</div><div id="dkRec">${recordHtml(d)}</div></div></div>`;
}
/* Save gets a strip of its own under the deck, only while there's something to save */
function saveBar(d, saved, ch) {
  const bar = $("dkBar");
  bar.classList.toggle("on", !!d && isPhone() && (!saved || ch));
  bar.innerHTML =
    !d || !isPhone()
      ? ""
      : saved
        ? `<button type="button" id="dkReset"${ch ? "" : " disabled"}>Reset</button><button type="button" class="primary" id="dkSave"${ch ? "" : " disabled"}>Save changes</button>`
        : `<button type="button" class="primary" id="dkSave">Save deck</button>`;
}
const recordHtml = d => {
  if (!savedOf(d)) return "<p>Save the deck, then log games with it to see how it does.</p>";
  if (!G.loaded) return '<p class="meta">Loading…</p>';
  const r = deckRecord(d);
  return `<p>${r.n ? esc(recordTip(r, 0)) : "No games logged with this deck yet."}</p>`;
};
function drawDeck() {
  const v = $("deckView"),
    d = DK;
  if (!d && DKPAGE) return drawDeckPage();
  delete v.dataset.page;
  const ph = isPhone();
  $("dkTitle").textContent = d ? "Deck" : "Decks";
  $("deckDlg").classList.toggle("indeck", !!d);
  v.classList.toggle("isret", !!d?.retired);
  if (!d) saveBar();
  $("dkBack").hidden = !d; // the way back to all your decks sits in the header, above the title
  $("dkBack").dataset.arm = "";
  $("dkBack").textContent = backTo();
  if (!d) {
    v.dataset.deck = ""; // reopening a deck starts fresh: picker shut, search empty
    DKART = false;
    /* a phone shows your decks, and the builder when you ask for a new one (or have none yet) */
    const P = pool(), // count the collection once, not once per deck
      act = activeDecks(),
      old = retiredDecks();
    const making = ph && D.loaded && (DKNEW || !act.length);
    v.dataset.home = !ph ? "" : !D.loaded ? "decks" : !act.length ? "first" : DKNEW ? "new" : "decks";
    if (ph && DKNEW && making && act.length) {
      $("dkTitle").textContent = "New deck";
      $("dkBack").hidden = false;
      $("dkBack").onclick = () => {
        DKNEW = false;
        drawDeck();
      };
    }
    v.innerHTML = `<div class="dmake">${waysHtml()}<div class="dbuild"><h3 style="margin:0;font-family:var(--disp)">Build a deck</h3>
      <label>What do you want to play?<input id="dkTheme" maxlength="120" value="${esc(dkForm.theme)}" placeholder="${ph ? "a black vampire deck…" : "a black vampire deck, lifelink, fast red goblins, something around a favourite card…"}" autocomplete="off" enterkeyhint="go"></label>
      <p class="asksays" id="dkSays" aria-live="polite" hidden></p>
      <div><div class="meta" style="margin-bottom:6px">Colours (leave all off and it picks your best)</div><div class="pips">${"WUBRG"
        .split("")
        .map(
          c =>
            `<button type="button" class="pip ${c}" data-pc="${c}" aria-pressed="${dkForm.cols.includes(c)}" title="${CNAME[c]}">${c}</button>`
        )
        .join("")}</div></div>
      <div><div class="meta" style="margin-bottom:6px">How do you want to play?</div>${playsHtml(dkForm.play, "play")}</div>
      <div class="row"><select id="dkSize" style="width:auto" aria-label="Deck size"><option value="60"${dkForm.size === 60 ? " selected" : ""}>60 cards (normal)</option><option value="40"${dkForm.size === 40 ? " selected" : ""}>40 cards (quick games)</option><option value="100"${dkForm.size === 100 ? " selected" : ""}>Commander (100 cards)</option></select></div>
      <div><div class="meta" style="margin-bottom:6px">Use cards from (any mix)</div>${srcToggles()}</div>
      <div class="row"><button type="button" class="primary" id="dkGo"${srcOk() ? "" : " disabled"}>Build deck</button></div>
      <p class="meta" style="margin:0">Say it however you like, or leave it blank for your strongest deck. It looks for cards that work together, then adds removal, card draw and a sensible spread of costs, never more copies than you own or want. Cards you don't own only fill what's left, cheapest first. Anything you'd need to get is greyed out, and wishlist cards are marked ⭐. Basic lands are added for you. Kitchen-table rules: no format checks, though a Commander deck sticks to its commander's colours.</p></div>
      <div class="dbuild dblank"><div><h3 style="margin:0;font-family:var(--disp)">Start from scratch</h3><p class="meta" style="margin:4px 0 0">An empty deck you fill yourself, from your collection or any card. Colours picked above narrow the suggestions; leave them off and it follows whatever you add.</p></div><button type="button" id="dkBlank">Start a blank deck</button></div>
      <details class="dimport"${dkImpOpen ? " open" : ""}><summary>Type in a deck you've built, or import one</summary>
        <p class="meta">Type one card per line, like <b>4 Lightning Bolt</b> (add a set and number for an exact printing: <b>1 Swamp (dmu) 269</b>). Or paste an export: Archidekt and Moxfield (Export → Text) or Arena (Export). A "Sideboard" line, or an Archidekt sideboard or maybeboard, becomes the deck's sideboard.</p>
        <label>Deck name (optional)<input id="dkImpName" maxlength="40" placeholder="Blank = commander's name"></label>
        <textarea id="dkImpText" rows="8" aria-label="Deck list" placeholder="4 Lightning Bolt&#10;2 Serra Angel&#10;1 Sol Ring (cmm) 400&#10;10 Mountain&#10;…"></textarea>
        <label style="display:flex;gap:8px;align-items:baseline;margin:8px 0"><input type="checkbox" id="dkImpMine" style="width:auto"><span>These are my cards: add them to my collection too <span class="meta">(only copies you don't already have; basic lands are left out)</span></span></label>
        <div class="row"><button type="button" class="primary" id="dkImpGo">Import deck</button><span class="meta" id="dkImpMsg"></span></div></details></div>
      <div class="dmine">${ph && !making ? waysHtml(true) : ""}
      ${D.err === "setup" ? '<p class="meta">Saving decks to your account needs games.sql (the same one as the game log).</p>' : ""}
      <div class="dmhead"><h3 style="font-family:var(--disp);margin:0">Your decks</h3>${
        D.loaded && Math.max(act.length, old.length) > 1
          ? `<label class="meta">Order by <select id="dkSort">${Object.entries(DSORT)
              .map(([k, [t]]) => `<option value="${k}"${k === dkSort ? " selected" : ""}>${t}</option>`)
              .join("")}</select></label>`
          : ""
      }</div>${
        !D.loaded
          ? '<p class="meta">Loading…</p>'
          : act.length
            ? `<div class="dlist"><button type="button" class="dcard dnew" id="dkNew"><span class="dart"><span class="plus" aria-hidden="true">+</span></span><span class="nm">New deck</span><span class="meta">${ph ? "Built for you, or from scratch" : "Start from scratch"}</span></button>${ownTiles(P)}</div>`
            : `<div class="dlist"><button type="button" class="dcard dnew" id="dkNew"><span class="dart"><span class="plus" aria-hidden="true">+</span></span><span class="nm">New deck</span><span class="meta">Start from scratch</span></button></div><p class="meta">${old.length ? "No decks in play at the moment." : "No saved decks yet."}</p>`
      }${
        D.loaded && old.length
          ? `<details class="dretired" id="dkRet"${dkRetOpen ? " open" : ""}><summary>Retired decks <span class="meta">(${old.length})</span></summary><p class="meta">Out of play, but kept with their history and every game they played.</p><div class="dlist" id="dkRetList">${ownTiles(P, old)}</div></details>`
          : ""
      }<div id="dkFriends"></div></div>`;
    drawFriendDecks();
    if (D.loaded) fillTiles();
    if (old.length && !G.loaded)
      gamesIn()
        .then(() => !DK && $("dkRetList") && patch($("dkRetList"), ownTiles(pool(), retiredDecks())))
        .catch(() => {}); // no games to go on: the tiles just don't say how they did
    v.querySelectorAll("[data-pc]").forEach(
      b =>
        (b.onclick = () => {
          const c = b.dataset.pc;
          dkForm.cols = dkForm.cols.includes(c) ? dkForm.cols.filter(x => x !== c) : [...dkForm.cols, c];
          b.setAttribute("aria-pressed", dkForm.cols.includes(c));
          drawSays();
        })
    );
    v.querySelector(".dimport").ontoggle = e => (dkImpOpen = e.target.open);
    $("dkImpGo").onclick = async () => {
      const b = $("dkImpGo"),
        t = $("dkImpText").value;
      if (!t.trim()) {
        $("dkImpMsg").textContent = "Paste a decklist first.";
        return;
      }
      b.disabled = true;
      $("dkImpMsg").textContent = "Looking up cards…";
      try {
        const r = await importDeck(t, $("dkImpName").value);
        flag("deckimp");
        const added = $("dkImpMine").checked ? addDeckToCollection(r.d) : 0;
        DK = r.d;
        DK.dirty = true;
        DKSEL = "";
        dkImpOpen = false;
        drawDeck();
        v.scrollTop = 0;
        toast(
          `Imported ${r.total} cards${r.side ? ` and ${r.side} in the sideboard` : ""}${added ? `, and added ${plural(added, "card")} you didn't have yet to your collection` : ""}${r.bad.length ? `. Couldn't find ${r.bad.length}: ${r.bad.slice(0, 3).join(", ")}${r.bad.length > 3 ? "…" : ""}` : ""}. Save the deck to keep it.`
        );
      } catch (x) {
        b.disabled = false;
        $("dkImpMsg").textContent = x.message || "Couldn't import that list.";
      }
    };
    if ($("dkRet"))
      $("dkRet").ontoggle = e => {
        dkRetOpen = e.target.open;
        lsSet("spellbinder.retiredShut", dkRetOpen ? "" : "1");
      };
    if ($("dkSort"))
      $("dkSort").onchange = e => {
        dkSort = e.target.value;
        lsSet("spellbinder.deckSort", dkSort);
        const tiles = new Map([...v.querySelectorAll(".dmine .dcard[data-open]")].map(b => [b.dataset.open, b]));
        for (const d of sortDecks(D.list)) if (tiles.has(d.id)) tiles.get(d.id).parentElement.append(tiles.get(d.id)); // moved, not redrawn
      };
    $("dkTheme").oninput = heardAsk;
    $("dkTheme").onkeydown = e => {
      if (e.key !== "Enter" || e.isComposing) return;
      e.preventDefault();
      if (!$("dkGo").disabled) $("dkGo").click();
    };
    $("dkSize").onchange = e => {
      dkForm.size = +e.target.value;
      drawSays();
    };
    drawSays();
    if ($("dkNew"))
      $("dkNew").onclick = () => {
        if (!ph || !act.length) return $("dkBlank").click();
        DKNEW = true;
        drawDeck();
        v.scrollTop = 0;
      };
    $("dkBlank").onclick = () => {
      DK = {
        id: "deck:" + uid(),
        kind: "deck",
        name: "New deck",
        cols: dkForm.cols.slice(),
        theme: readAsk(dkForm.theme).theme,
        size: dkForm.size,
        play: dkForm.play,
        lands: { W: 0, U: 0, B: 0, R: 0, G: 0 },
        cards: [],
        side: [],
        updated: 0,
        blank: true,
        auto: !dkForm.cols.length,
      };
      DK.dirty = true;
      DKSEL = "";
      DKQ = "";
      drawDeck();
      v.scrollTop = 0;
      $("dkFind")?.focus();
    };
    $("dkGo").onclick = async e => {
      const b = e.currentTarget;
      if (!dkForm.cols.length && ![...sourcePool(dkSrc).values(), ...pool().values()].some(x => !isLand(x.it.card)))
        return toast("Pick a colour or two first, so there's something to go on.");
      if (dkForm.size === 100 && !(dkSrc.own || dkSrc.wish))
        return toast("A Commander deck starts from your cards or your wishlist, so turn one of those on.");
      b.disabled = true;
      const nd = dkForm.size === 100 ? askCmd(dkForm, dkSrc) : buildAsk(dkForm, dkSrc);
      if (!nd) return; // off to choose a commander
      nd.dirty = true;
      if (dkSrc.any) {
        b.textContent = "Building…";
        try {
          await fillAny(nd);
        } catch (x) {
          toast(`${offline() ? "You're offline" : "Couldn't reach Scryfall"}, so cards you don't own were left out.`);
        }
        if (DK || !$("deckDlg").open || !b.isConnected) return; // moved on while it was looking
      }
      DK = nd;
      DKSEL = "";
      drawDeck();
      v.scrollTop = 0;
    };
    return;
  }
  DKNEW = false;
  for (const i of wishes()) if (!DCARD.has(i.card.id)) DCARD.set(i.card.id, i.card);
  if (d.auto) {
    /* a blank deck with no colours picked takes its colours from the cards you add */
    const P0 = pool(),
      cs = new Set();
    for (const o of d.cards) {
      const c = P0.get(fname(o.name))?.it.card || DCARD.get(o.cid);
      if (c && !isLand(c)) c.colors.forEach(x => cs.add(x));
    }
    d.cols = "WUBRG".split("").filter(x => cs.has(x));
  }
  /* saved before colour identity was kept: its commander's colours put right, here and in the last save, so it isn't a change */
  const lc = leadCols(d);
  if (lc && lc.join() !== colSort(d.cols).join()) {
    d.cols = lc;
    if (savedOf(d)) savedOf(d).cols = lc.slice();
  }
  const I = deckInfo(d),
    mx = Math.max(1, ...I.curve),
    saved = D.list.some(x => x.id === d.id),
    ch = saved && unsaved(d),
    P = pool(),
    NE = deckNeeds(d);
  const lrow = r => {
      const k = "d:" + d.cards.findIndex(c => c.name === r.name);
      if (DKSWAP && !(r.c && isLand(r.c)) && r.why !== "Commander") return swapRow(d, r, k);
      return dRow(
        r,
        `<span class="qc"><button type="button" data-dq="${esc(r.name)}" data-d="-1" aria-label="One fewer">−</button><span>${r.n}</span><button type="button" data-dq="${esc(r.name)}" data-d="1" aria-label="One more"${r.n < maxCopies(d, r.c) ? "" : " disabled"}>+</button><button type="button" class="tos" data-dside="${esc(r.name)}" title="Move one copy to the sideboard (it stays in the deck list)" aria-label="Move one ${esc(r.name)} to the sideboard">Sideboard</button></span>`,
        k
      );
    },
    sec = (title, rows) =>
      rows.length
        ? `<div class="dsec"><h3>${title} <span class="meta">(${rows.reduce((a, r) => a + r.n, 0)})</span></h3>${rows.map(lrow).join("")}</div>`
        : "";
  const mine = ownByName();
  I.rows.forEach(r => (r.val = deckWorth(r.name, r.n, r.c, mine)));
  const byVal = I.rows.slice().sort((a, b) => (b.val.best ?? -1) - (a.val.best ?? -1) || a.name.localeCompare(b.name)),
    dear = byVal.filter(r => r.val.best != null),
    worthTxt = `<p>Deck value <b>${gbp(dear.reduce((a, r) => a + r.val.sum, 0))}</b>${dear.length ? ` · most valuable: <b>${esc(dear[0].name.split(" // ")[0])}</b>` : ""} <span class="meta">(basic lands not counted)</span></p>`,
    worthBar = I.rows.length
      ? `<div class="dworthbar">${worthTxt}<div class="seg" role="group" aria-label="Sort the list"><button type="button" data-dsort="type" aria-pressed="${DKSORT === "type"}">By type</button><button type="button" data-dsort="value" aria-pressed="${DKSORT === "value"}">By value</button></div></div>`
      : "";
  const rest = d.size === 100 ? I.rows.filter(r => r.why !== "Commander") : I.rows, // the commander has a place of its own
    cre = rest.filter(r => r.c && /\bCreature\b/.test(r.c.type) && !isLand(r.c)),
    sp = rest.filter(r => !(r.c && (/\bCreature\b/.test(r.c.type) || isLand(r.c))));
  const inDeck = new Set(d.cards.map(c => fname(c.name))),
    spare = [...P.values()]
      .filter(
        x =>
          !inDeck.has(fname(x.name)) &&
          (d.auto // colours follow the cards, so a search can still turn up another colour to add
            ? !isBasic(x.it.card)
            : goesIn(x.it.card, d))
      )
      .sort(
        (a, b) =>
          themeHit(b.it.card, d.theme) - themeHit(a.it.card, d.theme) ||
          (b.it.card.roles || []).length - (a.it.card.roles || []).length
      );
  /* outside the deck's colours: never suggested, and listed last when you search. Nothing is until it has a colour */
  const offCol = c =>
      d.size === 100 && (d.cols.length || leadersOf(d).length)
        ? !within(c, d.cols)
        : d.cols.length > 0 &&
          (isLand(c) ? (c.pm || []).some(k => k !== "C" && !d.cols.includes(k)) : !fits(c, d.cols)),
    offLabel = `<div class="meta offcol">Not in this deck's colours</div>`,
    /* rows for the cards that fit, then the label, then the rest */
    inThenOut = (l, card, row) => {
      const out = l.filter(x => offCol(card(x)));
      return [...l.filter(x => !offCol(card(x))).map(row), ...(out.length ? [offLabel, ...out.map(row)] : [])];
    },
    colFirst = (l, card) => l.slice().sort((a, b) => offCol(card(a)) - offCol(card(b)));
  const same = v.dataset.deck === d.id; // redrawing the deck already on screen
  if (v.dataset.deck !== d.id) {
    DKQ = ""; // a different deck starts with an empty search
    DKART = false;
    DKHIST = false;
    DKSWAP = "";
    if (DKUNDO?.id !== d.id) DKUNDO = null;
    HV = null;
    DKT = "cards";
    for (const k in dkScroll) delete dkScroll[k];
  }
  if (d.retired && DKT === "improve") DKT = "cards"; // nothing to improve
  v.dataset.dtab = DKT;
  const addSec = `<div class="dsec dadd dt-cards"><h3>Add cards <span class="meta enterhint">Enter adds the top one</span></h3><input id="dkFind" type="search" value="${esc(DKQ)}" placeholder="${d.cards.length ? "Your cards, or any card (3+ letters)" : "Any card: name or type, like angel"}" aria-label="Search cards to add"><div class="dpick" id="dkPick" data-own></div><div class="dpick" id="dkAny" data-own></div></div>`;
  v.dataset.deck = d.id;
  dkSig = ownSig();
  const html = `${
    ph
      ? deckTop(d, I, { saved, ch, worth: dear.reduce((a, r) => a + r.val.sum, 0) })
      : `<div class="dhead"><input id="dkName" maxlength="40" value="${esc(d.name)}" aria-label="Deck name">${saved ? `<button type="button" id="dkReset" title="Undo every change since the last save"${ch ? "" : " disabled"}>Reset</button><button type="button" class="primary" id="dkSave"${ch ? "" : " disabled"}>Save changes</button><button type="button" id="dkDel">Delete</button>` : `<button type="button" class="primary" id="dkSave">Save deck</button>`}</div>
    <div class="dbar"><p class="meta" style="margin:0">${I.total} cards: ${I.spells} spells + ${I.lands} lands${I.total !== d.size ? ` (aim for ${d.size})` : ""}${NE.n ? ` · ${I.total - NE.n} owned${NE.w ? ` · ⭐ ${NE.w} on your wishlist` : ""}` : ""}<span id="dkState">${saved ? (ch ? " · unsaved changes" : " · saved") : " · not saved yet"}</span></p>
      <span class="row">${saved ? statusSeg(d) : ""}<button type="button" data-artpick="1" aria-expanded="${DKART}">🖼 Deck art</button>${saved ? `<button type="button" data-hist="1" aria-expanded="${DKHIST}">🕘 History</button>` : ""}<button type="button" id="dkFish" title="Shuffle and draw a sample opening hand">🐟 Goldfish</button><div class="seg" id="dkView" role="group" aria-label="Deck view"><button type="button" data-dview="list" aria-pressed="${DKV === "list"}">List</button><button type="button" data-dview="curve" aria-pressed="${DKV === "curve"}">Curve</button></div></span></div>
    ${DKART ? artPicker(d, I) : ""}${DKHIST ? `<div class="dartpick" id="dkHist">${histHtml(d)}</div>` : ""}`
  }
    ${d.retired ? `<div class="dretnote"><span>📦 <b>Retired ${retiredOn(d)}.</b> <span id="dkWon">${wonHtml(d)}</span></span><button type="button" data-dstat="active">Bring it back</button></div>` : ""}
    ${NE.n && !d.retired ? `<div class="dneed dt-cards"><span>${NE.n} card${NE.n === 1 ? "" : "s"} missing${NE.gbp ? ` · about ${gbp(NE.gbp)} to finish` : ""}${NE.w ? ` · ⭐ ${NE.w === NE.n ? "all" : NE.w} on your wishlist` : ""}</span>${NE.w < NE.n ? `<button type="button" class="primary" data-wishall="1">Add ${NE.w ? "the rest" : "missing"} to wishlist</button>` : ""}</div>` : ""}
    ${cmdHtml(d, I)}
    ${I.total < d.size && !d.retired && (d.size !== 100 || leadersOf(d).length) ? `<div class="dfill dt-cards"><span>${d.size - I.total} short of ${d.size}. Fill the gaps from:</span>${srcToggles()}<button type="button" class="primary" data-fill="1"${srcOk() ? "" : " disabled"}>Fill the gaps</button></div>` : ""}
    ${d.blank ? addSec : ""}
    ${ph ? `<div class="dtool dt-cards"><div class="seg" id="dkView" role="group" aria-label="Deck view"><button type="button" data-dview="list" aria-pressed="${DKV === "list"}">List</button><button type="button" data-dview="curve" aria-pressed="${DKV === "curve"}">Curve</button></div>${d.blank || d.retired ? "" : '<button type="button" data-addgo="1">+ Add cards</button>'}</div>` : ""}
    <div class="dstats"><div><div class="meta">Mana curve</div><div class="curve">${I.curve.map((k, i) => `<div><span>${k || ""}</span><i style="height:${(k / mx) * 70}px"></i>${i === 6 ? "6+" : i}</div>`).join("")}</div></div>
      <div><div class="meta">Makeup</div><table style="width:100%;font-size:14px">${Object.entries(I.types)
        .filter(([, k]) => k)
        .map(([t, k]) => `<tr><td>${t}</td><td style="text-align:right">${k}</td></tr>`)
        .join(
          ""
        )}<tr><td>Removal</td><td style="text-align:right">${I.rem}</td></tr><tr><td>Card draw</td><td style="text-align:right">${I.draw}</td></tr><tr><td>Ramp</td><td style="text-align:right">${I.ramp}</td></tr><tr><td>Average mana value</td><td style="text-align:right">${I.avg.toFixed(1)}</td></tr></table></div>
      <div class="dtips"><div class="meta">${d.retired ? "How it did" : "Tips"}</div><div id="dkTips">${d.retired ? recordHtml(d) : tipsHtml(d, I)}</div></div></div>
    ${strengthHtml(d, I)}
    ${ph ? deckNumbers(d, I, dear, NE) : ""}
    ${d.retired ? "" : adjustHtml(d, I)}
    <div class="dlistpart dt-cards">${
      DKV === "curve" && !DKSWAP
        ? `${!ph && I.rows.length ? `<div class="dworthbar">${worthTxt}</div>` : ""}${curveView(d, I, P)}` // a phone has it in the banner
        : `${worthBar}${DKSORT === "value" ? sec("Cards by value", byVal) : `${sec("Creatures", cre)}${sec("Spells", sp)}`}
    <div class="dsec dlands"><h3>${DKSORT === "value" ? "Basic lands" : "Lands"} <span class="meta">(${DKSORT === "value" ? Object.values(d.lands).reduce((a, b) => a + b, 0) : I.lands})</span></h3>${DKSORT === "value" ? "" : I.lrows.map(lrow).join("")}${"WUBRG"
      .split("")
      .filter(c => d.cols.includes(c) || d.lands[c])
      .map(
        c =>
          `<div class="drow"><span class="lsym ${c}">${msym(c)}</span><span class="t"><b>${BASIC[c]}</b><span class="why">${dots(`Basic land for ${CNAME[c].toLowerCase()} mana`)}</span></span><span class="qc"><button type="button" data-dl="${c}" data-d="-1" aria-label="One fewer">−</button><span>${d.lands[c]}</span><button type="button" data-dl="${c}" data-d="1" aria-label="One more">+</button></span></div>`
      )
      .join("")}</div>`
    }
    ${sideHtml(d, P)}</div>
    <div class="dsec dup dt-improve"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">Upgrade paths</h3><label class="meta">Budget <select id="dkBudget" style="width:auto">${[2, 5, 10, 20].map(b => `<option value="${b}"${b === dkBudget ? " selected" : ""}>£${b}</option>`).join("")}</select></label></div>
      <p class="meta">Specific swaps that make this deck better: the weakest card out, a better one in, and why. Tap either card to read it. Cards you already own are free upgrades, so they come first.</p><div id="dkUp" data-own><p class="meta">Working out swaps…</p></div></div>
    ${d.blank ? "" : addSec}
    <div class="dsec dt-improve"><h3>Cards worth getting</h3><p class="meta">Popular cards for this deck that you don't own yet, cheapest first. Tap one to read it, or add it to your wishlist.</p><div id="dkWorth" data-own><p class="meta">Looking on Scryfall…</p></div></div>
    ${d.cols.length > 1 ? `<div class="dsec dt-improve"><h3>Lands worth getting</h3><p class="meta">Dual${d.cols.length > 2 ? " and tri" : ""}-lands that make your deck's colours, so you draw the right mana more often.</p><div id="dkLands" data-own><p class="meta">Looking on Scryfall…</p></div></div>` : ""}`;
  if (same) patch(v, html);
  else v.innerHTML = html;
  saveBar(d, saved, ch);
  /* how many different printings you own of a card, so "you own 5" can say "across 3 printings" */
  const prints = name =>
    new Set(
      own()
        .filter(i => fname(i.card.name) === fname(name))
        .map(i => i.card.id)
    ).size;
  const ownTxt = (name, n) => {
    const k = prints(name);
    return `you own ${n}${k > 1 ? ` across ${k} printings` : ""}`;
  };
  const pick = () => {
    const q = $("dkFind").value.trim().toLowerCase(),
      hit = x => !q || (x.name + " " + x.it.card.type).toLowerCase().includes(q),
      l = (q ? colFirst(spare.filter(hit), x => x.it.card) : spare.filter(x => !offCol(x.it.card))).slice(
        0,
        q ? 30 : 8
      ),
      /* cards already in the deck still show when you search, so you can add another copy from here */
      have = q
        ? d.cards
            .map((o, i) => ({ o, i, x: P.get(fname(o.name)) }))
            .filter(r => r.x && hit(r.x))
            .slice(0, 10)
        : [];
    const rowsHtml = [
      ...have.map(({ o, i, x }) =>
        dRow(
          {
            name: x.name,
            x,
            c: x.it.card,
            n: 0,
            why: `in this deck ×${o.n} · ${ownTxt(x.name, x.owned)}`,
          },
          `<button type="button" data-dq="${esc(o.name)}" data-d="1"${o.n < maxCopies(d, x.it.card) ? "" : " disabled"}>Add another</button>`,
          "d:" + i
        )
      ),
      ...inThenOut(
        l,
        x => x.it.card,
        x =>
          dRow(
            {
              name: x.name,
              x,
              c: x.it.card,
              n: 0,
              why:
                (isLand(x.it.card) ? landWhy(x.it.card) : whyOf(x.it.card, d.theme)) + ` · ${ownTxt(x.name, x.owned)}`,
            },
            `<button type="button" data-da="${esc(x.name)}">Add</button>`,
            "p:" + spare.indexOf(x)
          )
      ),
    ];
    const wl = colFirst(
      [...sourcePool({ wish: true }).values()].filter(x => {
        const c = x.it.card;
        return (
          !inDeck.has(fname(x.name)) && !P.has(fname(x.name)) && hit(x) && (q || !offCol(c)) && (d.auto || goesIn(c, d))
        );
      }),
      x => x.it.card
    ).slice(0, q ? 20 : 5);
    if (wl.length)
      rowsHtml.push(
        `<div class="meta" style="margin:10px 0 4px">⭐ On your wishlist</div>` +
          inThenOut(
            wl,
            x => x.it.card,
            ({ it: { card: c }, owned }) => {
              const why = isLand(c) ? landWhy(c) : whyOf(c, d.theme);
              return `<div class="drow need">${c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<span class="t"><b>${esc(c.name)}</b><span class="why">${dots(`${esc(why)} · you want ${owned} · ${gbp(unit(c, c.finishes.includes("nonfoil") ? "nonfoil" : c.finishes[0])?.v)}`)}</span></span><button type="button" data-sadd="${esc(c.id)}" aria-label="Add ${esc(c.name)} from your wishlist">Add</button></div>`;
            }
          ).join("")
      );
    patch($("dkPick"), rowsHtml.length ? rowsHtml.join("") : '<p class="meta">Nothing else in these colours.</p>');
  };
  let anyT;
  const anyFind = () => {
    clearTimeout(anyT);
    const q = $("dkFind").value.trim(),
      box = $("dkAny");
    if (q.length < 3) {
      box.innerHTML = "";
      return;
    }
    const path = "/cards/search?order=edhrec&unique=cards&q=" + encodeURIComponent(`${q} game:paper`);
    const show = j => {
      const ownd = new Set(S.items.map(i => fname(i.card.name))), // owned or wishlisted: both are listed above already
        inD = new Set(d.cards.map(c => fname(c.name))),
        l = colFirst(
          (j.data || []).map(slim).filter(c => !ownd.has(fname(c.name)) && !inD.has(fname(c.name))),
          c => c
        ).slice(0, 12);
      l.forEach(c => DCARD.set(c.id, c));
      patch(
        box,
        l.length
          ? `<div class="meta" style="margin:10px 0 4px">Not in your collection</div>` +
              inThenOut(
                l,
                c => c,
                c =>
                  `<div class="drow need">${c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<span class="t"><b>${esc(c.name)}</b><span class="why">${dots(`${esc(c.type)} · ${gbp(unit(c, c.finishes.includes("nonfoil") ? "nonfoil" : c.finishes[0])?.v)}`)}</span></span><button type="button" data-sadd="${esc(c.id)}">Add</button></div>`
              ).join("")
          : ""
      );
    };
    /* Already searched (the usual case when the deck redraws after a tap): draw it now, so the page is its full height
       before the scroll position is put back. Waiting would leave the page short and the view would jump down. */
    if (ANYC.has(path)) return show(ANYC.get(path));
    box.innerHTML = '<p class="meta">Searching all cards…</p>';
    anyT = setTimeout(async () => {
      try {
        if (!ANYC.has(path)) ANYC.set(path, await api(path));
        if ($("dkFind")?.value.trim() !== q) return;
        show(ANYC.get(path));
      } catch (e) {
        if ($("dkAny"))
          box.innerHTML = `<p class="meta">${offline() ? needNet("Searching for cards you don't own") : "No other cards match."}</p>`;
      }
    }, 400);
  };
  pick();
  $("dkFind").oninput = () => {
    DKQ = $("dkFind").value;
    pick();
    anyFind();
  };
  if (DKQ.trim().length >= 3) anyFind();
  D.spare = spare;
  $("dkName").oninput = e => {
    d.name = e.target.value.trim().slice(0, 40) || "Untitled deck";
    autosave();
  };
  $("dkBack").onclick = e => {
    const b = e.currentTarget;
    if (unsaved(d) && b.dataset.arm !== "1") {
      b.dataset.arm = "1";
      b.textContent = "Discard changes?";
      setTimeout(() => {
        if (!b.isConnected) return;
        b.dataset.arm = "";
        b.textContent = backTo();
      }, 3000);
      return;
    }
    DK = null;
    drawDeck();
    if (DKPAGE === "ideas") $("deckView").scrollTop = (dkForm.size === 100 ? LEADS : IDEAS)?.y || 0; // where you were in the list
  };
  if ($("dkReset"))
    $("dkReset").onclick = () => {
      const s0 = savedOf(d);
      if (!s0) return;
      DK = JSON.parse(JSON.stringify(s0));
      DKSEL = "";
      drawKeep(true);
      toast("Back to how it was last saved");
    };
  $("dkFish").onclick = () => openFish(d);
  if ($("dkSave"))
    $("dkSave").onclick = async () => {
      try {
        d.name = $("dkName").value.trim() || d.name;
        await saveDeck(cleanDeck(d));
        DK = JSON.parse(JSON.stringify(D.list.find(x => x.id === d.id))); // keep editing a copy
        toast("Deck saved");
        pop("Saved");
        drawDeck();
        if (DKHIST) loadHist(DK);
      } catch (x) {
        toast(x.message || "Couldn't save the deck.");
      }
    };
  if ($("dkDel"))
    $("dkDel").onclick = async e => {
      const b = e.target;
      if (b.dataset.arm !== "1") {
        b.dataset.arm = "1";
        b.textContent = "Tap again to delete";
        setTimeout(() => {
          b.dataset.arm = "";
          b.textContent = "Delete";
        }, 3000);
        return;
      }
      try {
        await delDeck(d.id);
        DK = null;
        toast("Deck deleted");
        drawDeck();
      } catch (x) {
        toast(x.message || "Couldn't delete.");
      }
    };
  $("dkBudget").onchange = e => {
    dkBudget = +e.target.value;
    loadUpgrades(d);
  };
  fetchDeckCards(d);
  coach(d);
  loadWorth(d).finally(() => loadUpgrades(d));
}
/* Sideboard: substitutions kept with the deck but not counted in it */
function sideHtml(d, P) {
  const side = d.side || [];
  if (!side.length) return "";
  const n = side.reduce((a, c) => a + c.n, 0);
  return `<div class="dsec dside"><h3>Sideboard <span class="meta">(${n})</span></h3><p class="meta" style="margin-top:0">Substitutions you can swap in. They don't count towards the ${d.size}.</p>${side
    .map((o, k) => {
      const x = P.get(fname(o.name)),
        c = cardOf(o, P),
        own_ = x ? x.owned : 0;
      return dRow(
        {
          name: o.name,
          x,
          c,
          n: o.n,
          why: own_ ? `You own ${own_}` : "You don't own this yet",
          val: deckWorth(o.name, o.n, c),
        },
        `<span class="qc"><button type="button" data-dsrm="${esc(o.name)}" aria-label="One fewer">−</button><span>${o.n}</span><button type="button" data-dmain="${esc(o.name)}">Swap in</button></span>`,
        "s:" + k
      ).replace('class="drow warn need', own_ ? 'class="drow' : 'class="drow need');
    })
    .join("")}</div>`;
}
/* Curve view (like MTG Arena): columns by mana value on desktop, rows that scroll sideways on phones (same markup,
   CSS switches the layout). Tap a card to select it: − / + and Open appear on it (desktop) or in a panel (phone). */
function curveView(d, I, P) {
  const bin = c => (c ? Math.max(1, Math.min(6, Math.round(c.cmc || 0))) : 1),
    cols = [[], [], [], [], [], [], []],
    lands = [];
  d.cards.forEach((o, k) => {
    const c = cardOf(o, P),
      row = { o, k, c, own: ownedOf(o, P) };
    if (c && isLand(c)) lands.push(row);
    else cols[bin(c)].push(row);
  });
  for (const l of cols) l.sort((a, b) => (a.c?.cmc || 0) - (b.c?.cmc || 0) || a.o.name.localeCompare(b.o.name));
  const card = r => {
    const need = Math.max(0, r.o.n - r.own),
      sel = DKSEL === r.o.name;
    return `<div class="cv${need ? " miss" : ""}${sel ? " sel" : ""}" data-cv="${esc(r.o.name)}" role="button" tabindex="0" aria-label="${esc(r.o.name)}, ${r.o.n} in deck${need ? `, need ${need}` : ""}">${r.c && r.c.img ? `<img src="${esc(r.c.img)}" alt="" loading="lazy">` : `<span class="cvph">${esc(r.o.name)}</span>`}
      <span class="cvn">×${r.o.n}</span>${need ? `<span class="cvneed">${wishN(r.o.name) >= need ? "⭐ " : ""}Need ${need}</span>` : ""}${sel ? `<span class="cvpm"><button type="button" data-dq="${esc(r.o.name)}" data-d="-1" aria-label="One fewer">−</button><button type="button" data-dq="${esc(r.o.name)}" data-d="1" aria-label="One more"${r.o.n < maxCopies(d, r.c) ? "" : " disabled"}>+</button><button type="button" data-dz="d:${r.k}">Open</button><button type="button" data-dside="${esc(r.o.name)}" title="Move one copy to the sideboard" aria-label="Move one ${esc(r.o.name)} to the sideboard">Sideboard</button></span>` : ""}</div>`;
  };
  const basic = c => {
    const sel = DKSEL === "basic:" + c;
    return `<div class="cv basic L${c}${sel ? " sel" : ""}" data-cv="basic:${c}" role="button" tabindex="0" aria-label="${BASIC[c]}, ${d.lands[c]} in deck"><span class="cvph">${msym(c)}<b>${BASIC[c]}</b></span><span class="cvn">×${d.lands[c]}</span>
      ${sel ? `<span class="cvpm"><button type="button" data-dl="${c}" data-d="-1" aria-label="One fewer">−</button><button type="button" data-dl="${c}" data-d="1" aria-label="One more">+</button></span>` : ""}</div>`;
  };
  const basics = "WUBRG".split("").filter(c => d.cols.includes(c) || d.lands[c]),
    labels = ["", "0–1", "2", "3", "4", "5", "6+"];
  const colHtml = [1, 2, 3, 4, 5, 6]
    .map(i => {
      const n = cols[i].reduce((a, r) => a + r.o.n, 0);
      return `<div class="cvcol"><div class="cvh"><b>${labels[i]}</b> <span>mana · ${n}</span></div><div class="cvstack">${cols[i].map(card).join("") || '<span class="cvempty">–</span>'}</div></div>`;
    })
    .join("");
  const landHtml = `<div class="cvcol lands"><div class="cvh"><b>Lands</b> <span>· ${I.lands}</span></div><div class="cvstack">${lands.map(card).join("")}${basics.map(basic).join("")}</div></div>`;
  let sheet = "";
  if (DKSEL) {
    const isB = DKSEL.startsWith("basic:"),
      c0 = isB ? DKSEL.slice(6) : "",
      o = isB ? null : d.cards.find(x => x.name === DKSEL);
    if (isB)
      sheet = `<div class="cvsheet"><span class="lsym ${c0}">${msym(c0)}</span><div class="t"><b>${BASIC[c0]}</b><span class="meta">${d.lands[c0]} in deck · basic land</span></div><span class="qc"><button type="button" data-dl="${c0}" data-d="-1" aria-label="One fewer">−</button><span>${d.lands[c0]}</span><button type="button" data-dl="${c0}" data-d="1" aria-label="One more">+</button></span></div>`;
    else if (o) {
      const c = cardOf(o, P),
        own_ = ownedOf(o, P);
      sheet = `<div class="cvsheet">${c && c.img ? `<img src="${esc(c.img)}" alt="">` : ""}<div class="t"><b>${esc(o.name)}</b><span class="meta">${o.n} in deck · you own ${own_}${o.n > own_ ? ` · need ${o.n - own_}${wishN(o.name) ? " · ⭐ on your wishlist" : ""}` : ""}</span></div><span class="qc"><button type="button" data-dq="${esc(o.name)}" data-d="-1" aria-label="One fewer">−</button><span>${o.n}</span><button type="button" data-dq="${esc(o.name)}" data-d="1" aria-label="One more"${o.n < maxCopies(d, c) ? "" : " disabled"}>+</button></span><button type="button" data-dz="d:${d.cards.indexOf(o)}">Open</button><button type="button" data-dside="${esc(o.name)}" aria-label="Move one ${esc(o.name)} to the sideboard">Sideboard</button></div>`;
    }
  }
  sheet = sheet.replace(
    /<\/div>$/,
    '<button type="button" class="cvx" data-cvx="1" aria-label="Done with this card">✕</button></div>'
  );
  return `<div class="dsec"><div class="cvwrap">${colHtml}${landHtml}</div>${sheet}<p class="meta">Tap a card to change how many copies are in the deck. Greyed cards are ones you don't own enough of; ⭐ means it's on your wishlist.</p></div>`;
}
/* Import a deck pasted from Archidekt, Moxfield, Arena or MTGO into Decks (not your collection). Sideboard / maybeboard
   cards become the deck's sideboard; basic lands become land counts; cards you don't own show greyed as usual. */
async function importDeck(text, name) {
  const rows = parseList(text);
  if (!rows.length)
    throw new Error('Couldn\'t find any cards in that list. Paste one card per line, like "1x Sol Ring (cmm) 400".');
  let res = await lookupIdents(rows.map(r => ({ name: r.name, set: r.set, num: r.num })));
  const miss = res.map((r, i) => (r.card ? null : i)).filter(i => i != null);
  if (miss.length) {
    const again = await lookupIdents(miss.map(i => ({ name: rows[i].name })));
    miss.forEach((i, k) => {
      if (again[k].card) res[i].card = again[k].card;
    });
  }
  const d = {
      id: "deck:" + uid(),
      kind: "deck",
      name: "",
      cols: [],
      theme: "",
      size: 60,
      lands: { W: 0, U: 0, B: 0, R: 0, G: 0 },
      cards: [],
      side: [],
      updated: 0,
    },
    cols = new Set(),
    bad = [];
  let cmdr = null;
  rows.forEach((r, i) => {
    const c = res[i].card;
    if (!c) {
      bad.push(r.name);
      return;
    }
    DCARD.set(c.id, c);
    const into = r.board === "s" ? d.side : d.cards;
    if (r.board !== "s" && isBasic(c)) {
      const k = Object.keys(BASIC).find(x => BASIC[x] === c.name.split(" // ")[0].replace(/^Snow-Covered /, ""));
      if (k) {
        d.lands[k] += r.n;
        return;
      }
    }
    const ex = into.find(x => fname(x.name) === fname(c.name));
    if (ex) ex.n += r.n;
    else
      into.push(
        r.board === "s"
          ? { name: c.name, cid: c.id, n: r.n }
          : { name: c.name, cid: c.id, n: r.n, why: r.board === "c" ? "Commander" : "" }
      );
    if (r.board === "c" && !cmdr) cmdr = c;
    if (r.board !== "s" && !isLand(c)) c.colors.forEach(x => cols.add(x));
  });
  const total = d.cards.reduce((a, c) => a + c.n, 0) + Object.values(d.lands).reduce((a, b) => a + b, 0);
  d.size = cmdr || total >= 90 ? 100 : total >= 50 ? 60 : 40;
  d.cols = cmdr ? leadCols(d, new Map()) || [...ciOf(cmdr)] : "WUBRG".split("").filter(x => cols.has(x));
  d.name = (name || "").trim().slice(0, 40) || (cmdr ? cmdr.name.split(" // ")[0] : "") || "Imported deck";
  return { d, bad, total, side: d.side.reduce((a, c) => a + c.n, 0) };
}
/* "These are my cards": a deck you've built from real cards also goes into your collection. Only the shortfall is added
   (copies beyond what you already own, matched by name), so typing a deck whose cards are partly logged never doubles up. */
function addDeckToCollection(d) {
  const P = pool(),
    want = new Map();
  for (const o of [...d.cards, ...(d.side || [])]) {
    const c = DCARD.get(o.cid);
    if (!c || isBasic(c)) continue;
    const k = fname(c.name);
    want.set(k, { c, n: (want.get(k)?.n || 0) + o.n });
  }
  let n = 0;
  for (const [k, w] of want) {
    const need = w.n - (P.get(k)?.owned || 0);
    if (need <= 0) continue;
    addCopies(w.c, w.c.finishes.includes("nonfoil") ? "nonfoil" : w.c.finishes[0], need, n);
    n += need;
  }
  if (n) {
    if (!S.updated) S.updated = Date.now();
    changed();
  }
  return n;
}
/* Upgrade paths: rank the deck's cards by how much they do (theme, removal / draw / ramp, sensible cost), then pair the
   weakest with cards that fill what the deck lacks. Owned cards cost nothing; the rest stay within the budget. */
function cardWorth(c, d) {
  if (!c) return 0;
  const r = c.roles || [],
    t = d.theme;
  let s = 0;
  if (themeHit(c, t)) s += 5;
  if (r.includes("removal")) s += 3;
  if (r.includes("draw")) s += 1.6;
  if (r.includes("ramp")) s += 1.2;
  if (r.includes("counter")) s += 0.8;
  if (/\bCreature\b/.test(c.type)) s += 1;
  s += { mythic: 0.7, rare: 0.5, uncommon: 0.25 }[c.rarity] || 0;
  if ((c.cmc || 0) > 4) s -= ((c.cmc || 0) - 4) * 0.7;
  if ((c.cmc || 0) <= 2 && /\bCreature\b/.test(c.type)) s += 0.4;
  return s;
}
/* Why a card is the one to cut: what it actually does, then what counts against it here */
function weakWhy(c, d) {
  const r = c.roles || [],
    why = [];
  if (d.theme && !themeHit(c, d.theme)) why.push(`not part of the ${d.theme} plan`);
  if ((c.cmc || 0) >= 5) why.push(`costs ${c.cmc}, slow for this deck`);
  const what = c.job || (r.length ? "" : "doesn't remove, draw or ramp");
  return [what, ...why].filter(Boolean).join(" · ") || "one of the weakest cards here";
}
async function loadUpgrades(d) {
  const box = $("dkUp");
  if (!box) return;
  const P = pool(),
    I = deckInfo(d),
    inD = new Set(d.cards.map(o => fname(o.name)));
  const weak = d.cards
    .map(o => ({ o, c: cardOf(o, P) }))
    .filter(x => x.c && !isLand(x.c) && x.o.why !== "Commander")
    .map(x => ({ ...x, w: cardWorth(x.c, d) }))
    .sort((a, b) => a.w - b.w);
  const needRem = I.rem < ({ 40: 3, 60: 5, 100: 8 }[d.size] || 5),
    needEarly = I.curve[1] + I.curve[2] < ({ 40: 6, 60: 10, 100: 12 }[d.size] || 10),
    price = c => unit(c, (c.finishes || ["nonfoil"]).includes("nonfoil") ? "nonfoil" : c.finishes[0])?.v;
  const ownC = [...P.values()]
    .filter(x => !inD.has(fname(x.name)) && !isLand(x.it.card) && goesIn(x.it.card, d))
    .map(x => ({ c: x.it.card, own: true, w: cardWorth(x.it.card, d) }));
  /* reuse the searches "Cards worth getting" already made (cached), plus at most one more for cheap early plays,
     so upgrades never queue up Scryfall calls in front of things you click */
  const ci = (d.cols.join("") || "c").toLowerCase(),
    base = `id<=${ci} -t:land game:paper usd<=4 ${d.size === 100 ? "f:commander " : ""}`,
    t = planQuery(planOf(d.theme));
  let web = [];
  try {
    const qs = [
      t ? base + `(${t})` : needRem ? base + "otag:removal" : base + "t:creature",
      needEarly ? base + "t:creature cmc<=2" : "",
    ].filter(Boolean);
    for (const q of qs) {
      const { list } = await sfList([q]);
      web.push(...list);
    }
  } catch (e) {}
  if (DK !== d || !$("dkUp")) return;
  const ownd = new Set(own().map(i => fname(i.card.name)));
  const cand = [
    ...ownC,
    ...web
      .filter(c => !inD.has(fname(c.name)) && !ownd.has(fname(c.name)) && goesIn(c, d))
      .map(c => ({ c, own: false, w: cardWorth(c, d) })),
  ];
  const seen = new Set(),
    uniq = cand.filter(x => !seen.has(fname(x.c.name)) && seen.add(fname(x.c.name)));
  /* what the deck needs most decides what goes in first */
  const need = x => {
    const r = x.c.roles || [];
    return (
      (needRem && r.includes("removal") ? 3 : 0) +
      (needEarly && (x.c.cmc || 0) <= 2 && /\bCreature\b/.test(x.c.type) ? 2 : 0) +
      (themeHit(x.c, d.theme) ? 1.5 : 0)
    );
  };
  uniq.sort((a, b) => b.own - a.own || need(b) + b.w - (need(a) + a.w) || (price(a.c) ?? 99) - (price(b.c) ?? 99));
  const swaps = [],
    used = new Set();
  let spent = 0;
  for (const x of uniq) {
    if (swaps.length >= 6) break;
    const p = x.own ? 0 : price(x.c);
    if (p == null || spent + p > dkBudget) continue;
    const out = weak.find(y => !used.has(y.o.name) && y.w < x.w + need(x) - 0.3);
    if (!out) break;
    used.add(out.o.name);
    spent += p;
    swaps.push({ out, inC: x.c, own: x.own, p });
  }
  dkUpKeep = swaps;
  const remAim = { 40: "3–5", 60: "5–8", 100: "8–12" }[d.size] || "5–8",
    lead = [
      needRem
        ? `this deck has ${I.rem} removal spell${I.rem === 1 ? "" : "s"} (aim for ${remAim}), so most swaps bring removal in`
        : "",
      needEarly ? `it's light on cheap early plays, so some swaps bring those in` : "",
    ].filter(Boolean);
  patch(
    box,
    swaps.length
      ? `${lead.length ? `<p class="upwhy"><b>Why these swaps:</b> ${lead.join("; ")}. The card going out is the one doing least for the deck.</p>` : ""}<div class="uplist">${swaps
          .map(
            (
              s,
              k
            ) => `<div class="upr"><button type="button" class="upo" data-upv="${k}:o" aria-label="Read ${esc(s.out.o.name)} (out)">${s.out.c.img ? `<img src="${esc(s.out.c.img)}" alt="">` : ""}<span><span class="meta">Out</span><b>${esc(s.out.o.name)}</b><span class="meta">${dots(esc(weakWhy(s.out.c, d)))}</span></span></button><span class="uparrow" aria-hidden="true">→</span>
      <button type="button" class="upi" data-upv="${k}:i" aria-label="Read ${esc(s.inC.name)} (in)">${s.inC.img ? `<img src="${esc(s.inC.img)}" alt="">` : ""}<span><span class="meta">In · ${s.own ? "you own it" : gbp(s.p)}</span><b>${esc(s.inC.name)}</b><span class="meta">${dots(`${esc(whyOf(s.inC, d.theme))}${s.inC.cmc != null ? ` · ${s.inC.cmc} mana` : ""}`)}</span></span></button>
      <button type="button" class="primary" data-upgo="${k}">Swap</button></div>`
          )
          .join(
            ""
          )}</div><p class="meta">${swaps.length} swap${swaps.length === 1 ? "" : "s"} for ${spent ? gbp(spent) : "nothing (all from your collection)"}.</p>`
      : `<p class="meta">${offline() ? needNet("Finding cards to swap in") + "</p>" : `No clear upgrades within £${dkBudget}. ${dkBudget < 20 ? "Try a bigger budget, or " : ""}it may already be in good shape.</p>`}`
  );
}
/* Fill a short deck: from your collection and/or wishlist (the builder's scoring), or from cheap cards you don't own (popular first, cheapest wins) */
function fillFrom(d, src) {
  const I = deckInfo(d);
  let need = d.size - I.total;
  if (need <= 0) return 0;
  const per = maxCopies(d, null),
    inD = new Set(d.cards.map(c => fname(c.name)));
  const plan = planOf(d.theme),
    cand = [...sourcePool(src).values()]
      .filter(x => !inD.has(fname(x.name)) && !isLand(x.it.card) && goesIn(x.it.card, d))
      .map(x => [x, fitVal(sizeUp(x, plan))])
      .sort((a, b) => b[1] - a[1])
      .map(([x]) => x);
  let added = 0;
  for (const x of cand) {
    if (need <= 0) break;
    const k = Math.min(per, x.owned, need);
    d.cards.push({ name: x.name, cid: x.it.card.id, n: k, why: whyOf(x.it.card, d.theme) });
    need -= k;
    added += k;
  }
  return added;
}
async function fillAny(d) {
  const I = deckInfo(d);
  let need = d.size - I.total;
  if (need <= 0) return 0;
  const ci = (d.cols.join("") || "c").toLowerCase(),
    t = planQuery(planOf(d.theme));
  const base = `id<=${ci} -t:land game:paper usd<=1 ${d.size === 100 ? "f:commander " : ""}`;
  let { list } = await sfList(t ? [base + `(${t})`, base + "t:creature"] : [base + "t:creature", base]);
  /* a hundred different cards needs more than one search's worth, and a Commander deck wants mana and cards above all */
  if (d.size === 100 && need > 12)
    for (const q of ["otag:ramp", "otag:draw", "otag:removal"]) list = list.concat((await sfList([base + q])).list);
  const seen = new Set(),
    inD = new Set(d.cards.map(c => fname(c.name))),
    ownd = new Set(own().map(i => fname(i.card.name)));
  const per = d.size === 100 ? 1 : 2,
    price = c => unit(c, "nonfoil")?.v ?? 99,
    cand = list
      .filter(
        c =>
          !inD.has(fname(c.name)) &&
          !ownd.has(fname(c.name)) &&
          goesIn(c, d) &&
          !seen.has(fname(c.name)) &&
          seen.add(fname(c.name))
      )
      .slice(0, Math.max(30, need + 10))
      .sort((a, b) => price(a) - price(b));
  let added = 0;
  for (const c of cand) {
    if (need <= 0) break;
    const k = Math.min(per, need);
    DCARD.set(c.id, c);
    d.cards.push({ name: c.name, cid: c.id, n: k, why: whyOf(c, d.theme) });
    need -= k;
    added += k;
  }
  return added;
}
/* Saved decks change only when you press Save changes. Edits work on a copy; Reset goes back to the last save. */
const deckSig = d => {
  const c = cleanDeck(d);
  if (c) delete c.updated;
  return JSON.stringify(c);
};
const savedOf = d => d && D.list.find(x => x.id === d.id);
const unsaved = d => {
  const s0 = savedOf(d);
  return !!s0 && deckSig(d) !== deckSig(s0);
};
function autosave() {
  const d = DK;
  if (!d || !savedOf(d)) return;
  const ch = unsaved(d);
  if ($("dkSave")) $("dkSave").disabled = !ch;
  if ($("dkReset")) $("dkReset").disabled = !ch;
  $("dkBar").classList.toggle("on", ch && isPhone());
  if ($("dkState")) $("dkState").textContent = ch ? " · unsaved changes" : " · saved";
}
$("deckView").addEventListener("keydown", e => {
  const cv = e.target.closest?.("[data-cv]");
  if (cv && (e.key === "Enter" || e.key === " ") && e.target === cv) {
    e.preventDefault();
    cv.click();
  }
});
/* Adding card after card: once one is in, go back to the search box with the text selected, so the next name types straight
   over it and "Add another" is still there. On a touch screen only if the keyboard was already up, so it never pops open. */
let findHadFocus = false;
$("deckView").addEventListener("click", () => (findHadFocus = document.activeElement?.id === "dkFind"), true);
$("deckView").addEventListener("keydown", e => {
  if (e.key !== "Enter" || e.target.id !== "dkFind" || e.isComposing || !e.target.value.trim()) return;
  e.preventDefault();
  $("deckView").querySelector("#dkPick [data-da], #dkPick [data-dq], #dkPick [data-sadd], #dkAny [data-sadd]")?.click();
});
$("deckView").addEventListener("click", async e => {
  const b = e.target.closest("button");
  if (!b) {
    const cv = e.target.closest("[data-cv]");
    if (cv && DK) {
      DKSEL = DKSEL === cv.dataset.cv ? "" : cv.dataset.cv;
      drawKeep(true);
    }
    return;
  }
  const d = DK,
    ds = b.dataset;
  if (ds.dtab) return deckTab(ds.dtab);
  if (deckHelp(b, ds, d)) return;
  if (b.closest("#dkMenu") && b.id !== "dkDel") $("dkMenu").hidePopover();
  if (ds.addgo) {
    $("deckView").querySelector(".dadd").scrollIntoView({ block: "start" });
    return $("dkFind").focus({ preventScroll: true });
  }
  if (ds.cvx) {
    DKSEL = "";
    return drawKeep(true);
  }
  if (ds.src) {
    dkSrc[ds.src] = !dkSrc[ds.src];
    lsSet("spellbinder.dkSrc", JSON.stringify(dkSrc));
    const row = b.closest(".srcs"),
      box = row.closest(".dbuild, .dfill");
    row.outerHTML = srcToggles();
    box.querySelector("#dkGo, [data-fill]").disabled = !srcOk();
    box.querySelector(`[data-src="${ds.src}"]`).focus();
    return;
  }
  if (ds.dstat && d) {
    const on = ds.dstat === "retired";
    if (!!d.retired === on) return;
    try {
      await setRetired(d, on);
      if (DK !== d) return;
      drawKeep(true);
      toast(on ? `${d.name} is retired. Find it under Retired decks.` : `${d.name} is back in play`);
    } catch (x) {
      toast(x.message || "Couldn't change that just now.");
    }
    return;
  }
  if (ds.artpick) {
    DKART = !DKART;
    drawKeep(true);
    return;
  }
  if (ds.cover != null) {
    if (ds.cover) d.cover = ds.cover;
    else delete d.cover; // back to the automatic pick
    drawKeep(); // part of the deck: Save changes keeps it, Reset undoes it
    return;
  }
  if (ds.dsort) {
    DKSORT = ds.dsort;
    lsSet("spellbinder.deckSort", DKSORT);
    drawKeep();
    $("deckView").querySelector(`[data-dsort="${DKSORT}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (ds.dview) {
    DKV = ds.dview;
    lsSet("spellbinder.deckView", DKV);
    DKSEL = "";
    drawKeep(true);
    return;
  }
  if (ds.open) {
    DK = JSON.parse(JSON.stringify(D.list.find(x => x.id === ds.open)));
    drawDeck();
    $("deckView").scrollTop = 0;
    return;
  }
  if (!d) return;
  if (ds.dq) {
    const c = d.cards.find(x => x.name === ds.dq);
    if (!c) return;
    if (+ds.d > 0 && c.n >= maxCopies(d, cardOf(c, pool()))) return;
    c.n += +ds.d;
    if (c.n <= 0) {
      d.cards = d.cards.filter(x => x !== c);
      if (DKSEL === c.name) DKSEL = "";
    }
    drawKeep();
  } else if (ds.upv) {
    /* either side of a suggested swap opens the card, so you can judge it yourself */
    const [k, side] = ds.upv.split(":"),
      sw = (dkUpKeep || [])[+k];
    if (sw) {
      const c = side === "i" ? sw.inC : sw.out.c;
      openEdit(pool().get(fname(c.name))?.it || { card: c }); // your own copy if you have one
    }
  } else if (ds.upgo != null) {
    const s = (dkUpKeep || [])[+ds.upgo];
    if (!s) return;
    const o = d.cards.find(x => x.name === s.out.o.name);
    if (!o) return;
    o.n--;
    if (o.n <= 0) d.cards = d.cards.filter(x => x !== o);
    DCARD.set(s.inC.id, s.inC);
    const ex = d.cards.find(x => fname(x.name) === fname(s.inC.name));
    if (ex) ex.n++;
    else d.cards.push({ name: s.inC.name, cid: s.inC.id, n: 1, why: whyOf(s.inC, d.theme) });
    flag("upgrade");
    toast(`Swapped ${s.out.o.name} for ${s.inC.name}${s.own ? "" : ". It's greyed until you own it"}`);
    drawKeep();
  } else if (ds.dside) {
    const c = d.cards.find(x => x.name === ds.dside);
    if (!c) return;
    d.side = d.side || [];
    const sd = d.side.find(x => fname(x.name) === fname(c.name));
    if (sd) sd.n++;
    else d.side.push({ name: c.name, cid: c.cid, n: 1 });
    c.n--;
    if (c.n <= 0) {
      d.cards = d.cards.filter(x => x !== c);
      if (DKSEL === c.name) DKSEL = "";
    }
    drawKeep();
  } else if (ds.dmain || ds.dsrm) {
    const sd = (d.side || []).find(x => x.name === (ds.dmain || ds.dsrm));
    if (!sd) return;
    if (ds.dmain) {
      const c = d.cards.find(x => fname(x.name) === fname(sd.name));
      if (c) c.n++;
      else d.cards.push({ name: sd.name, cid: sd.cid, n: 1, why: "" });
    }
    sd.n--;
    if (sd.n <= 0) d.side = d.side.filter(x => x !== sd);
    drawKeep();
  } else if (ds.sadd || ds.wadd) {
    const c = ds.sadd ? DCARD.get(ds.sadd) : WORTH.get(ds.waddk)?.find(x => x.id === ds.wadd);
    if (!c || d.cards.some(o => fname(o.name) === fname(c.name))) return;
    DCARD.set(c.id, c);
    const lnd = isLand(c);
    d.cards.push({ name: c.name, cid: c.id, n: 1, why: lnd ? landWhy(c) : whyOf(c, d.theme) });
    if (lnd) {
      const k = d.cols.slice().sort((a, b) => d.lands[b] - d.lands[a])[0];
      if (k && d.lands[k] > 0) d.lands[k]--;
    }
    toast(
      wishN(c.name)
        ? `Added ${c.name} from your wishlist`
        : `Added ${c.name}. You don't own it yet, so it's greyed out.`
    );
    drawKeep();
  } else if (ds.fill) {
    b.disabled = true;
    try {
      const lnd = fillLands(d),
        own_ = lnd + fillFrom(d, dkSrc);
      let any = 0;
      if (dkSrc.any)
        try {
          any = await fillAny(d);
        } catch (x) {
          if (!own_) throw x;
        }
      if (DK !== d) return;
      const n = own_ + any;
      toast(
        n
          ? `Added ${plural(n, "card")}${any ? `, ${any === n ? "none of them" : `${any} not`} in your collection yet` : ""}`
          : dkSrc.any
            ? "Couldn't find cheap cards to add right now."
            : "Nothing left there that fits this deck. Try turning on another source."
      );
      drawKeep();
    } catch (x) {
      b.disabled = false;
      toast(noScryfall());
    }
  } else if (ds.wishall) {
    const P = pool();
    let n = 0;
    for (const o of d.cards) {
      const k = o.n - ownedOf(o, P) - wishN(o.name),
        c = cardOf(o, P);
      if (k <= 0 || !c) continue;
      /* already wishlisted, just not enough of them: ask for more of the same one */
      const ex = wishes().find(i => fname(i.card.name) === fname(c.name));
      if (ex) {
        ex.qty = (+ex.qty || 1) + k;
        queue(ex.id, "put");
      } else addWish(c, { qty: k, tags: [d.name.slice(0, 24)] });
      n++;
    }
    if (n) {
      changed();
      toast(`Added ${n} card${n === 1 ? "" : "s"} to your wishlist, tagged "${d.name.slice(0, 24)}"`);
      pop("Wishlist");
    } else toast("They're already on your wishlist");
  } else if (ds.dl) {
    d.lands[ds.dl] = Math.max(0, d.lands[ds.dl] + +ds.d);
    drawKeep();
  } else if (ds.da) {
    const x = pool().get(fname(ds.da));
    if (x) {
      const lnd = isLand(x.it.card);
      d.cards.push({
        name: x.name,
        cid: x.it.card.id,
        n: 1,
        why: lnd ? landWhy(x.it.card) : whyOf(x.it.card, d.theme),
      });
      if (lnd) {
        const c = d.cols.slice().sort((a, b) => d.lands[b] - d.lands[a])[0];
        if (c && d.lands[c] > 0) d.lands[c]--;
      }
      drawKeep();
    }
  } else if (ds.dz) {
    const [kind, k] = ds.dz.split(":"),
      P = pool();
    let list,
      idx = +k;
    if (kind === "s") {
      const items = (d.side || []).map(
        c =>
          P.get(fname(c.name))?.it || (DCARD.get(c.cid) ? { card: DCARD.get(c.cid), finish: "nonfoil", qty: 0 } : null)
      );
      list = items.filter(Boolean);
      idx = list.indexOf(items[+k]);
    } else if (kind === "d") {
      const items = d.cards.map(
        c =>
          P.get(fname(c.name))?.it || (DCARD.get(c.cid) ? { card: DCARD.get(c.cid), finish: "nonfoil", qty: 0 } : null)
      );
      list = items.filter(Boolean);
      idx = list.indexOf(items[+k]);
    } else list = (D.spare || []).map(x => x.it);
    if (idx < 0) {
      if (dkFetching) dkWant = ds.dz;
      else toast(`Couldn't load that card. ${offline() ? "You're offline." : "Try again in a moment."}`);
    } else if (list.length && isPhone()) {
      /* a phone gets the card sheet, with what it does and what you own; its picture still opens full size */
      const seq = list.map(x => (x.id ? x : { card: x.card }));
      openEdit(seq[idx], seq);
    } else if (list.length) {
      zf = list;
      zi = idx;
      zWho = "";
      eBack = false;
      drawZoom();
      $("zoomDlg").showModal();
      fitZoom();
    }
  } else if (ds.wv) {
    const c = WORTH.get(ds.wvk)?.find(x => x.id === ds.wv);
    if (c) openEdit({ card: c });
  } else if (ds.wish) {
    const c = WORTH.get(ds.wishk)?.find(x => x.id === ds.wish);
    if (!c) return;
    if (wishes().some(i => i.card.id === c.id)) {
      toast("Already on your wishlist");
      return;
    }
    const it = {
      id: uid(),
      added: Date.now(),
      wish: true,
      card: c,
      finish: c.finishes.includes("nonfoil") ? "nonfoil" : c.finishes[0],
      cond: "Near Mint",
      qty: 1,
      tags: [d.name.slice(0, 24)],
      target: null,
      base: { ...c.prices },
    };
    S.items.push(it);
    queue(it.id, "put");
    changed();
    toast(`Added ${c.name} to your wishlist`);
    pop("Wishlist");
    b.disabled = true;
    b.textContent = "On wishlist";
  }
});
function drawKeep(noSave) {
  const v = $("deckView"),
    y = v.scrollTop,
    rows = [...v.querySelectorAll(".cvstack")].map(r => r.scrollLeft); // curve rows scroll sideways on a phone
  drawDeck();
  v.querySelectorAll(".cvstack").forEach((r, i) => rows[i] && (r.scrollLeft = rows[i]));
  v.scrollTop = y;
  /* the panel for a card you've tapped slides in at the bottom: don't let it cover the card itself */
  const sel = v.querySelector(".cv.sel"),
    sheet = v.querySelector(".cvsheet");
  if (sel && sheet?.offsetHeight) {
    const over = sel.getBoundingClientRect().bottom + 12 - sheet.getBoundingClientRect().top;
    if (over > 0) v.scrollTop += over;
  }
  if (!noSave) autosave();
}
const worthRow = (c, key, wished, why) =>
  `<div class="drow">${c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<button type="button" class="t" data-wv="${esc(c.id)}" data-wvk="${esc(key)}"><b>${esc(c.name)}</b><span class="why">${dots(`${esc(why)} · ${gbp(unit(c, c.finishes.includes("nonfoil") ? "nonfoil" : c.finishes[0])?.v)}`)}</span></button><span class="row" style="flex-wrap:nowrap"><button type="button" data-wadd="${esc(c.id)}" data-waddk="${esc(key)}"${DK && DK.cards.some(o => fname(o.name) === fname(c.name)) ? " disabled" : ""}>${DK && DK.cards.some(o => fname(o.name) === fname(c.name)) ? "In deck" : "Add to deck"}</button><button type="button" data-wish="${esc(c.id)}" data-wishk="${esc(key)}"${wished.has(c.id) ? " disabled" : ""}>${wished.has(c.id) ? "On wishlist" : "Wishlist"}</button></span></div>`;
/* identical searches share one request: the deck view redraws often, and Scryfall is rate-limited */
const WORTHP = new Map();
async function sfList(qs) {
  for (const q of qs) {
    const key = q;
    let list = WORTH.get(key);
    if (list) return { key, list };
    try {
      if (!WORTHP.has(key))
        WORTHP.set(
          key,
          api("/cards/search?order=edhrec&unique=cards&q=" + encodeURIComponent(q))
            .then(j => {
              const l = (j.data || []).slice(0, 40).map(slim);
              WORTH.set(key, l);
              return l;
            })
            .finally(() => WORTHP.delete(key))
        );
      list = await WORTHP.get(key);
      if (list.length) return { key, list };
    } catch (e) {}
  }
  return { key: qs[0], list: [] };
}
async function loadWorth(d) {
  const box = $("dkWorth"),
    ci = (d.cols.join("") || "c").toLowerCase(),
    t = planQuery(planOf(d.theme));
  const I = deckInfo(d),
    needRem = I.rem < (d.size === 40 ? 3 : 5),
    base = `id<=${ci} -t:land game:paper usd<=4 ${d.size === 100 ? "f:commander " : ""}`;
  const qs = t
    ? [base + `(${t})`]
    : needRem
      ? [
          base + "otag:removal",
          base + `(o:"destroy target creature" or o:"exile target creature" or o:"damage to any target")`,
        ]
      : [base + "t:creature"];
  const ownd = new Set(own().map(i => fname(i.card.name))),
    wished = new Set(wishes().map(i => i.card.id));
  try {
    const { key, list } = await sfList(qs);
    if (DK !== d) return;
    const l = list
      .filter(c => !ownd.has(fname(c.name)))
      .slice(0, 12)
      .sort((a, b) => (unit(a, "nonfoil")?.v || 99) - (unit(b, "nonfoil")?.v || 99));
    patch(
      box,
      l.length
        ? l.map(c => worthRow(c, key, wished, whyOf(c, d.theme))).join("")
        : `<p class="meta">${offline() ? needNet("Finding cards to suggest") : "Nothing obvious to add. You already own the popular picks."}</p>`
    );
  } catch (e) {
    if (DK === d) box.innerHTML = `<p class="meta">${noScryfall()}</p>`;
  }
  if (d.cols.length > 1) {
    const lb = $("dkLands");
    try {
      const { key, list } = await sfList([
        `id<=${ci} ${d.size === 100 ? "f:commander (-id:c or produces>=wubrg)" : "-id:c"} t:land -t:basic game:paper usd<=3`,
      ]);
      if (DK !== d) return;
      const l = list
        .filter(c => !ownd.has(fname(c.name)) && (d.size === 100 ? cmdLand(c, d.cols) : landFits(c, d.cols)))
        .slice(0, 10)
        .sort((a, b) => (unit(a, "nonfoil")?.v || 99) - (unit(b, "nonfoil")?.v || 99));
      patch(
        lb,
        l.length
          ? l.map(c => worthRow(c, key, wished, landWhy(c))).join("")
          : `<p class="meta">${offline() ? needNet("Finding lands to suggest") : "Nothing obvious to add."}</p>`
      );
    } catch (e) {
      if (DK === d) lb.innerHTML = `<p class="meta">${noScryfall()}</p>`;
    }
  }
}
const ownSig = () =>
  own()
    .map(i => i.card.name + i.qty)
    .join("|");
let dkSig = "";
$("editDlg").addEventListener("close", () => {
  if (!$("deckDlg").open || !DK || ownSig() === dkSig) return;
  const v = $("deckView"),
    y = v.scrollTop;
  drawDeck();
  v.scrollTop = y;
  requestAnimationFrame(() => (v.scrollTop = y));
});
$("deckBtn").onclick = async () => {
  /* on a phone it's a tab: coming back finds the deck you were halfway through, and a second tap goes up to all decks */
  if (isPhone() && DK && (DK.dirty ? !savedOf(DK) : unsaved(DK))) {
    if ($("deckDlg").open) return $("dkBack").click();
    $("deckDlg").showModal();
    return drawKeep(true);
  }
  DK = null;
  DKNEW = false;
  DKPAGE = "";
  $("deckDlg").showModal();
  drawDeck();
  await loadDecks();
  if ($("deckDlg").open && !DK) drawDeck();
  await loadFriendDecks().catch(() => {});
  drawFriendDecks();
};
/* runs after the handler above has added the card and redrawn the deck */
$("deckView").addEventListener("click", e => {
  const b = e.target.closest("button"),
    box = $("dkFind");
  if (!box || !b?.closest("#dkPick, #dkAny") || !(b.dataset.da || b.dataset.sadd || b.dataset.dq)) return;
  if (!findHadFocus && !matchMedia("(hover: hover)").matches) return;
  box.focus({ preventScroll: true });
  box.select();
});
