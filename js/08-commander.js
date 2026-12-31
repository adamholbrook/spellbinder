/* Commander: 100 cards, one of each, led by a legendary creature. Choosing who leads, building round them, and a rough
   guide to how strong the result is.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* What a card needs to remember for Commander, read when it's fetched (see slim) and left out when there's nothing to say.
   ci: its colour identity, every colour in its cost or its text. led: it can lead a deck. cx: not allowed in Commander.
   pw: what makes it a card people groan at. */
/* Wizards' Game Changers: the 59 cards that decide a deck's level, as announced on 14 December 2026. Kept here by name because
   Scryfall can search for them but doesn't promise to mark them on a card; the weekly keyword check compares the two. */
const FASTMANA = new Set(
    "ancient tomb|chrome mox|gaea's cradle|gemstone caverns|grim monolith|lion's eye diamond|mana vault|mishra's workshop|mox amber|mox diamond|mox opal|serra's sanctum".split(
      "|"
    )
  ),
  GAMECH = new Set([
    ...FASTMANA,
    ..."aura shards|braids, cabal minion|cyclonic rift|drannith magistrate|farewell|fierce guardianship|force of will|glacial chasm|grand arbiter augustin iv|humility|narset, parter of veils|notion thief|opposition agent|orcish bowmasters|teferi's protection|tergrid, god of fright|the tabernacle at pendrell vale|crop rotation|demonic consultation|demonic tutor|enlightened tutor|entomb|gamble|gifts ungiven|imperial seal|intuition|mystical tutor|natural order|survival of the fittest|tainted pact|vampiric tutor|worldly tutor|bolas's citadel|field of the dead|griselbrand|jeska's will|mana drain|necropotence|rhystic study|seedborn muse|smothering tithe|sylvan primordial|the one ring|ad nauseam|displacer kitten|thassa's oracle|underworld breach".split(
      "|"
    ),
  ]);
const isGC = c => GAMECH.has(fname(c.name)),
  isFast = c => FASTMANA.has(fname(c.name)),
  isWipe = c => /^Board wipe/.test(c.job || "");
function cmdOf(c) {
  const type = (c.type_line || "").split(" // ")[0],
    face = c.card_faces?.[0] || {},
    txt = [c.oracle_text, ...(c.card_faces || []).map(f => f.oracle_text)]
      .filter(Boolean)
      .join("\n")
      .replace(/\([^)]*\)/g, ""),
    power = parseInt(c.power ?? face.power),
    led =
      (/\bLegendary\b/.test(type) &&
        (/\bCreature\b/.test(type) || (/\b(Vehicle|Spacecraft)\b/.test(type) && (c.power ?? face.power) != null))) ||
      /\bcan be your commander\b/i.test(txt),
    pw = [];
  if (
    [...txt.matchAll(/search(?:es)? your library for ([^.]*?)\bcards?\b/gi)].some(
      m => !/\b(lands?|plains|island|swamp|mountain|forest|gate|desert|cave)\b/i.test(m[1])
    )
  )
    pw.push("tutor");
  if (/\btakes? (an|two|\w+) extra turns?\b/i.test(txt)) pw.push("turn");
  if (
    txt
      .split(/[.\n]/)
      .some(s =>
        /\b(destroy|exile)s? all (?!nonland)([^.]*\band )?(\w+ )?lands\b|\bsacrifices? (all|four|five|six|seven|eight|ten|x) lands\b/i.test(
          s
        )
      )
  )
    pw.push("lands");
  if (/\bannihilator\b/i.test(txt) || power >= 10) pw.push("huge");
  return {
    ...(c.color_identity
      ? {
          ci: COLKEY.split("")
            .filter(k => c.color_identity.includes(k))
            .join(""),
        }
      : {}),
    ...(led ? { led: 1 } : {}),
    ...(c.legalities && !/^(legal|restricted)$/.test(c.legalities.commander || "legal") ? { cx: 1 } : {}),
    ...(pw.length ? { pw } : {}),
  };
}
/* a card saved before that was kept: the nearest thing, from its colours, its cost and the mana it makes */
const canLead = c =>
  c.led || (c.rv !== ROLE_V && /\bLegendary\b/.test(c.type) && /\bCreature\b/.test(c.type.split(" // ")[0])); // not read yet: go by its type
const ciOf = c =>
  c.ci ??
  COLKEY.split("")
    .filter(k => c.colors.includes(k) || (c.mc || "").includes(k) || (isLand(c) && (c.pm || []).includes(k)))
    .join("");
const within = (c, cols) => [...ciOf(c)].every(k => cols.includes(k));
const leadersOf = d => (d.size === 100 ? d.cards.filter(o => o.why === "Commander") : []);
/* does this card belong in this deck, by colour? A commander is stricter: its text counts, not just its cost */
const goesIn = (c, d) =>
  d.size === 100 && (d.cols.length || leadersOf(d).length)
    ? within(c, d.cols)
    : isLand(c)
      ? landFits(c, d.cols)
      : fits(c, d.cols);
/* a land worth a slot: it makes at least one of the deck's colours, or fetches one */
const cmdLand = (c, cols) =>
  isLand(c) &&
  !isBasic(c) &&
  within(c, cols) &&
  ((c.pm || []).some(k => cols.includes(k)) ||
    (c.syn || []).some(s => s === "fetch" || (s.startsWith("fetch:") && [...s.slice(6)].some(k => cols.includes(k)))) ||
    (!cols.length && (c.pm || []).includes("C")));
const PAIRKW = /^(partner|friends forever|doctor's companion|character select)/i;
const canPair = (a, b) => {
  const kw = (c, re) => (c.kw || []).some(k => re.test(k)),
    bg = (x, y) => kw(x, /^choose a background/i) && /\bBackground\b/.test(y.type);
  return (kw(a, PAIRKW) && kw(b, PAIRKW)) || bg(a, b) || bg(b, a);
};

/* ---------- Who can lead ---------- */
/* Every legend in the chosen cards, with how much of the rest goes with it. Each plan is checked against the whole
   collection once, however many legends want it, so this is quick even with a couple of thousand cards. */
function findLeaders(src, want = {}) {
  const all = [...sourcePool(src).values()].filter(x => !isLand(x.it.card) && !x.it.card.cx && safe(x.it.card)),
    hits = new Map(),
    on = (k, l) => {
      if (!hits.has(k))
        hits.set(
          k,
          new Set(
            all.filter(x => {
              const h = half(x.it.card, k);
              return h.m || h.p;
            })
          )
        );
      return l.filter(x => hits.get(k).has(x));
    };
  const out = [];
  for (const x of all) {
    const c = x.it.card;
    if (!canLead(c)) continue;
    const cols = [...ciOf(c)];
    if ((want.cols || []).some(k => !cols.includes(k))) continue;
    const mates = all.filter(y => y !== x && within(y.it.card, cols)),
      pays = new Set((c.syn || []).filter(s => s.endsWith("*")).map(s => s.slice(0, -1))),
      plans = (want.plan?.length ? want.plan : plansOfCard(c))
        .map(k => {
          const l = on(k, mates);
          return { k, l, s: Math.min(l.length, 30) * (pays.has(k) ? 1.7 : 1) };
        })
        .filter(p => p.l.length >= 5)
        .sort((a, b) => b.s - a.s);
    /* a second plan only if it's something the commander asks for too */
    const plan = plans.filter((p, i) => !i || want.plan?.length || (pays.has(p.k) && p.l.length >= 8)).slice(0, 2),
      with_ = [...new Set(plan.flatMap(p => p.l))];
    if (want.plan?.length && !plan.length) continue;
    out.push({
      x,
      cols,
      plan: plan.map(p => p.k),
      with: with_,
      fit: mates.length,
      short: Math.max(0, SPELLS100 - mates.length),
      /* how much goes with it, how much of that rewards the plan, and whether there's a whole deck there; more than two
         colours is harder to cast on time, so between equals the simpler one comes first */
      score:
        45 * Math.min(1, with_.length / 45) +
        15 * Math.min(1, with_.filter(y => plan.some(p => half(y.it.card, p.k).p)).length / 12) +
        40 * Math.min(1, mates.length / SPELLS100) +
        (plan[0] && pays.has(plan[0].k) ? 10 : 0) +
        ({ mythic: 5, rare: 3, uncommon: 1 }[c.rarity] || 0) -
        Math.max(0, cols.length - 2) * 5,
    });
  }
  return out.sort((a, b) => b.score - a.score || a.x.name.localeCompare(b.x.name));
}
/* the three best with a whole deck behind them, for "Your collection says…". Worked out again only when your cards change */
let BESTL = null;
function bestLeaders() {
  const sig = ownSig() + S.updated;
  if (BESTL?.sig !== sig)
    BESTL = {
      sig,
      list: findLeaders({ own: true })
        .filter(l => !l.short)
        .slice(0, 3),
    };
  return BESTL.list;
}
const SPELLS100 = 99 - 37; // what's left after the commander and the lands

/* ---------- Building round them ---------- */
/* How strong you want it, by Wizards' levels: what each allows, and how it's put to your own AI */
const LVLS = {
  2: {
    n: "Relaxed",
    d: "No Game Changers, and two board wipes at most. Fair against most shop-bought decks.",
    gc: 0,
    fast: 0,
    ai: "Relaxed (Wizards' bracket 2, Battlecruiser): no Game Changers, no two-card combos, nothing that destroys everyone's lands, at most one extra-turn card and at most two board wipes. It should be fair against a shop-bought deck, and nobody should be knocked out early.",
  },
  3: {
    n: "Step up",
    d: "Up to three Game Changers, but no fast mana.",
    gc: 3,
    fast: 0,
    ai: "A step up (Wizards' bracket 3, Clash): up to three Game Changers but none that are fast mana, no two-card combos, nothing that destroys everyone's lands, and at most one extra-turn card.",
  },
  4: {
    n: "Strong",
    d: "Up to six Game Changers. Warn people first.",
    gc: 6,
    fast: 3,
    ai: "Strong (Wizards' bracket 4, High-Power): up to six Game Changers, at most three of them fast mana, and combos are fine. Nothing that destroys everyone's lands.",
  },
  5: {
    n: "No limits",
    d: "Everything you've got. Only for a table doing the same.",
    gc: 99,
    fast: 99,
    ai: "No limits (Wizards' bracket 5, Unlimited): the strongest deck my cards can make.",
  },
};
const lvlsHtml = (now, attr, more = "") =>
  `<div class="plays"><div class="seg" role="group" aria-label="How strong should it be?">${Object.entries(LVLS)
    .map(
      ([k, l]) =>
        `<button type="button" data-${attr}="${k}" data-key="${k}" aria-pressed="${+k === now}">${l.n}</button>`
    )
    .join("")}</div><span class="meta">${LVLS[now].d}${more}</span></div>`;
/* the cards a level lets in: the best of each limited kind, up to its limit */
function atLevel(l, level, lead) {
  const L = LVLS[level],
    left = {
      gc: L.gc - isGC(lead),
      fast: L.fast,
      turn: level < 4 ? 1 : 99,
      wipe: level < 3 ? 2 : 99,
    },
    take = (k, yes) => !yes || left[k] > 0;
  return l
    .slice()
    .sort((a, b) => b.base - a.base)
    .filter(f => {
      const pw = f.c.pw || [],
        is = { gc: isGC(f.c), fast: isFast(f.c), turn: pw.includes("turn"), wipe: isWipe(f.c) };
      if (pw.includes("lands") && level < 5) return false;
      if (!Object.keys(is).every(k => take(k, is[k]))) return false;
      for (const k in is) if (is[k]) left[k]--;
      /* asked for something stronger: the cards that make it so are what you want to see in it */
      if (level > 2) f.base += (is.gc ? 5 : 0) + (pw.includes("tutor") ? 2 : 0);
      return true;
    });
}
function buildCmd(o, src, play = "bal", level = 2) {
  const lead = o.x.it.card,
    cols = colSort(o.cols),
    theme = o.plan.map(themeWord).join(", "),
    plan = planOf(theme),
    style = PLAYS[play].s,
    SP = sourcePool(src),
    P = [...SP.values()].filter(y => fname(y.name) !== fname(o.x.name) && !y.it.card.cx),
    landN = aimOf(100).land - (style.fast ? 2 : 0) + (style.big || style.ctl ? 1 : 0),
    { list } = pickSpells(
      atLevel(
        P.filter(y => !isLand(y.it.card) && within(y.it.card, cols) && safe(y.it.card)).map(y => sizeUp(y, plan)),
        level,
        lead
      ),
      plan,
      100,
      style,
      99 - landN
    ),
    pips = {};
  for (const c of [lead, ...list.map(l => l.f.c)])
    for (const k of c.colors) pips[k] = (pips[k] || 0) + Math.max(1, (c.mc || "").split(k).length - 1);
  /* lands that make the most of its colours first; always enough basics left for the ones that fetch them */
  const room = cols.length > 1 ? Math.round(landN * 0.6) : cols.length ? 4 : landN,
    lands = P.filter(y => cmdLand(y.it.card, cols) && (level > 3 || !isGC(y.it.card)))
      .map(y => ({
        y,
        n: (y.it.card.pm || []).filter(k => cols.includes(k)).length || (cols.length > 1 ? cols.length - 0.5 : 0),
      }))
      .filter(l => cols.length < 2 || l.n > 1)
      .sort((a, b) => b.n - a.n || b.y.it.card.pm.length - a.y.it.card.pm.length)
      .slice(0, room);
  return {
    id: "deck:" + uid(),
    kind: "deck",
    name: lead.name.split(" // ")[0].slice(0, 40),
    cols,
    theme,
    play,
    size: 100,
    lands: cols.length ? splitLands(cols, pips, landN - lands.length) : { W: 0, U: 0, B: 0, R: 0, G: 0 },
    cards: [
      { name: lead.name, cid: lead.id, n: 1, why: "Commander" },
      ...list.map(({ f }) => ({ name: f.x.name, cid: f.c.id, n: 1, why: whyOf(f.c, theme) })),
      ...lands.map(({ y }) => ({ name: y.name, cid: y.it.card.id, n: 1, why: landWhy(y.it.card) })),
    ],
    side: [],
    updated: 0,
    fresh: true,
  };
}
/* filling the gaps in a Commander deck starts with the lands, or it'd be a hundred spells and nothing to cast them with */
function fillLands(d) {
  if (d.size !== 100 || !d.cols.length) return 0;
  const I = deckInfo(d),
    n = Math.min(aimOf(100).land - I.lands, d.size - I.total);
  if (n <= 0) return 0;
  const add = splitLands(d.cols, I.cc, n);
  for (const k in add) d.lands[k] += add[k];
  return n;
}
/* a deck's colours are its commander's (or both of them, if they're partners) */
function leadCols(d, P = pool()) {
  const cs = leadersOf(d).map(o => cardOf(o, P));
  return cs.length && cs.every(c => c && c.ci != null)
    ? COLKEY.split("").filter(k => cs.some(c => c.ci.includes(k)))
    : null;
}
function setLeader(d, name) {
  const P = pool(),
    o = d.cards.find(x => x.name === name),
    c = o && cardOf(o, P);
  if (!c) return;
  for (const l of leadersOf(d)) if (!canPair(c, cardOf(l, P) || c)) l.why = whyOf(cardOf(l, P) || c, d.theme);
  o.why = "Commander";
  o.n = 1;
  d.cols = leadCols(d, P) || [...ciOf(c)];
  delete d.auto;
  if (!d.theme) {
    const f = findLeaders({ own: true }).find(l => fname(l.x.name) === fname(name));
    d.theme = (f ? f.plan : plansOfCard(c).slice(0, 1)).map(themeWord).join(", ").slice(0, 60);
  }
  if (d.name === "New deck") d.name = name.split(" // ")[0].slice(0, 40);
}

/* ---------- Choosing one ---------- */
let CMDW = { cols: [], plan: [] }, // what the form asked for, if that's how you got here
  CMDALL = false,
  CMDQ = "",
  CMDLVL = 2, // how strong a deck to build; relaxed unless you say so
  LEADS = null; // {sig, list}
const cmdSrc = () => ideaSrc();
function drawLeaders(v, head, sig) {
  const from = ideaFrom(),
    left = unread();
  /* never judge a collection that's still being read: say how far it's got, and draw this again when it's done */
  if (left && !READFAIL && !offline()) {
    patch(v, `${head("Finding who can lead a deck.")}${readingHtml()}`);
    if (!refreshing) refresh(false);
    return;
  }
  sig += JSON.stringify(CMDW) + left;
  if (LEADS?.sig !== sig) LEADS = { sig, list: findLeaders(cmdSrc(), CMDW) };
  const { list } = LEADS,
    q = CMDQ.trim().toLowerCase(),
    found = q ? list.filter(o => (o.x.name + " " + o.x.it.card.type).toLowerCase().includes(q)) : list,
    show = CMDALL || q ? found.slice(0, 60) : found.slice(0, 9),
    asked = [
      ...(CMDW.cols.length ? [CMDW.cols.map(c => CNAME[c].toLowerCase()).join(" and ")] : []),
      ...CMDW.plan.map(planName),
    ].join(", ");
  patch(
    v,
    `${head(
      list.length
        ? `${plural(list.length, "legendary card")} ${from === "own" ? "you own" : from === "wish" ? "on your wishlist" : "between your cards and your wishlist"} could lead a deck${list.length > 1 ? ", the ones your cards suit best first" : ""}. Pick one and I'll build round it.`
        : "A Commander deck is 100 cards, one of each, led by a legendary creature."
    )}${list.length ? `<div class="cmdlvl"><div class="meta">How strong should it be?</div>${lvlsHtml(CMDLVL, "lvl", esc(ownsGC()))}</div>` : ""}${left ? `<p class="cmdask"><span>${plural(left, "card")} couldn't be read just now, so this may not be quite right.</span> <button type="button" class="linkish" data-cmdread="1">Try again</button></p>` : ""}${asked ? `<p class="cmdask"><span>Only showing ${esc(asked)}.</span> <button type="button" class="linkish" data-cmdclear="1">Show them all</button></p>` : ""}${
      list.length > 9
        ? `<input type="search" id="cmdQ" class="cmdq" placeholder="Find a commander" aria-label="Find a commander" value="${esc(CMDQ)}" autocomplete="off">`
        : ""
    }${
      show.length
        ? `<div class="ideas">${show.map(o => leaderHtml(o, list.indexOf(o))).join("")}</div>${found.length > show.length ? `<p class="cmdmore"><button type="button" data-cmdmore="1">Show ${found.length > 60 ? "more" : `all ${found.length}`}</button></p>` : ""}<p class="meta idfoot">"Go with it" counts cards in its colours that do what it wants. New to Magic? A 60-card deck is the best place to start.</p>`
        : `<div class="idnone"><p><b>${q ? "No commander by that name here." : asked ? "None of your legends match that." : "No legendary creatures here yet."}</b></p><p class="meta">${q || asked ? "Try something else, or show them all." : from === "wish" ? "Try Both above, to include the cards you own." : "Keep an eye out for one as you open packs."}</p></div>`
    }`
  );
  if ($("cmdQ"))
    $("cmdQ").oninput = e => {
      CMDQ = e.target.value;
      drawIdeas();
    };
}
function readingHtml() {
  const of = READ?.of || unread(),
    n = READ?.n || 0,
    pc = of ? Math.floor((100 * n) / of) : 0;
  return `<div class="aiload busy" id="cmdLoad"><b role="status">Reading your cards… ${pc}%</b><div class="idbar" role="progressbar" aria-label="Reading your cards" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pc}"><i style="width:${Math.max(3, pc)}%"></i></div><span class="meta">${n.toLocaleString("en-GB")} of ${of.toLocaleString("en-GB")} so far. It only has to do this once, then it's instant.</span></div>`;
}
/* called as each batch of cards lands, and once more at the end */
function drawReading() {
  if (!$("deckDlg").open) return;
  const box = $("cmdLoad");
  if (box && READ) box.outerHTML = readingHtml();
  else if (box) drawIdeas();
  else if (!READ && DK?.size === 100) drawKeep(true); // its strength was waiting for this
}
/* why asking for more might not change anything: it takes Game Changers to get there */
function ownsGC() {
  if (CMDLVL < 3) return "";
  const l = [
    ...new Set([...sourcePool(cmdSrc()).values()].filter(x => isGC(x.it.card)).map(x => x.name.split(" // ")[0])),
  ];
  return l.length
    ? ` You have ${l.length === 1 ? "one" : l.length}: ${l.slice(0, 4).join(", ")}${l.length > 4 ? "…" : ""}. ${l.length === 1 ? "It only goes" : "They only go"} in a deck of the right colours.`
    : " You don't have any, so whatever you build will still count as level 2.";
}
function leaderHtml(o, i) {
  const c = o.x.it.card,
    fr = o.cols.map(k => DCOL[k]),
    art = artOf(c.img),
    rank = { mythic: 3, rare: 2, uncommon: 1 },
    pays = x => o.plan.some(k => half(x.it.card, k).p),
    stars = o.with
      .filter(x => x.it.card.img)
      .sort((a, b) => pays(b) - pays(a) || (rank[b.it.card.rarity] || 0) - (rank[a.it.card.rarity] || 0))
      .slice(0, 4);
  return `<button type="button" class="idea" data-lead="${i}" data-key="${esc(c.id)}" style="--f1:${fr[0] || "#8d8ca0"};--f2:${fr[fr.length - 1] || "#8d8ca0"}">
    <span class="idart">${art ? `<img src="${esc(art)}" alt="" loading="lazy">` : ""}<span class="dpips">${o.cols.map(msym).join("") || '<span class="dcless">Colourless</span>'}</span></span>
    <span class="idb"><b class="idn">${esc(c.name.split(" // ")[0])}</b><span class="idt">${
      o.with.length
        ? `${plural(o.with.length, "card")} go${o.with.length === 1 ? "es" : ""} with it: ${esc(o.plan.map(planName).join(" and "))}.`
        : "Nothing in particular goes with it yet, so it'd be your best cards in its colours."
    }</span>
    <span class="idc" aria-hidden="true">${stars.map(x => `<img src="${esc(x.it.card.img)}" alt="" loading="lazy">`).join("")}</span>
    <span class="meta idk">${plural(o.fit, "card")} in its colours</span>
    ${o.x.wished && o.x.wished === o.x.owned ? '<span class="meta idneed">⭐ On your wishlist</span>' : ""}
    ${o.short ? `<span class="meta idthin">${plural(o.short, "card")} short of a full deck</span>` : '<span class="meta idok">✓ Enough for a full deck</span>'}</span></button>`;
}
/* taps on the commander page and on the commander in a deck. True when it was one of these */
function cmdTap(ds, d) {
  const open = o => {
    LEADS.y = $("deckView").scrollTop;
    DK = buildCmd(o, cmdSrc(), dkForm.play, CMDLVL);
    DK.dirty = true;
    DKSEL = "";
    drawDeck();
    $("deckView").scrollTop = 0;
  };
  if (ds.lead) LEADS?.list[+ds.lead] && open(LEADS.list[+ds.lead]);
  else if (ds.lvl) {
    CMDLVL = +ds.lvl;
    drawIdeas();
  } else if (ds.ailvl) {
    AIQ.lvl = +ds.ailvl;
    drawAI();
  } else if (ds.cmdread) {
    READFAIL = false;
    drawIdeas();
  } else if (ds.cmdmore) {
    CMDALL = true;
    drawIdeas();
  } else if (ds.cmdclear) {
    CMDW = { cols: [], plan: [] };
    drawIdeas();
  } else if (ds.cmdgo) openLeaders();
  else if (ds.cmdset && d) {
    setLeader(d, ds.cmdset);
    drawKeep();
  } else if (ds.cmdoff && d) {
    const o = d.cards.find(x => x.name === ds.cmdoff);
    if (o) o.why = whyOf(cardOf(o, pool()) || { type: "", colors: [], kw: [] }, d.theme) || "Legend";
    drawKeep();
  } else return false;
  return true;
}
function openLeaders(want = {}, src = "own") {
  dkForm.size = 100;
  openDeckPage("ideas", { want: { cols: want.cols || [], plan: want.plan || [] }, src });
}
/* "Build deck" on the form with Commander chosen: straight to it if you named one, otherwise the ones that match */
function askCmd(f, s) {
  const a = readAsk(f.theme),
    from = s.own && s.wish ? "both" : s.wish ? "wish" : "own",
    src = { own: from !== "wish", wish: from !== "own", any: false },
    o = a.around && findLeaders(src).find(l => fname(l.x.name) === fname(a.around));
  if (o) return buildCmd(o, src, f.play, CMDLVL);
  openLeaders({ cols: f.cols.slice(), plan: a.plan }, from);
  return null;
}

/* ---------- The commander in a deck ---------- */
function cmdHtml(d, I) {
  if (d.size !== 100) return "";
  const led = I.rows.filter(r => r.why === "Commander"),
    could = I.rows.filter(r => r.c && canLead(r.c) && r.why !== "Commander"),
    key = r => "d:" + d.cards.findIndex(c => c.name === r.name),
    pairs = led.length === 1 && led[0].c ? could.filter(r => canPair(led[0].c, r.c)) : [],
    make = l =>
      l
        .slice(0, 8)
        .map(
          r =>
            `<button type="button" data-cmdset="${esc(r.name)}">👑 ${esc(r.name.split(" // ")[0].split(",")[0])}</button>`
        )
        .join("");
  return `<div class="dsec dcmd dt-cards"><h3>Commander</h3>${
    led.length
      ? led
          .map(r =>
            dRow(
              { ...r, why: r.c ? `Leads the deck · ${r.c.job || r.c.type}` : "Leads the deck" },
              `<button type="button" data-cmdoff="${esc(r.name)}" aria-label="Choose a different commander">Change</button>`,
              key(r)
            )
          )
          .join("") +
        (pairs.length
          ? `<div class="cmdpick"><span class="meta">It can have a partner:</span>${make(pairs)}</div>`
          : "")
      : `<div class="cmdpick"><span class="meta">${could.length ? "Who leads it?" : d.cards.length ? "Add a legendary creature, then make it the commander here." : "Pick who leads it first, and I'll build round them. Or add a legendary creature below."}</span>${make(could)}${d.cards.length ? "" : '<button type="button" class="primary" data-cmdgo="1">See your best commanders</button>'}</div>`
  }</div>`;
}

/* ---------- How strong is it? ---------- */
/* Wizards' five Commander brackets, by the parts that can be counted from a list (their limits, 14 December 2026): no Game
   Changers up to 2, three up to 3 with no fast mana among them, six up to 4 with three fast mana, and cards that destroy
   everyone's lands only at 5. More than one extra turn belongs at 4. Two-card combos can't be spotted, and it says so. */
const BRACKETS = [
  null,
  ["Exhibition", "Just for fun, theme first."],
  ["Battlecruiser", "Relaxed. About where most shop-bought decks sit."],
  ["Clash", "A step up from a shop-bought deck."],
  ["High-Power", "Strong. Warn people before you play it against a shop-bought deck."],
  ["Unlimited", "Anything goes. Only for tables where everyone's doing the same."],
];
function strengthOf(I) {
  const rows = I.rows.filter(r => r.c),
    names = f => rows.filter(f).map(r => r.name.split(" // ")[0]),
    has = k => names(r => (r.c.pw || []).includes(k)),
    gc = names(r => isGC(r)),
    fast = names(r => isFast(r)),
    lands = has("lands"),
    turns = has("turn"),
    level =
      lands.length || gc.length > 6 || fast.length > 3
        ? 5
        : gc.length > 3 || fast.length || turns.length > 1
          ? 4
          : gc.length
            ? 3
            : 2;
  return {
    level,
    gc,
    fast,
    lands,
    turns,
    wipes: names(r => isWipe(r.c)),
    huge: has("huge"),
    tutors: has("tutor").filter(n => !gc.includes(n)),
    known: rows.filter(r => r.c.rv === ROLE_V || READSKIP.has(r.c.id)).length / Math.max(1, I.rows.length),
  };
}
function strengthHtml(d, I) {
  if (d.size !== 100 || I.total < 60) return "";
  const s = strengthOf(I);
  if (s.known < 0.95)
    return `<div class="dstrong dt-stats"><div class="meta">How strong is this?</div><p>${READFAIL || offline() ? "Some of its cards couldn't be looked up just now, so it's too soon to say." : "Still reading its cards. This fills in by itself."}</p></div>`;
  const [n, say] = BRACKETS[s.level],
    list = l => `${l.slice(0, 6).map(esc).join(", ")}${l.length > 6 ? ` and ${l.length - 6} more` : ""}`,
    row = (l, t, why) =>
      l.length
        ? `<li><b>${l.length} ${t(l.length === 1)}</b> <span>${list(l)}</span><span class="meta">${why}</span></li>`
        : "",
    rows = [
      row(
        s.gc,
        o => (o ? "Game Changer" : "Game Changers"),
        `The strongest cards in the format, by Wizards' own list.${s.fast.length ? " At least one is fast mana, which only belongs at level 4 and up." : ""}`
      ),
      row(
        s.lands,
        o => (o ? "card that destroys lands" : "cards that destroy lands"),
        "Nobody gets to play after this. Most groups would rather you didn't."
      ),
      row(s.turns, o => (o ? "extra turn" : "extra turns"), "Everyone else waits while you go again."),
      row(
        s.wipes,
        o => (o ? "board wipe" : "board wipes"),
        s.wipes.length > 3
          ? "Each one sends everybody back to the start, so expect a long night."
          : "Clears the table. One or two is normal, more makes for long games."
      ),
      row(s.huge, o => (o ? "enormous threat" : "enormous threats"), "Hard for a shop-bought deck to deal with."),
      row(
        s.tutors.length > 3 ? s.tutors : [],
        () => "cards that fetch any card",
        "Makes the deck do its best thing every game."
      ),
    ].join("");
  return `<div class="dstrong dt-stats"><div class="meta">How strong is this?</div>
    <div class="sthead"><span class="stbar" role="img" aria-label="Level ${s.level} of 5">${[1, 2, 3, 4, 5].map(k => `<i${k <= s.level ? ' class="on"' : ""}></i>`).join("")}</span><b>Level ${s.level} of 5: ${n}</b></div>
    <p>${say}</p>${rows ? `<ul>${rows}</ul>` : "<p>No Game Changers, board wipes or anything else likely to cause groans.</p>"}
    <p class="meta">A rough steer, counted from the cards using Wizards' own levels. It can't spot combos or tell how well it's played. Games are fairest when everyone's within a level of each other.</p></div>`;
}
