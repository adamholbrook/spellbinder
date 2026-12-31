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
  /* re-open it each time so it sits on top of whichever dialog is open, not behind its dimmed backdrop */
  try {
    t.hidePopover();
  } catch (e) {}
  try {
    t.showPopover();
  } catch (e) {}
  clearTimeout(tt);
  tt = setTimeout(() => {
    t.hidden = true;
    try {
      t.hidePopover();
    } catch (e) {}
  }, 4000);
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
        if (offline()) throw new Error(needNet("Looking up cards"));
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
    if (!S.fx && !offline()) toast("Couldn't get exchange rates, so values can't be shown in £ yet.");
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
/* What a card does, from its rules text: roles for deck maths, and a short accurate description for people */
const KWX = [
  "Flying",
  "Trample",
  "Lifelink",
  "Deathtouch",
  "Haste",
  "Vigilance",
  "First strike",
  "Double strike",
  "Reach",
  "Menace",
  "Hexproof",
  "Indestructible",
  "Ward",
];
/* Update what's on screen to match new HTML by changing only what's different. Setting innerHTML would throw every picture
   away and load it back, which shows as a flicker on a phone; this way pictures, scrolling and the keyboard stay put.
   Rows are matched by id, or by the card they're for. Anything marked data-own fills itself in, so it's left alone. */
const patchKey = e =>
  e.id ||
  e.dataset?.cv ||
  e.dataset?.open ||
  e.dataset?.key ||
  (e.matches?.(".drow, .upr") ? [...e.querySelectorAll("b")].map(b => b.textContent).join("|") : e.className || "");
function patch(el, html) {
  const t = document.createElement("template");
  t.innerHTML = html;
  patchKids(el, t.content);
}
function patchKids(el, want) {
  const old = [...el.childNodes],
    pair = [...want.childNodes].map(w => {
      const i = old.findIndex(
        o =>
          o.nodeName === w.nodeName &&
          (o.nodeType !== 1 ||
            (patchKey(o) === patchKey(w) && (o.nodeName !== "IMG" || o.getAttribute("src") === w.getAttribute("src"))))
      );
      return [w, i < 0 ? null : old.splice(i, 1)[0]];
    });
  for (const o of old) o.remove(); // first, so what stays is already in its place and needn't move
  let at = el.firstChild;
  for (const [w, o] of pair) {
    if (!o) el.insertBefore(w, at);
    else {
      if (o === at) at = at.nextSibling;
      else el.insertBefore(o, at);
      patchNode(o, w);
    }
  }
}
function patchNode(o, w) {
  if (o.nodeType !== 1) {
    if (o.data !== w.data) o.data = w.data;
    return;
  }
  for (const a of [...o.attributes]) if (!w.hasAttribute(a.name)) o.removeAttribute(a.name);
  for (const a of w.attributes) if (o.getAttribute(a.name) !== a.value) o.setAttribute(a.name, a.value);
  if (o.nodeName === "INPUT" && o.value !== w.value) o.value = w.value;
  if (o.dataset.own == null) patchKids(o, w);
  if (o.nodeName === "SELECT" && o.value !== w.value) o.value = w.value;
}
/* "Removal · £0.23 · 2 mana" as pieces that wrap whole: a dot only ever shows between two pieces on the same line, never
   at the start or end of one (see .bits). Takes and returns HTML. */
const dots = html => {
  const l = html.split(" · ");
  return l.length < 2
    ? html
    : `<span class="bits">${l.map((x, i) => `<span>${i ? "<i> · </i>" : ""}${x}</span>`).join("")}</span>`;
};
function cardJob(c) {
  const txt = [c.oracle_text, ...(c.card_faces || []).map(f => f.oracle_text)].filter(Boolean).join("\n"),
    type = c.type_line || c.type || "",
    land = /\bLand\b/.test(type),
    r = [],
    // one clause at a time, so "exile ... card from a graveyard" can't borrow "creature" from the next sentence
    cl = txt
      .split(/(?<=[.:•\n])\s*/)
      .map(s => s.trim())
      .filter(Boolean),
    any = re => cl.some(s => re.test(s)),
    // Auras that switch one of theirs off: Pacifism, Claustrophobia, Imprisoned in the Moon
    freeze = /enchanted (creature|permanent) doesn't untap|enchanted (creature|permanent)\b[^.]*\bloses all\b/i.test(
      txt
    ),
    dmgAt = { n: 0, any: false };
  for (const s of cl) {
    const m = s.match(
      /deals? (\d+|X) damage to (any target|target (?:attacking |blocking |tapped )?creature|target creature or planeswalker|each creature|each other creature|each creature (?:your opponents control|you don't control))/i
    );
    if (m) {
      const n = m[1] === "X" ? 4 : +m[1];
      if (n >= dmgAt.n) Object.assign(dmgAt, { n, any: /any target/i.test(m[2]), x: m[1] === "X" });
    }
  }
  const dmg = dmgAt.n,
    face = (() => {
      for (const s of cl) {
        const m = s.match(
          /deals? (\d+) damage to (each opponent|target player|target opponent|target player or planeswalker|that player)/i
        );
        if (m) return +m[1];
      }
      return 0;
    })();
  const onBoard = s => !/\bcards?\b|graveyard|from (your|their|a|an opponent's) hand|library/i.test(s);
  // damage to every creature: 1 only pings, 2 or more is removal; "their" when your own side is safe
  const sweep = (() => {
      let best = null;
      for (const s of cl) {
        const m = s.match(/deals? (\d+|X) damage to each (?:other )?creature\b( with(?:out)? flying)?([^.]*)/i);
        if (!m) continue;
        const n = m[1] === "X" ? 4 : +m[1],
          theirs =
            /^ (your opponents control|you don't control|(an|that|target|defending) (opponent|player) controls)/i.test(
              m[3]
            );
        if (!best || n > best.n)
          best = { n, amt: m[1], who: `each ${theirs ? "of their creatures" : "creature"}${m[2] || ""}` };
      }
      return best;
    })(),
    swept = !!sweep && sweep.n >= 2;
  const wipe = any(
    /\b(destroy|exile) (all|each) (other )?(creatures|nonland permanents|permanents)|all creatures get -([2-9]|\d\d+)\/-([2-9]|\d\d+)/i
  );
  const kill =
    cl.some(
      s =>
        /\b(destroy|exile)s? (target|up to (one|two|\w+) target)\b[^.]*\b(creature|permanent|planeswalker)\b/i.test(
          s
        ) &&
        onBoard(s) &&
        !/you control/i.test(s)
    ) ||
    any(
      /target creature (an opponent controls )?gets -\d+\/-\d+|gets -X\/-X|\bfights?\b|(each opponent|target opponent|target player) sacrifices (a|an|two) (creature|attacking creature)|enchanted creature has "[^"]*sacrifice a creature|enchanted creature can't attack or block/i
    ) ||
    freeze ||
    dmg >= 2;
  const ans = cl.find(
      s => /\b(destroy|exile)s? (target|up to \w+ target)\b[^.]*\b(artifact|enchantment)\b/i.test(s) && onBoard(s)
    ),
    answer = !kill && ans,
    ansWhat = ans
      ? /artifact/i.test(ans) && /enchantment/i.test(ans)
        ? "an artifact or enchantment"
        : /artifact/i.test(ans)
          ? "an artifact"
          : "an enchantment"
      : "",
    edict = any(
      /(each opponent|target opponent|target player) sacrifices (a|an|two) (creature|attacking creature)|enchanted creature has "[^"]*sacrifice a creature/i
    ),
    pacify = any(/enchanted creature can't attack or block/i);
  const bounce = any(/return (target|up to \w+ target) (nonland permanent|creature)[^.]* to (its|their) owner's hand/i);
  if (wipe || swept || kill) r.push("removal");
  if (
    !land &&
    !freeze &&
    any(
      /\badd \{[WUBRGC]|\badd (one|two|three) mana|search your library for (a|up to \w+) (basic )?(land|forest|plains|island|swamp|mountain)/i
    )
  )
    r.push("ramp");
  if (any(/\bdraws? (a|an additional|two|three|four|X|that many) cards?/i)) r.push("draw");
  if (any(/\bcounter target (spell|creature spell|noncreature spell)/i)) r.push("counter");
  const pt =
    c.power != null
      ? `${c.power}/${c.toughness}`
      : c.card_faces?.[0]?.power != null
        ? `${c.card_faces[0].power}/${c.card_faces[0].toughness}`
        : "";
  const kws = (c.keywords || c.kw || [])
    .filter(k => KWX.includes(k))
    .slice(0, 2)
    .map(k => k.toLowerCase());
  let job;
  const extra = [
    face ? `burns a player for ${face}` : "",
    sweep && !swept ? `pings ${sweep.who} for 1` : dmg === 1 ? "pings for 1" : "",
  ]
    .filter(Boolean)
    .join(", ");
  if (land) job = "Land";
  else if (wipe) job = "Board wipe: clears the creatures";
  else if (swept)
    job = /\bCreature\b/.test(type)
      ? `${pt || "Creature"} that deals ${sweep.amt} damage to ${sweep.who}`
      : `Board wipe: ${sweep.amt} damage to ${sweep.who}`;
  else if (kill && dmg >= 2 && !any(/\b(destroy|exile)s? (target|up to)/i))
    job = `Removal: ${dmgAt.x ? "X" : dmg} damage to ${dmgAt.any ? "any target" : "a creature"}`;
  else if (kill && edict) job = "Removal: makes them sacrifice a creature";
  else if (freeze) job = "Removal: shuts down one of theirs while it's attached";
  else if (kill && pacify) job = "Removal: stops a creature attacking or blocking";
  else if (kill)
    job = /\bCreature\b/.test(type)
      ? `${pt ? pt + " that" : "Creature that"} takes out one of theirs`
      : "Removal: takes out a creature";
  else if (answer) job = `Answer: destroys ${ansWhat}`;
  else if (bounce) job = "Bounce: sends a creature back to its owner's hand";
  else if (r.includes("counter")) job = "Counterspell: stops their big play";
  else if (r.includes("draw")) job = "Card draw: keeps your hand full";
  else if (r.includes("ramp")) job = "Ramp: gets you more mana sooner";
  else if (/\bAura\b/.test(type))
    job = any(
      /enchanted creature gets \+|enchanted creature (has|gains) (flying|trample|lifelink|deathtouch|haste|vigilance|first strike|double strike|menace|hexproof|indestructible)/i
    )
      ? "Aura: buffs one of your creatures"
      : "Aura: changes how one creature works";
  else if (/\bEquipment\b/.test(type)) job = "Equipment: buffs whoever carries it";
  else if (/\bPlaneswalker\b/.test(type)) job = "Planeswalker: a repeatable effect every turn";
  else if (/\bCreature\b/.test(type))
    job = (pt ? `${pt}${kws.length ? " with " + kws.join(" and ") : ""}` : "Creature") + (extra ? `, ${extra}` : "");
  else if (any(/(put|return) target creature card from [^.]*graveyard (onto|to) the battlefield/i))
    job = "Reanimation: brings a creature back from a graveyard";
  else if (/\b(Instant|Sorcery)\b/.test(type) && any(/target creature (you control )?gets \+\d|target creature gains/i))
    job = "Combat trick: pumps a creature for a turn";
  else if (sweep) job = `Pings ${sweep.who} for 1`;
  else if (any(/create [^.]*tokens?/i)) job = "Makes creature tokens";
  else if (any(/(each opponent|target opponent|target player) discards/i))
    job = "Discard: strips cards from their hand";
  else if (any(/\bgain \d+ life/i)) job = "Life gain";
  else
    job = /\bEnchantment\b/.test(type)
      ? "Enchantment with an ongoing effect"
      : /\bArtifact\b/.test(type)
        ? "Artifact with an ongoing effect"
        : "Spell";
  return { roles: r, job };
}
const roleOf = c => cardJob(c).roles;
/* bump when cardJob, synOf (08-synergy.js) or cmdOf (08-commander.js) changes: saved cards older than this get their details fetched again (see freshen) */
const ROLE_V = 9;
const slim = c => (
  noteText(c),
  {
    id: c.id,
    name: c.name,
    kind: kindOf(c),
    cmc: c.cmc ?? 0,
    mc: c.mana_cost || c.card_faces?.[0]?.mana_cost || "",
    kw: (c.keywords || []).slice(0, 12),
    ...(({ roles, job }) => ({ roles, job }))(cardJob(c)),
    pt:
      c.power != null
        ? `${c.power}/${c.toughness}`
        : c.card_faces?.[0]?.power != null
          ? `${c.card_faces[0].power}/${c.card_faces[0].toughness}`
          : "",
    syn: synOf(c),
    ...cmdOf(c),
    rv: ROLE_V,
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
  }
);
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
            `<button type="button" class="srow${pct >= 100 ? " done" : got ? "" : " none"}${x.rel > today() ? " soon" : ""}" data-code="${esc(x.code)}" data-sn="${esc(x.name)}" title="${got ? `Show your ${esc(x.name)} cards` : `See every card in ${esc(x.name)}`}"><span class="sym">${safeIcon(x.icon) ? `<img src="${esc(x.icon)}" alt="" loading="lazy">` : ""}</span><span class="sn">${esc(x.name)}</span><span class="pc">${!got ? "" : `${pct > 0 && pct < 1 ? "<1" : Math.floor(pct)}%`}</span><span class="bar">${!got ? "" : /* nothing to show progress on yet */ `<span class="track"><span class="fill" style="width:${pct.toFixed(1)}%"></span></span>`}<span class="ct">${x.rel > today() ? `<b>Upcoming</b> · out ${new Date(x.rel + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : got ? `${got} / ${x.size}` : plural(x.size, "card")}</span></span></button>`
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
