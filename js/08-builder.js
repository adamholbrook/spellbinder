/* The deck builder's head: building a deck from a plan, finding the best decks in a collection, and adjusting one.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* Everything here is worked out on the device from what 08-synergy.js knows about each card. No AI, nothing to pay for. */
const COLKEY = "WUBRG",
  colSort = l => l.slice().sort((a, b) => COLKEY.indexOf(a) - COLKEY.indexOf(b)),
  /* how many of each kind of card a healthy deck has, by size */
  AIM = {
    40: { land: 17, rem: 4, draw: 2, cre: 14, early: 6, per: 3, curve: [2, 4, 6, 5, 4, 2, 2] },
    60: { land: 24, rem: 6, draw: 4, cre: 18, early: 10, per: 4, curve: [2, 6, 9, 8, 6, 5, 3] },
    100: { land: 37, rem: 10, draw: 10, ramp: 10, cre: 28, early: 14, per: 1, curve: [2, 9, 15, 14, 10, 7, 5] },
  },
  aimOf = size => AIM[size] || AIM[60],
  share = size => ({ 40: 23 / 36, 100: 1.45 })[size] || 1; // THEMES' numbers are for the 36 spells of a 60-card deck
const wantOf = (k, size) =>
  (THEMES[k]?.want || (k[0] === "@" ? [18, 4] : [16, 0])).map(n => Math.round(n * share(size)));

/* a card that can lose you the game is never picked for you; you can still add it yourself */
const safe = c => !(c.syn || []).includes("!");
/* How do you want to play? What each answer asks of the builder (`s`), and how it's put to your own AI */
const PLAYS = {
  fast: {
    n: "Fast",
    d: "Cheap creatures, attacking from the first turns.",
    s: { fast: true, cre: 2 },
    ai: "Fast: cheap creatures, attack early, finish it before they get going.",
  },
  bal: { n: "Balanced", d: "A bit of everything.", s: {}, ai: "" },
  control: {
    n: "Control",
    d: "Deal with whatever they play, draw cards, win late.",
    s: { ctl: true, rem: 4, draw: 3, cre: -5 },
    ai: "Control: lots of removal and card draw, slow the game down, and win late with a few strong cards.",
  },
  big: {
    n: "Go big",
    d: "Extra mana early, then enormous creatures.",
    s: { big: true, ramp: 5 },
    ai: "Go big: get extra mana early, then land enormous creatures.",
  },
};
const playsHtml = (now, attr) =>
  `<div class="plays"><div class="seg" role="group" aria-label="How do you want to play?">${Object.entries(PLAYS)
    .map(
      ([k, p]) =>
        `<button type="button" data-${attr}="${k}" data-key="${k}" aria-pressed="${k === now}">${p.n}</button>`
    )
    .join("")}</div><span class="meta" data-playd>${PLAYS[now].d}</span></div>`;
/* Everything the builder needs to know about a card, worked out once per build */
function sizeUp(x, plan) {
  const c = x.it.card,
    r = c.roles || [],
    h = plan.map(k => half(c, k));
  let base = 0;
  /* rares and mythics tend to be the stronger cards, so between two that suit the deck the rarer one gets in; one that
     doesn't suit it gets less of a leg-up, or your shiniest cards would crowd out the plan */
  const suits = !plan.length || h.some(y => y.m || y.p);
  base += ({ mythic: 2.2, rare: 1.7, uncommon: 0.6, common: -0.5 }[c.rarity] || 0) * (suits ? 1 : 0.4);
  base += Math.min(1.2, Math.log2(1 + (calc(x.it).value || 0)) / 3) * (suits ? 1 : 0.4);
  const syn = c.syn || [];
  /* a card that does several useful things is worth more than one that does one */
  base += Math.min(
    1.2,
    0.4 *
      new Set(syn.filter(k => !/^(@|!|blink)/.test(k) && !plan.includes(k.slice(0, -1))).map(k => k.slice(0, -1))).size
  );
  if (/^Board wipe/.test(c.job || "") && !/of their/.test(c.job)) base -= 1.2; // it takes your own team with it
  if (!r.length && !(c.kw || []).length && !syn.length && c.rarity === "common") base -= 0.8; // nothing but a body
  if (c.cmc > 5) base -= (c.cmc - 5) * 0.8;
  if (!c.colors.length) base -= 0.3;
  if (/^Aura: (buffs|changes)|^Combat trick|^Spell$/.test(c.job || "") && !h.some(y => y.m || y.p)) base -= 0.8;
  return {
    x,
    c,
    h,
    on: h.some(y => y.m || y.p),
    cre: /\bCreature\b/.test(c.type),
    body: /\bCreature\b/.test(c.type) || syn.includes("tokens+"), // something that ends up fighting for you
    leg: /\bLegendary\b/.test(c.type),
    rem: r.includes("removal"),
    draw: r.includes("draw"),
    ramp: r.includes("ramp"),
    ctr: r.includes("counter"),
    wipe: /^Board wipe/.test(c.job || ""),
    b: Math.min(6, Math.round(c.cmc || 0)),
    base,
  };
}
/* Pick a deck's spells one copy at a time, each time asking what it still needs most: the halves of its theme in balance,
   then removal, card draw, enough creatures and a sensible curve. `style`: {fast: cheap cards first, rem/draw/cre: extra}. */
function pickSpells(cand, plan, size, style = {}, N = size - aimOf(size).land) {
  const aim = aimOf(size),
    cap = aim.curve.map((n, i) =>
      Math.round(
        n *
          (style.fast
            ? [1, 1.6, 1.3, 0.9, 0.5, 0.2, 0]
            : style.big
              ? [1, 0.8, 0.8, 0.8, 1, 1.4, 2.4]
              : [1, 1, 1, 1, 1, 1, 1])[i]
      )
    ),
    want = plan.map(k => wantOf(k, size)),
    /* a reward is only worth playing if there are enough cards to set it off */
    supply = plan.map((k, i) => {
      let m = 0,
        p = 0;
      for (const f of cand) {
        const n = Math.min(aim.per, f.x.owned);
        if (f.h[i].m) m += n;
        if (f.h[i].p) p += n;
      }
      return [
        Math.min(1, m / Math.max(1, want[i][0] * 0.7)),
        want[i][1] && k[0] !== "@" /* a creature type stands up without a lord */
          ? Math.min(1, 0.4 + p / Math.max(1, want[i][1]))
          : 1,
      ];
    }),
    got = plan.map(() => [0, 0]),
    used = [0, 0, 0, 0, 0, 0, 0],
    n = { rem: 0, draw: 0, ramp: 0, cre: 0 },
    took = new Map(),
    out = [],
    needRem = aim.rem + (style.rem || 0),
    needDraw = aim.draw + (style.draw || 0),
    needCre = aim.cre + (style.cre || 0);
  for (let left = N; left > 0; left--) {
    let best = null,
      bs = -99;
    for (const f of cand) {
      const have = took.get(f) || 0;
      if (have >= Math.min(aim.per, f.x.owned)) continue;
      let s = f.base + (style.must === f.x.name ? 99 : 0);
      for (let i = 0; i < plan.length; i++) {
        const { m, p } = f.h[i],
          tribe = plan[i][0] !== "@" ? 0 : 1;
        if (m) s += (got[i][0] < want[i][0] ? 4.5 + tribe : plan[i] === "ramp" ? 0.3 : tribe ? 3 : 2.3) * supply[i][1];
        if (p) s += (got[i][1] < want[i][1] ? 5 : tribe ? 4.2 : 1.5) * supply[i][0]; // you can't have too many lords
        if (m && p) s -= 2; // it's both, but it's still one card
      }
      if (f.rem) s += n.rem < needRem ? 4 : n.rem < needRem + 3 ? 1.2 : 0;
      if (f.draw) s += n.draw < needDraw ? (size === 100 ? 3 : 2) : 0.4;
      if (f.ramp) s += n.ramp < (aim.ramp || 3) + (style.ramp || 0) ? (style.big || size === 100 ? 3 : 1) : 0;
      if (f.ctr) s += style.ctl ? 2 : 0.8;
      if (f.wipe && style.ctl) s += 2.5;
      if (f.body) s += n.cre < needCre ? 1.6 : 0.4;
      if (used[f.b] >= cap[f.b]) s -= 1.5 + 1.5 * (used[f.b] - cap[f.b]);
      if (style.fast) s -= Math.max(0, f.b - 2) * 0.8 + (f.b >= 5 ? 5 : 0);
      if (style.big && f.cre && f.b >= 5) s += 4;
      if (f.leg && have) s -= have * 2.5; // a second copy of a legend mostly sits in your hand
      if (s > bs) {
        bs = s;
        best = f;
      }
    }
    if (!best) break;
    if (!took.has(best)) out.push(best);
    took.set(best, (took.get(best) || 0) + 1);
    used[best.b]++;
    best.h.forEach((h, i) => {
      if (h.m) got[i][0]++;
      if (h.p) got[i][1]++;
    });
    for (const k of ["rem", "draw", "ramp"]) if (best[k]) n[k]++;
    if (best.body) n.cre++;
  }
  return { list: out.map(f => ({ f, n: took.get(f) })), got, used, n };
}
/* How good each colour or pair of colours looks for a plan, best first: a quick sum, before building anything */
function rankCols(all, plan, size, not = []) {
  const aim = aimOf(size),
    N = size - aim.land;
  const worth = all
    .map(f => {
      let s = 0.5 + f.base + (f.rem ? 2 : 0) + (f.draw ? 0.8 : 0) + (f.cre ? 0.8 : 0);
      f.h.forEach(h => (s += h.m || h.p ? 6 : 0));
      return { s: Math.max(0.1, s), n: Math.min(aim.per, f.x.owned), cs: f.c.colors, on: f.on };
    })
    .sort((a, b) => b.s - a.s);
  const sets = COLKEY.split("").map(c => [c]);
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) sets.push([COLKEY[i], COLKEY[j]]);
  return sets
    .filter(cols => !cols.some(c => not.includes(c)))
    .map(cols => {
      let left = N,
        s = 0,
        on = 0;
      const each = Object.fromEntries(cols.map(c => [c, 0]));
      for (const w of worth) {
        if (!w.cs.every(c => cols.includes(c))) continue;
        const k = Math.min(left, w.n);
        s += k * w.s;
        if (w.on) on += k;
        w.cs.forEach(c => (each[c] += k));
        if (!(left -= k)) break;
      }
      if (cols.length === 1)
        s *= 1.07; // one colour never has the wrong lands
      else if (Math.min(...Object.values(each)) < N * 0.14) s *= 0.8; // a splash isn't a second colour
      return { cols, s, on, left };
    })
    .sort((a, b) => b.s - a.s);
}
/* `pre`: {pool, all} worked out already, when building many decks from the same cards */
function buildDeck(cols, theme, size, src = { own: true }, style = {}, pre) {
  const t = theme.trim(),
    plan = planOf(t),
    SP = pre?.pool || sourcePool(src),
    spells = m => [...m.values()].filter(x => !isLand(x.it.card)),
    all = pre?.all || spells(SP).map(x => sizeUp(x, plan));
  if (!cols.length) {
    /* with only "cards I don't own" on, there's nothing to judge from but what you already have */
    const from = all.length ? all : spells(pool()).map(x => sizeUp(x, plan));
    cols = from.length ? rankCols(from, plan, size, style.not)[0]?.cols || [] : [];
  }
  cols = colSort(cols);
  const aim = aimOf(size),
    landN = aim.land - (style.fast ? 1 : 0) + (style.big || style.ctl ? 1 : 0),
    { list } = pickSpells(
      all.filter(f => fits(f.c, cols) && (safe(f.c) || style.must === f.x.name)),
      plan,
      size,
      style,
      size - landN
    ),
    out = list.map(({ f, n }) => ({ name: f.x.name, cid: f.c.id, n, why: whyOf(f.c, t) }));
  const pips = {};
  for (const { f, n } of list)
    for (const c of f.c.colors) pips[c] = (pips[c] || 0) + n * Math.max(1, (f.c.mc || "").split(c).length - 1);
  const lc = cols.length ? cols : Object.keys(pips).slice(0, 2);
  let nb = 0;
  if (lc.length > 1)
    for (const x of [...SP.values()]
      .filter(x => landFits(x.it.card, lc))
      .sort((a, b) => b.it.card.pm.length - a.it.card.pm.length)) {
      const k = Math.min(aim.per, x.owned, Math.floor(landN / 2) - nb);
      if (k <= 0) break;
      out.push({ name: x.name, cid: x.it.card.id, n: k, why: landWhy(x.it.card) });
      nb += k;
    }
  const nm = t
    ? `${lc.map(c => CNAME[c]).join("-")} ${t[0].toUpperCase() + t.slice(1)}`
    : `${lc.map(c => CNAME[c]).join("-") || "Colourless"} deck`;
  return {
    id: "deck:" + uid(),
    kind: "deck",
    name: nm.trim().slice(0, 40),
    cols: lc,
    theme: t,
    size,
    lands: splitLands(lc, pips, landN - nb),
    cards: out,
    updated: 0,
    fresh: true,
  };
}
/* basic lands in proportion to the mana symbols each colour asks for */
function splitLands(cols, pips, n) {
  const lands = { W: 0, U: 0, B: 0, R: 0, G: 0 },
    tot = cols.reduce((a, c) => a + (pips[c] || 1), 0) || 1;
  let left = n;
  cols.forEach((c, i) => {
    const k =
      i === cols.length - 1
        ? left
        : Math.min(left, Math.max(Math.round((n * (pips[c] || 1)) / tot), Math.min(n >> 1, 5)));
    lands[c] = k;
    left -= k;
  });
  if (!cols.length) lands.G = n;
  return lands;
}

/* ---------- What can I build? ---------- */
/* Every theme and creature type worth trying gets its best colours and a real build; the decks are then judged on how well
   they hold together, and the best few that aren't the same deck twice are shown. */
function rate(d, plan, by) {
  const P = d.cards.map(o => ({ n: o.n, f: by.get(o.name) })).filter(r => r.f),
    sum = fn => P.reduce((a, r) => a + (fn(r.f) ? r.n : 0), 0),
    aim = aimOf(d.size),
    spells = sum(() => true),
    r = {
      spells,
      short: Math.max(0, d.size - aim.land - spells),
      rem: sum(f => f.rem),
      draw: sum(f => f.draw),
      cre: sum(f => f.cre),
      early: sum(f => f.c.cmc > 0 && f.c.cmc <= 2),
      on: sum(f => f.on),
      m: plan.length ? sum(f => f.h[0].m) : 0,
      p: plan.length ? sum(f => f.h[0].p) : 0,
    };
  const [wm, wp] = plan.length ? wantOf(plan[0], d.size) : [1, 0],
    part = (a, b) => (b ? Math.min(1, a / b) : 1);
  /* both halves count, multiplied: all makers and no payoffs isn't a plan */
  r.syn = plan.length ? 100 * (0.45 * part(r.m, wm) + 0.55 * part(r.m, wm * 0.6) * part(r.p, wp)) : 30;
  if (plan[0]?.[0] === "@") r.syn = 100 * (0.7 * part(r.m, wm) + 0.3 * part(r.p, wp) * part(r.m, wm * 0.6));
  r.extra = plan.length
    ? 12 * Math.min(1, Math.max(0, r.p - wp) / Math.max(3, wp)) + 6 * Math.min(1, Math.max(0, r.m - wm) / 12)
    : 0;
  r.shape =
    30 * part(r.rem, aim.rem - 1) +
    15 * part(r.early, aim.early) +
    10 * part(r.draw, aim.draw - 1) +
    15 * part(r.cre, aim.cre * 0.75);
  r.power = P.reduce((a, x) => a + x.f.base * x.n, 0) / Math.max(1, spells);
  r.score = r.syn + r.extra + r.shape + r.power * 18 - r.short * 5;
  return r;
}
/* what would make it better, most useful first */
function thinOf(r, plan, size) {
  const aim = aimOf(size),
    out = [],
    k = plan[0],
    [wm, wp] = k ? wantOf(k, size) : [0, 0];
  if (r.short) out.push(`${plural(r.short, "more card")}`);
  if (k && wp && r.p < wp * 0.75)
    out.push(k[0] === "@" ? `cards that help your ${tribes(k.slice(1))}` : `cards that ${THEMES[k].py}`);
  if (k && r.m < wm * 0.75) out.push(k[0] === "@" ? `more ${tribes(k.slice(1))}` : `cards that ${THEMES[k].mk}`);
  if (r.rem < aim.rem - 1) out.push("removal");
  if (r.early < aim.early - 1) out.push("cheap early plays");
  if (r.draw < aim.draw - 2) out.push("card draw");
  return out.slice(0, 2);
}
function ideaText(r, plan) {
  const k = plan[0];
  if (!k) return "No single theme: just your strongest cards in these colours.";
  if (k[0] === "@") {
    const T = k.slice(1);
    return `${r.m} ${r.m === 1 ? T + " card" : tribes(T)}${r.p ? `, with ${plural(r.p, "card")} that make${r.p === 1 ? "s" : ""} them better` : ""}.`;
  }
  const t = THEMES[k];
  return `${r.m} cards that ${t.mk}, and ${r.p} that ${r.p === 1 ? t.py.replace(/^(\w+)/, w => (w === "do" ? "does" : w + "s")) : t.py}.`;
}
async function findIdeas(size, src, tick = () => {}, limit = 6) {
  const SP = sourcePool(src),
    P = [...SP.values()].filter(x => !isLand(x.it.card)),
    types = {};
  for (const x of P) {
    const n = Math.min(aimOf(size).per, x.owned);
    if (/\bCreature\b/.test(x.it.card.type))
      for (const w of (x.it.card.type.split(" — ")[1] || "").split(/[ /]+/))
        if (TRIBEOF.has(w.toLowerCase())) types[w] = (types[w] || 0) + n;
  }
  const min = Math.round(11 * share(size)),
    plans = [
      ...Object.entries(types)
        .filter(([, n]) => n >= min)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 24)
        .map(([t]) => ["@" + t]),
      ...Object.keys(THEMES).map(k => [k]),
      [],
    ],
    found = [];
  let i = 0;
  for (const plan of plans) {
    tick(++i / plans.length);
    await new Promise(r => setTimeout(r)); // let the screen draw between one and the next
    const all = P.map(x => sizeUp(x, plan)),
      by = new Map(all.map(f => [f.x.name, f])),
      theme = plan.length ? themeWord(plan[0]) : "";
    if (plan.length && all.reduce((a, f) => a + (f.on ? Math.min(4, f.x.owned) : 0), 0) < min) continue;
    for (const { cols } of rankCols(all, plan, size).slice(0, 2)) {
      const d = buildDeck(cols, theme, size, src, {}, { pool: SP, all }),
        r = rate(d, plan, by);
      const [wm, wp] = plan.length ? wantOf(plan[0], size) : [0, 0];
      if (plan.length && (r.m < wm * 0.5 || (wp && plan[0][0] !== "@" && r.p < wp * 0.45))) continue;
      if (r.short > (size === 40 ? 5 : 9)) continue;
      d.name = `${d.cols.map(c => CNAME[c]).join("-")} ${plan.length ? planName(plan[0]) : "all-rounder"}`.slice(0, 40);
      found.push({ d, r, plan, by });
    }
  }
  found.sort((a, b) => b.r.score - a.r.score);
  const out = [];
  for (const f of found) {
    if (out.length >= limit) break;
    const names = new Map(f.d.cards.map(o => [o.name, o.n])),
      same = o => o.d.cards.reduce((a, c) => a + Math.min(c.n, names.get(c.name) || 0), 0) / Math.max(1, f.r.spells);
    const key = f.d.cols.join();
    if (out.some(o => o.plan[0] === f.plan[0] || same(o) > (o.d.cols.join() === key ? 0.3 : 0.5))) continue;
    if (out.filter(o => o.d.cols.join() === key).length >= 2) continue;
    out.push(f);
  }
  return out;
}
/* a word for the theme box that reads back as the same plan */
const themeWord = k =>
  k[0] === "@" ? tribes(k.slice(1)).toLowerCase() : k[0] === "#" || k[0] === "~" ? k.slice(1) : THEMEWORD[k];
const THEMEWORD = {
  life: "life gain",
  tokens: "tokens",
  sac: "sacrifice",
  yard: "graveyard",
  counters: "+1/+1 counters",
  spells: "spells",
  artifacts: "artifacts",
  enchant: "enchantments",
  gear: "auras and equipment",
  fly: "flying",
  land: "landfall",
  ramp: "ramp",
  burn: "burn",
  discard: "discard",
  mill: "mill",
  draw: "card draw",
  blink: "blink",
};

/* ---------- Asking in your own words ---------- */
const COLWORD = { white: "W", blue: "U", black: "B", red: "R", green: "G" },
  GUILD = {
    azorius: "WU",
    dimir: "UB",
    rakdos: "BR",
    gruul: "RG",
    selesnya: "WG",
    orzhov: "WB",
    izzet: "UR",
    golgari: "BG",
    boros: "WR",
    simic: "UG",
    esper: "WUB",
    grixis: "UBR",
    jund: "BRG",
    naya: "WRG",
    bant: "WUG",
    abzan: "WBG",
    jeskai: "WUR",
    sultai: "UBG",
    mardu: "WBR",
    temur: "URG",
  };
/* words that hold a sentence together but don't ask for anything */
const FILLER = new Set(
  "a an and or the me my mine we us our you your i i'm i'd i've ive im it its it's is are be to of for from with in on at as by that this these those which what some any all lots lot loads plenty more most extra many few bunch very really quite super just only please pls thanks hey hi hello can could would should will want wants wanted need like love build building make making create give get got have has do does help using use used based around about themed theme tribal typal type kind sort style deck decks card cards spell game games play playing plays something thing things good great best strong cool fun nice nasty decent new maybe perhaps but so then out up if collection own owned mono coloured colored color colour colours colors creature creatures heavy focused focus matters full win wins winning kills kill friends friend lean leaning toward towards bit against beat let's lets go where who one ones claude gemini chatgpt ai".split(
    " "
  )
);
/* "from my cards can you help me build a fast black vampire deck" → what to build, and any words that meant nothing to it */
function readAsk(text) {
  const out = { cols: [], not: [], theme: "", size: 0, src: null, style: {}, around: "", odd: [], says: [] };
  let s = ` ${String(text || "")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9+/' -]/g, " ")} `;
  const eat = (re, fn) => {
    s = s.replace(re, (...m) => {
      fn?.(...m);
      return " ";
    });
  };
  const add = (l, cs) => cs.forEach(c => l.includes(c) || l.push(c));
  /* where from */
  eat(
    /\b(and|plus|or|including|with) (my |the )?wish ?-?list\b/g,
    () => (out.src = { own: true, wish: true, any: false })
  );
  eat(
    /\b(from |using |on |only )*(my |the )?wish ?-?list\b/g,
    () => (out.src = { own: false, wish: true, any: false })
  );
  eat(
    /\b(any|all) cards? (in magic|at all|ever|out there)\b|\b(cards? )?(i |that i )?(don't|dont|do not|haven't|havent) (own|got|have)( yet)?\b|\b(don't|dont) mind buying( (a few|some|more))?\b/g,
    () => {
      out.src = { own: true, wish: !!out.src?.wish, any: true };
    }
  );
  eat(
    /\b(only )?(from |using |with |out of )(just |only )?(my|the) (own )?(cards|collection)( i own| i have)?\b|\b(cards )?i (already )?(own|have|'ve got)\b/g,
    () => {
      out.src = out.src || { own: true, wish: false, any: false };
    }
  );
  /* how big */
  eat(/\b(40|forty)[ -]?(cards?)?\b/g, () => (out.size = 40));
  eat(/\b(60|sixty)[ -]?(cards?)?\b/g, () => (out.size = 60));
  eat(/\b(commander|edh|100[ -]?(cards?)?)\b/g, () => (out.size = 100));
  /* colours: named, by guild, or ruled out */
  const cw = Object.keys(COLWORD).join("|");
  eat(
    new RegExp(
      `\\b(no|not|without|except|avoid|avoiding|never) (any )?((${cw})\\b(,? ?(or|and|/)? ?(${cw})\\b)*)`,
      "g"
    ),
    (m, a, b, l) =>
      add(
        out.not,
        l.match(new RegExp(cw, "g")).map(w => COLWORD[w])
      )
  );
  eat(new RegExp(`\\b(${Object.keys(GUILD).join("|")})\\b`, "g"), m => add(out.cols, [...GUILD[m]]));
  eat(new RegExp(`\\b(?:mono[ -]?)?(${cw})s?\\b`, "g"), (m, c) => add(out.cols, [COLWORD[c]]));
  eat(
    / ([wubrg]{2,3}|[wubrg](\/[wubrg])+)(?= )/g,
    m => new Set(m.replace(/[ /]/g, "")).size > 1 && add(out.cols, [...m.replace(/[ /]/g, "").toUpperCase()])
  );
  /* how it should play */
  eat(
    /\b((more|lots of|some|a bit of|plenty of) )?(control|controlling)( (of )?(the )?(board|game))?( heavy)?\b/g,
    () => (out.play = "control")
  );
  eat(
    /\b(more|lots of|loads of|plenty of|extra|heavy on|full of) (removal|kill spells?)\b|\bremoval( heavy)?\b|\bkill(s|ing)? (everything|anything|stuff|things|their (creatures|stuff))\b/g,
    () => {
      out.style.rem = 4;
      out.says.push("extra removal");
    }
  );
  eat(/\b(more|lots of|loads of|plenty of|extra|full of) creatures\b/g, () => {
    out.style.cre = 6;
    out.says.push("extra creatures");
  });
  eat(
    /\b(fast|faster|quick|speedy|aggro|aggressive|cheap|cheaper|low ?-?curve|rush)( (to play|curve|creatures|cards))?\b/g,
    () => {
      out.play = "fast";
    }
  );
  /* the theme: everything that means something to 08-synergy.js, in their words */
  s = s.replace(/ +/g, " ");
  const spare = [];
  out.plan = planOf(s, false, spare);
  if (!out.play && out.plan.includes("ramp")) out.play = "big";
  let left = spare.filter(w => w.length > 1 && !FILLER.has(w) && !/^\d+$/.test(w));
  /* what's left may be a card of theirs to build around */
  if (left.length) {
    const q = left.join(" "),
      P = [...sourcePool({ own: true }).values()].filter(x => !isLand(x.it.card)),
      hit =
        P.find(x => fname(x.name) === q) ||
        (q.length > 3 &&
          P.filter(x => new RegExp(`(^|[^a-z])${q.replace(/[^a-z0-9' ]/g, ".")}`).test(fname(x.name))).sort(
            (a, b) => a.name.length - b.name.length
          )[0]);
    if (hit) {
      out.around = hit.name;
      left = [];
      if (!out.plan.length) out.plan = plansOfCard(hit.it.card).slice(0, 1);
      add(out.cols, hit.it.card.colors);
    }
  }
  out.odd = left;
  out.cols = colSort(out.cols.filter(c => !out.not.includes(c)));
  out.theme = out.plan.map(themeWord).join(", ");
  return out;
}
/* the plans a single card points to: what it rewards first, then what it is */
function plansOfCard(c) {
  const syn = c.syn || [],
    pay = syn.filter(k => k.endsWith("*") && k !== "@*").map(k => k.slice(0, -1)),
    own_ =
      (/\bCreature\b/.test(c.type) &&
        c.type
          .split(" — ")[1]
          ?.split(/[ /]+/)
          .filter(w => TRIBEOF.has(w.toLowerCase()))
          .map(w => "@" + w)) ||
      [],
    make = syn.filter(k => k.endsWith("+")).map(k => k.slice(0, -1));
  return [...new Set([...pay.filter(k => k !== "blink"), ...make.filter(k => k !== "blink"), ...own_])];
}
/* the request read back, so it's plain what you're about to get */
function askSays(a, f) {
  const bits = [
    f.cols.length ? f.cols.map(c => CNAME[c].toLowerCase()).join(" and ") : "your best colours",
    a.plan.length
      ? a.plan
          .map(k => planName(k).replace(/^[A-Z](?=[a-z])/, k[0] === "@" ? "$&" : x => x.toLowerCase()))
          .join(" and ")
      : "",
    a.around ? `built around ${a.around.split(" // ")[0]}` : "",
    ...[f.play || a.play].filter(k => k && k !== "bal").map(k => PLAYS[k].n.toLowerCase()),
    ...a.says,
    a.not.length ? `no ${a.not.map(c => CNAME[c].toLowerCase()).join(" or ")}` : "",
    f.size === 100 ? "100-card Commander deck" : `${f.size} cards`,
  ].filter(Boolean);
  const t = bits.join(" · ");
  return t[0].toUpperCase() + t.slice(1);
}
/* the request, built */
function buildAsk(f, src) {
  const a = readAsk(f.theme),
    play = f.play || a.play || "bal",
    d = buildDeck(f.cols, a.theme || a.odd.join(" "), f.size, src, {
      ...PLAYS[play].s,
      ...a.style,
      not: a.not,
      must: a.around,
    });
  d.play = play;
  const what = a.plan.length ? a.plan.map(planName).join(" & ") : a.around ? "" : a.odd.join(" ");
  d.name = (
    a.around && !what
      ? a.around.split(/,| \/\/ /)[0]
      : `${d.cols.map(c => CNAME[c]).join("-") || "Colourless"} ${what ? what[0].toUpperCase() + what.slice(1) : "deck"}`
  )
    .trim()
    .slice(0, 40);
  return d;
}

/* ---------- Adjusting a deck ---------- */
const fitVal = f =>
  f.base +
  Math.min(
    6,
    f.h.reduce((a, h) => a + (h.m ? 4 : 0) + (h.p ? 4 : 0), 0)
  ) +
  (f.rem ? 2.5 : 0) +
  (f.draw ? 1.2 : 0) +
  (f.cre ? 0.8 : 0) +
  (f.b === 2 || f.b === 3 ? 0.3 : 0);
const ADJ = {
  rem: { n: "Removal", ok: f => f.rem, none: "removal" },
  cheap: { n: "Cheap cards", ok: f => f.b <= 2, none: "cheap cards" },
  draw: { n: "Card draw", ok: f => f.draw, none: "card draw" },
  cre: { n: "Creatures", ok: f => f.cre, none: "creatures" },
  big: { n: "Big creatures", ok: f => f.cre && f.b >= 5, none: "big creatures" },
};
const adjKind = (k, d) => {
  if (ADJ[k]) return ADJ[k];
  const p = planOf(d.theme)[+k.slice(1)];
  if (!p) return null;
  const i = +k.slice(1),
    n = planName(p);
  return { n, ok: f => f.h[i]?.m || f.h[i]?.p, none: p[0] === "@" ? n : "cards for that" };
};
/* your cards that could go in, with how many copies are free, and the deck's own cards */
function bench(d) {
  const plan = planOf(d.theme),
    P = sourcePool({ own: true }), // only what you own: a tap never adds something you'd have to buy
    inD = new Map(d.cards.map(o => [fname(o.name), o]));
  return {
    plan,
    subs: [...P.values()]
      .filter(x => !isLand(x.it.card) && goesIn(x.it.card, d) && safe(x.it.card) && !(d.size === 100 && x.it.card.cx))
      .map(x => {
        const o = inD.get(fname(x.name));
        return { ...sizeUp(x, plan), o, free: Math.min(maxCopies(d, x.it.card), x.owned) - (o?.n || 0) };
      })
      .filter(f => f.free > 0),
    deck: d.cards
      .map(o => ({ o, c: cardOf(o, P) }))
      .filter(r => r.c && !isLand(r.c) && r.o.why !== "Commander")
      .map(r => ({
        ...sizeUp(
          { name: r.o.name, owned: r.o.n, it: { card: r.c, finish: "nonfoil", cond: "Near Mint", qty: 1 } },
          plan
        ),
        o: r.o,
      })),
  };
}
const putIn = (d, f, n) => {
  const o = d.cards.find(x => fname(x.name) === fname(f.x.name));
  if (o) o.n += n;
  else d.cards.push({ name: f.x.name, cid: f.c.id, n, why: whyOf(f.c, d.theme) });
  DCARD.set(f.c.id, f.c);
};
const takeOut = (d, name, n) => {
  const o = d.cards.find(x => x.name === name);
  if (o && (o.n -= n) <= 0) d.cards = d.cards.filter(x => x !== o);
};
/* Up to three cards the deck needs least make way for the best of what was asked for. Returns what moved, or null. */
function adjustDeck(d, kind) {
  const K = adjKind(kind, d);
  if (!K) return null;
  const { subs, deck } = bench(d),
    ins = subs.filter(K.ok).sort((a, b) => fitVal(b) - fitVal(a) || a.b - b.b),
    outs = deck
      .filter(f => !K.ok(f) && (kind !== "cheap" || f.b >= 4))
      .sort((a, b) => (kind === "cheap" ? b.b - a.b : 0) || fitVal(a) - 0.12 * a.b - (fitVal(b) - 0.12 * b.b)),
    total = deckInfo(d).total,
    went = [],
    came = [],
    note = (l, name) => {
      const r = l.find(x => x[0] === name);
      if (r) r[1]++;
      else l.push([name, 1]);
    };
  const slots = outs.flatMap(f => Array(f.o.n).fill(f)),
    news = ins.flatMap(f => Array(f.leg ? 1 : Math.min(2, f.free)).fill(f));
  for (let i = 0; i < 3 && news[i]; i++) {
    if (total + i >= d.size) {
      if (!slots.length) break;
      const o = slots.shift();
      takeOut(d, o.o.name, 1);
      note(went, o.o.name);
    }
    putIn(d, news[i], 1);
    note(came, news[i].x.name);
  }
  return came.length ? { came, went } : null;
}
/* the four best stand-ins for one card: doing the same job, at about the same cost */
function swapsFor(d, name) {
  const { subs, deck } = bench(d),
    f = deck.find(x => x.o.name === name);
  if (!f) return [];
  const like = g =>
    fitVal(g) +
    (f.rem && g.rem ? 3 : 0) +
    (f.draw && g.draw ? 1.5 : 0) +
    (f.ramp && g.ramp ? 1.5 : 0) +
    (f.cre === g.cre ? 2 : 0) +
    f.h.reduce((a, h, i) => a + ((h.m && g.h[i].m) || (h.p && g.h[i].p) ? 2 : 0), 0) -
    Math.abs(f.b - g.b) * 0.9;
  return subs
    .filter(g => fname(g.x.name) !== fname(name))
    .sort((a, b) => like(b) - like(a))
    .slice(0, 4);
}

/* ---------- Ask your own AI ---------- */
/* What your cards say, word for word, for the message to your AI. The collection itself only keeps what cards are for, so
   the words are kept apart: noted whenever a card comes from Scryfall anyway (the daily price refresh brings all of yours),
   and stored on the device, so the message is usually ready at once. */
const RTXT = new Map();
let rtxtTimer = 0,
  rtxtKept = "",
  rtxtBack = null;
function noteText(c) {
  if (!c?.id || (c.oracle_text === undefined && !c.card_faces)) return;
  RTXT.set(
    c.id,
    [c.oracle_text, ...(c.card_faces || []).map(f => f.oracle_text)]
      .filter(Boolean)
      .join(" // ")
      .replace(/ ?\([^)]*\)/g, "")
      .replace(/\s*\n+\s*/g, " / ")
      .trim()
  );
  clearTimeout(rtxtTimer);
  rtxtTimer = setTimeout(keepTexts, 3000);
}
function keepTexts() {
  const l = [...new Set(own().map(i => i.card.id))].filter(id => RTXT.has(id)).map(id => [id, RTXT.get(id)]),
    sig = me_() + l.length + ":" + l.reduce((a, [, t]) => a + t.length, 0);
  if (!l.length || sig === rtxtKept) return;
  rtxtKept = sig;
  dPut("rules", l);
}
/* the kept copy, read back once per account */
function textsBack() {
  const who = me_();
  if (rtxtBack?.who !== who)
    rtxtBack = {
      who,
      p: dGet("rules").then(l => {
        for (const [id, t] of l || []) if (!RTXT.has(id)) RTXT.set(id, t);
      }),
    };
  return rtxtBack.p;
}
const noText = cards => cards.filter(c => !RTXT.has(c.id) && /^[0-9a-f-]{36}$/i.test(c.id));
async function fetchTexts(cards) {
  const j = await api("/cards/collection", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifiers: cards.map(c => ({ id: c.id })) }),
  });
  (j.data || []).forEach(noteText);
  for (const c of cards) if (!RTXT.has(c.id)) RTXT.set(c.id, c.job || ""); // Scryfall doesn't know it: don't ask again
}
/* with a commander chosen, only what could go in its deck is worth sending */
const aiCards = (cols, lead) =>
  [...pool().values()]
    .filter(
      x =>
        (!lead || within(x.it.card, [...ciOf(lead)])) &&
        !notDeck(x.it.card) &&
        !isBasic(x.it.card) &&
        (!cols.length ||
          (isLand(x.it.card)
            ? landFits(x.it.card, cols) || !(x.it.card.pm || []).some(k => k !== "C")
            : fits(x.it.card, cols)))
    )
    .sort((a, b) => a.name.localeCompare(b.name));
function aiText(want, cols, size, play = "bal", { lead = null, level = 2 } = {}) {
  const cmd = size === 100,
    who = cmd && lead ? lead.name.split(" // ")[0] : "",
    l = aiCards(cols, cmd ? lead : null),
    land = aimOf(size).land;
  return `I play casual Magic: The Gathering at home with friends (no format, no banned list). Help me build a deck from cards I already own. They're all listed below.

What I want: ${want.trim() || (who ? `The best deck you can build around ${who}. Tell me what it's trying to do.` : cmd ? "I'm not sure yet. Suggest three commanders from my list that my cards would suit, say what's fun about each, and ask me which one I'd like." : "I'm not sure yet. Suggest three different decks my cards could make, say what's fun about each, and ask me which one I'd like.")}${cmd ? `${who ? `\n\nThe commander is ${who}. Build around what it does.` : ""}\n\nHow strong it should be: ${LVLS[level].ai} Cards marked "Game Changer" in my list are the official ones; go by that, not by memory. If my cards can't reach that level, say so.` : ""}${PLAYS[play].ai ? "\n\nHow I want it to play: " + PLAYS[play].ai : ""}

How to help:
- Only use cards from my list, and never more copies than the number in front of each. Basic lands are free: use as many as you need.
- My list says what each card does. Go by that, not by memory.
- It also says how rare each card is. Lean towards my rares and mythics where they suit the deck, since they're usually the stronger cards, and don't fill up on weak commons while a better card sits in my list. If you leave out one that looks like an obvious fit, tell me why.
${
  size === 100
    ? `- It's for Commander: exactly 100 cards including the commander, with about ${land} lands. One copy of each card except basic lands. ${who ? `Every card in my list already fits ${who}'s colours.` : "The commander is a legendary creature from my list, and every card has to fit its colour identity (every mana symbol in its cost or text)."} Include around 10 cards that make extra mana, 10 that draw cards and 8 to 10 that deal with their creatures.`
    : `- ${size} cards in total, with about ${land} lands. No more than 4 of any card except basic lands.`
}
- Tell me simply why you picked the main cards. If I ask for changes, make them and give me the whole list again.
- Every time you give me a deck, finish with the full list in one code block, one card per line, exactly like this, so I can paste it into my app:

\`\`\`
Deck: Name of the deck
${size === 100 ? `Commander: ${who || "The Commander's Name"}\n1 First Card Name` : "2 First Card Name"}
1 Second Card Name
${land} Swamp
\`\`\`

My cards (how many I own, name, cost, type, rarity, what it does):
${l
  .map(
    ({ name, owned, it: { card: c } }) =>
      `${owned} ${name} | ${c.mc ? c.mc + " | " : ""}${c.type.replace(/ — /g, " - ")}${c.pt ? " " + c.pt : ""} | ${c.rarity || "common"}${cmd && isGC(c) ? " | Game Changer" : ""} | ${RTXT.get(c.id) || c.job || ""}`
  )
  .join("\n")}
`;
}
/* An AI's answer, however it laid it out, to "2 Card Name" lines. Reads the last code block that looks like a deck; without
   one, any line that starts with a number and names a card. Names are matched to your own cards first, so a dropped comma
   or a curly apostrophe doesn't matter. */
function readAnswer(text) {
  const P = pool(),
    flat = t =>
      t
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, " ")
        .trim(),
    mine = new Map();
  for (const x of P.values())
    for (const n of [x.name, ...x.name.split(" // ")]) mine.set(flat(n), x.name.split(" // ")[0]);
  for (const b of Object.values(BASIC)) mine.set(flat(b), b);
  const rows = (t, strict) => {
    const got = new Map();
    let name = "",
      cmd = "",
      side = false;
    for (let line of t.split(/\r?\n/)) {
      line = line
        .replace(/[*_`]+/g, "")
        .replace(/^[\s>•·|-]+/, "")
        .replace(/[\s|]+$/, "")
        .trim();
      const nm = line.match(/^(?:#+ *)?(?:deck(?: name)?|name) *: *(.{2,60})$/i);
      if (nm) {
        name = name || nm[1].trim();
        continue;
      }
      const cm = line.match(/^(?:#+ *)?commander *: *(?:1 *x? +)?(.{2,80})$/i);
      if (cm) {
        const n = [cm[1], cm[1].split(" (")[0]].map(x => x.trim());
        cmd = cmd || mine.get(flat(n[0])) || mine.get(flat(n[1])) || n[1];
        continue;
      }
      if (/^#* *(sideboard|maybeboard|swaps?|alternatives?)\b/i.test(line)) side = true;
      const m = line.match(/^(?:\d{1,2}[.)] +)?(\d{1,2}) *(?:[x×](?= |$))? *\|? *([^\d\s].+)$/i) || null,
        tail = m ? null : line.match(/^(.{2,60}?) +(?:[x×] *(\d{1,2})|\((\d{1,2})\))$/i);
      if (side || (!m && !tail)) continue;
      const n = Math.min(99, +(m ? m[1] : tail[2] || tail[3])),
        raw = (m ? m[2] : tail[1]).trim();
      /* try the whole of it, then stop at the first thing that looks like a comment */
      const tries = [
        raw,
        ...[" | ", " // ", " – ", " — ", " - ", " (", " [", ": ", " / ", " {"]
          .filter(k => raw.includes(k))
          .map(k => raw.slice(0, raw.indexOf(k))),
      ]
        .map(x => x.trim())
        .filter(x => x.length > 1);
      const own_ = tries.map(x => mine.get(flat(x))).find(Boolean),
        guess = tries.sort((a, b) => a.length - b.length)[0];
      if (tail && !own_) continue; // "Creatures (4)" is a heading
      if (
        !n ||
        (!own_ &&
          (guess.length > 45 ||
            (!strict &&
              !/^([A-Z][^ ]*|of|the|a|an|and|to|in|from|with|for|into|at|on|\/\/)( ([A-Z][^ ]*|of|the|a|an|and|to|in|from|with|for|into|at|on|\/\/))*$/.test(
                guess
              ))))
      )
        continue;
      const k = own_ || guess;
      got.set(k, strict ? (got.get(k) || 0) + n : Math.max(got.get(k) || 0, n)); // out of a block, a card may be mentioned twice
    }
    return { name, got, cmd };
  };
  const blocks = [...String(text).matchAll(/```[^\n]*\n([\s\S]*?)(?:```|$)/g)]
    .map(m => rows(m[1], true))
    .filter(r => r.got.size >= 4);
  const r = blocks.pop() || rows(String(text), false),
    named = r.name || (String(text).match(/^[#*\s]*deck(?: name)? *: *(.{2,60})$/im) || [])[1] || "";
  /* the headings importDeck knows from every other site's lists */
  const list = [...r.got].filter(([k]) => fname(k) !== fname(r.cmd || "")).map(([k, n]) => `${n} ${k}`);
  return {
    name: named.replace(/[*_`#]/g, "").trim(),
    list: r.cmd && list.length ? ["Commander", "1 " + r.cmd, "Deck", ...list] : list,
  };
}
