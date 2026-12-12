/* Core: app state, storage, helpers, the Scryfall client, prices and the set list.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
const $ = id => document.getElementById(id);
const API = "https://api.scryfall.com",
  KEY = "spellbinder.v1";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const gbp = v => (v == null ? "–" : new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(v));
const signed = v => (v > 0 ? "+" : "") + gbp(v);
const own = () => S.items.filter(i => !i.wish),
  wishes = () => S.items.filter(i => i.wish),
  clean = t =>
    [
      ...new Set(
        String(t || "")
          .split(/[,;]/)
          .map(x => x.trim().slice(0, 24))
          .filter(Boolean)
      ),
    ].slice(0, 12);
let mode = "own";
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const blank = () => ({ items: [], history: [], fx: null, source: "eur", updated: 0, pending: {} });
function read(k) {
  try {
    return { ...blank(), ...JSON.parse(localStorage.getItem(k) || "{}") };
  } catch (e) {
    return blank();
  }
}
/* user is null for the browser-only collection; each account has its own local cache */
let user = null,
  S = read(KEY);
const storeKey = () => (user ? KEY + "." + user.id : KEY);
function persist() {
  try {
    localStorage.setItem(storeKey(), JSON.stringify(S));
  } catch (e) {
    toast("This browser blocked saving. Download a backup before closing.");
  }
}
let popT;
function pop(label) {
  const el = $("pop");
  clearTimeout(popT);
  const cols = ["#7ee2a8", "#8b7bff", "#ffd84d", "#4db8ff", "#ff7ab6"];
  el.innerHTML =
    `<div class="badge"><svg viewBox="0 0 52 52"><path d="M14 27l8 8 16-17"/></svg><span class="lab">${esc(label || "Added")}</span></div>` +
    Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * 6.283,
        d = 70 + (i % 3) * 14;
      return `<i style="--c:${cols[i % 5]};--x:${Math.round(Math.cos(a) * d)}px;--y:${Math.round(Math.sin(a) * d)}px"></i>`;
    }).join("");
  try {
    el.hidePopover();
  } catch (e) {}
  try {
    el.showPopover();
  } catch (e) {
    el.style.display = "grid";
  }
  popT = setTimeout(() => {
    try {
      el.hidePopover();
    } catch (e) {}
    el.style.display = "";
  }, 1500);
}
let tt;
function toast(m) {
  const t = $("toast");
  t.textContent = m;
  t.hidden = false;
  clearTimeout(tt);
  tt = setTimeout(() => (t.hidden = true), 4000);
}

/* Scryfall asks for max 2 requests/s on search and collection, and a 30s pause after a 429 */
let chain = Promise.resolve(),
  blockedUntil = 0;
function api(path, opts) {
  const run = async () => {
    const wait = blockedUntil - Date.now();
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    try {
      let r;
      try {
        r = await fetch(API + path, opts);
      } catch (e) {
        throw new Error(
          "The browser couldn't connect to Scryfall. If you're viewing this in a file preview, download it and open it in Chrome, Edge, Safari or Firefox. Otherwise check your connection or ad blocker. (" +
            e.message +
            ")"
        );
      }
      if (r.status === 429) {
        blockedUntil = Date.now() + 30000;
        throw new Error("Scryfall is rate limiting. Try again in 30 seconds.");
      }
      if (r.status === 404) return { data: [] };
      if (!r.ok) throw new Error("Scryfall returned an error (" + r.status + ").");
      return await r.json();
    } finally {
      await new Promise(r => setTimeout(r, 550));
    }
  };
  const p = chain.then(run);
  chain = p.catch(() => {});
  return p;
}
async function loadFx() {
  if (S.fx && Date.now() - S.fx.at < 864e5) return;
  try {
    const r = await fetch("https://api.frankfurter.dev/v1/latest?base=GBP&symbols=EUR,USD");
    const j = await r.json();
    if (!(j.rates.EUR > 0 && j.rates.USD > 0)) throw 0;
    S.fx = { eur: j.rates.EUR, usd: j.rates.USD, at: Date.now() };
    persist();
  } catch (e) {
    if (!S.fx) toast("Couldn't get exchange rates, so values can't be shown in £ yet.");
  }
}
const kindOf = c => {
  const p = c.promo_types || [],
    f = c.frame_effects || [],
    fin = c.finishes || [],
    k = [];
  if (p.includes("prerelease")) k.push("Prerelease promo");
  else if (p.includes("promopack")) k.push("Promo pack");
  else if (p.includes("buyabox")) k.push("Buy-a-box promo");
  else if (p.includes("bundle")) k.push("Bundle promo");
  else if (c.set === "plst") k.push("The List reprint");
  else if (c.set_type === "promo") k.push("Promo");
  if (c.border_color === "borderless") k.push("Borderless");
  if (f.includes("extendedart")) k.push("Extended art");
  if (f.includes("showcase")) k.push("Showcase");
  if (c.full_art && c.border_color !== "borderless") k.push("Full art");
  if (f.includes("inverted")) k.push("Inverted frame");
  if (p.includes("textured")) k.push("Textured foil");
  if (p.includes("galaxyfoil")) k.push("Galaxy foil");
  if (p.includes("surgefoil")) k.push("Surge foil");
  if (p.includes("serialized")) k.push("Serialised");
  if (p.includes("stamped")) k.push("Planeswalker stamp");
  if (p.includes("datestamped")) k.push("Date stamped");
  if (fin.length && !fin.includes("nonfoil"))
    k.push(fin.includes("etched") && !fin.includes("foil") ? "Etched only" : "Foil only");
  return k.join(" · ") || "Regular";
};
const roleOf = c => {
  const t = [c.oracle_text, ...(c.card_faces || []).map(f => f.oracle_text)].filter(Boolean).join("\n"),
    land = /\bLand\b/.test(c.type_line || ""),
    r = [];
  if (
    /\b(destroy|exile)s? (target|each|all|up to \w+ target)[^.]*?(creature|permanent|artifact|enchantment|planeswalker)(?!s? you (control|own))|deals? (\d+|X|that much) damage to (any target|target [^.]*creature|each creature|each other creature|target player or planeswalker)|\bfights?\b|gets -\d+\/-\d+|-X\/-X/i.test(
      t
    )
  )
    r.push("removal");
  if (
    !land &&
    /\badd \{[WUBRGC]|\badd (one|two|three) mana|search your library for (a|up to \w+) (basic )?(land|forest|plains|island|swamp|mountain)/i.test(
      t
    )
  )
    r.push("ramp");
  if (/\bdraws? (a|an additional|two|three|four|X|that many) cards?/i.test(t)) r.push("draw");
  if (/\bcounter target (spell|creature spell|noncreature spell)/i.test(t)) r.push("counter");
  return r;
};
const slim = c => ({
  id: c.id,
  name: c.name,
  kind: kindOf(c),
  cmc: c.cmc ?? 0,
  kw: (c.keywords || []).slice(0, 12),
  roles: roleOf(c),
  pm: (c.produced_mana || []).filter(x => /^[WUBRGC]$/.test(x)),
  set: c.set_name,
  code: c.set,
  num: c.collector_number,
  rarity: c.rarity,
  type: c.type_line || "",
  colors: c.colors || c.card_faces?.[0]?.colors || [],
  img: (c.image_uris || c.card_faces?.[0]?.image_uris || {}).normal || "",
  back: c.image_uris ? "" : c.card_faces?.[1]?.image_uris?.normal || "",
  finishes: c.finishes || ["nonfoil"],
  released: c.released_at,
  prices: c.prices || {},
  at: Date.now(),
});
const SUF = { nonfoil: "", foil: "_foil", etched: "_etched" };
/* Market prices are for Near Mint; other conditions are valued at a set fraction of that */
const COND = { "Near Mint": 1, "Lightly Played": 0.85, "Moderately Played": 0.7, "Heavily Played": 0.55, Damaged: 0.4 };
const cm = it => COND[it.cond] ?? 1;
const lsGet = k => {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  },
  lsSet = (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch (e) {}
  };
let range = lsGet("spellbinder.range") || "all",
  brk = lsGet("spellbinder.brk") || "colour",
  view = lsGet("spellbinder.view") || "grid",
  bIdx = 0,
  bAnim = false,
  lastList = [];
const COLS = {
  W: ["White", "#f3efd0"],
  U: ["Blue", "#3d8ee0"],
  B: ["Black", "#7d7190"],
  R: ["Red", "#e0453d"],
  G: ["Green", "#2fa869"],
  M: ["Multicolour", "#d4b24a"],
  C: ["Colourless", "#a9aab8"],
};
/* Preferred market first, the other as a fallback when it has no price */
function unit(card, finish) {
  if (!S.fx) return null;
  for (const cur of S.source === "eur" ? ["eur", "usd"] : ["usd", "eur"]) {
    const v = parseFloat(card.prices[cur + SUF[finish]]);
    if (!isNaN(v)) return { v: v / S.fx[cur], cur };
  }
  return null;
}
/* Gain/loss is today's market value against the market price when the card was added (it.base), in the same currency so exchange rates cancel out */
function calc(it) {
  const u = unit(it.card, it.finish);
  if (!u) return { value: null, base: null, gain: null };
  const value = u.v * it.qty * cm(it),
    raw = parseFloat(it.base?.[u.cur + SUF[it.finish]]),
    base = isNaN(raw) ? null : (raw / S.fx[u.cur]) * it.qty * cm(it);
  return { value, base, gain: base == null ? null : value - base };
}
function totals() {
  let value = 0,
    gain = 0,
    base = 0,
    n = 0,
    missing = 0;
  for (const it of own()) {
    const c = calc(it);
    n += it.qty;
    if (c.value == null) missing += it.qty;
    else value += c.value;
    if (c.gain != null) {
      gain += c.gain;
      base += c.base;
    }
  }
  return { value, gain, base, n, missing };
}
/* Entries from before this change, or restored from an old backup, start tracking from their current price */
function ensureBase() {
  let n = 0;
  for (const it of S.items)
    if (!it.base) {
      it.base = { ...it.card.prices };
      queue(it.id, "put");
      n++;
    }
  return n;
}

/* Set completion: Scryfall's set list, cached for a week */
const SETS_KEY = "spellbinder.sets",
  MAIN_SETS = new Set(["core", "expansion", "masters", "draft_innovation", "commander", "funny"]);
let setFilter = "",
  SETS = null,
  setsLoading = null,
  setMode = lsGet("spellbinder.setMode") || "mine",
  setShow = 24;
function loadSets() {
  if (SETS || setsLoading) return setsLoading;
  try {
    const c = JSON.parse(localStorage.getItem(SETS_KEY) || "null");
    if (c && Date.now() - c.at < 864e5 && Array.isArray(c.sets)) {
      SETS = c.sets;
      return Promise.resolve();
    }
  } catch (e) {}
  return (setsLoading = api("/sets")
    .then(j => {
      SETS = j.data
        .filter(x => !x.digital)
        .map(x => ({
          code: x.code,
          name: x.name,
          icon: x.icon_svg_uri,
          size: x.printed_size || x.card_count,
          type: x.set_type,
          rel: x.released_at || "",
        }));
      try {
        localStorage.setItem(SETS_KEY, JSON.stringify({ at: Date.now(), sets: SETS }));
      } catch (e) {}
      renderSets();
      drawSetBar();
    })
    .catch(() => {})
    .finally(() => (setsLoading = null)));
}
const safeIcon = u =>
  typeof u === "string" && /^https:\/\/svgs\.scryfall\.io\/sets\/[a-z0-9_-]+\.svg(\?\d+)?$/i.test(u);
function renderSets() {
  const sec = $("setsSec"),
    items = own();
  sec.hidden = view !== "sets" || mode === "wish";
  if (sec.hidden) return;
  if (!SETS) {
    loadSets();
    $("setList").innerHTML = '<p class="meta">Loading sets…</p>';
    $("setMore").hidden = true;
    return;
  }
  const have = new Map();
  for (const it of items) {
    const k = it.card.code;
    if (!have.has(k)) have.set(k, new Set());
    have.get(k).add(it.card.num);
  }
  const byCode = new Map(SETS.map(x => [x.code, x]));
  const row = x => {
    const nums = have.get(x.code) || new Set();
    const got =
      [...nums].filter(n => {
        const v = parseInt(n);
        return String(v) === n ? v >= 1 && v <= x.size : false;
      }).length || Math.min(nums.size, x.size);
    const pct = x.size ? Math.min(100, (got / x.size) * 100) : 0;
    return { x, got, pct };
  };
  document.querySelectorAll("#setSeg button").forEach(b => b.setAttribute("aria-pressed", b.dataset.s === setMode));
  $("setQ").hidden = setMode !== "all";
  const q = $("setQ").value.trim().toLowerCase();
  let rows =
    setMode === "mine"
      ? [...have.keys()]
          .map(k => byCode.get(k))
          .filter(Boolean)
          .map(row)
          .sort((a, b) => b.x.rel.localeCompare(a.x.rel))
      : SETS.filter(
          x =>
            MAIN_SETS.has(x.type) &&
            (x.size >= 20 || x.rel > today()) &&
            (!q || x.name.toLowerCase().includes(q) || x.code === q)
        )
          .map(row)
          .sort((a, b) => b.x.rel.localeCompare(a.x.rel));
  const shown = rows.slice(0, setShow);
  $("setList").innerHTML = shown.length
    ? shown
        .map(
          ({ x, got, pct }) =>
            `<button type="button" class="srow${pct >= 100 ? " done" : got ? "" : " none"}${x.rel > today() ? " soon" : ""}" data-code="${esc(x.code)}" data-sn="${esc(x.name)}" title="${got ? `Show your ${esc(x.name)} cards` : `See every card in ${esc(x.name)}`}"><span class="sym">${safeIcon(x.icon) ? `<img src="${esc(x.icon)}" alt="" loading="lazy">` : ""}</span><span class="sn">${esc(x.name)}</span><span class="pc">${pct > 0 && pct < 1 ? "<1" : Math.floor(pct)}%</span><span class="bar"><span class="track"><span class="fill" style="width:${pct.toFixed(1)}%"></span></span><span class="ct">${x.rel > today() ? `Out ${new Date(x.rel + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : `${got} / ${x.size}`}</span></span></button>`
        )
        .join("")
    : `<p class="meta">${q ? "No sets match that." : "No sets yet. Add some cards first."}</p>`;
  $("setMore").hidden = rows.length <= setShow;
  $("setMore").textContent = `Show more (${rows.length - setShow} more)`;
}
$("setSeg").onclick = e => {
  const b = e.target.closest("[data-s]");
  if (!b) return;
  setMode = b.dataset.s;
  lsSet("spellbinder.setMode", setMode);
  setShow = 24;
  renderSets();
};
$("setQ").oninput = () => {
  setShow = 24;
  renderSets();
};
$("setMore").onclick = () => {
  setShow += 48;
  renderSets();
};
$("setList").onclick = e => {
  const b = e.target.closest("[data-code]");
  if (!b) return;
  if (b.classList.contains("none")) {
    openSet(b.dataset.code, b.dataset.sn);
    return;
  }
  setFilter = b.dataset.code;
  view = "grid";
  $("view").value = view;
  bIdx = 0;
  render();
  $("setBar").scrollIntoView({ behavior: "smooth", block: "nearest" });
};
$("setBack").onclick = () => {
  setFilter = "";
  view = "sets";
  $("view").value = view;
  lsSet("spellbinder.view", view);
  render();
};
function drawSetBar() {
  const bar = $("setBar");
  bar.hidden = !setFilter || view === "sets" || mode === "wish";
  if (bar.hidden) return;
  const x = SETS && SETS.find(z => z.code === setFilter),
    nums = new Set(
      own()
        .filter(i => i.card.code === setFilter)
        .map(i => i.card.num)
    );
  $("setName").textContent = x ? x.name : setFilter.toUpperCase();
  $("setSym").innerHTML = x && safeIcon(x.icon) ? `<img src="${esc(x.icon)}" alt="">` : "";
  const got = x
    ? [...nums].filter(n => {
        const v = parseInt(n);
        return String(v) === n && v >= 1 && v <= x.size;
      }).length || Math.min(nums.size, x.size)
    : nums.size;
  $("setPct").textContent = x
    ? `${got} / ${x.size} · ${Math.floor(Math.min(100, (got / x.size) * 100))}% complete`
    : "";
}
