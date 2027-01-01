/* Deck coach: what to fix first in a deck (with real odds and its real results), and each deck's history of changes.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* Odds. Drawing cards is sampling without replacement, so these are exact, not simulated. */
const LF = [0];
const lnFact = n => {
  for (let i = LF.length; i <= n; i++) LF[i] = LF[i - 1] + Math.log(i);
  return LF[n];
};
const choose = (n, k) => (k < 0 || k > n ? 0 : Math.exp(lnFact(n) - lnFact(k) - lnFact(n - k)));
/* chance of exactly k hits when drawing `draw` cards from `size`, `hits` of which count */
const oddsOf = (size, hits, draw, k) => (choose(hits, k) * choose(size - hits, draw - k)) / choose(size, draw);
const oddsAtLeast = (size, hits, draw, k) => {
  let p = 0;
  for (let i = k; i <= Math.min(hits, draw); i++) p += oddsOf(size, hits, draw, i);
  return Math.min(1, p);
};
/* With the lands to pay for it, how often do they make the right colour? Of the games where you've drawn at least `need`
   lands by that turn, the share where at least `pips` of them make the colour. */
function colourOdds(size, lands, sources, turn, need, pips) {
  const draw = Math.min(size, 6 + turn); // seven cards, then one a turn, going first
  let ok = 0,
    all_ = 0;
  for (let l = need; l <= Math.min(lands, draw); l++) {
    const p = oddsOf(size, lands, draw, l);
    all_ += p;
    ok += p * oddsAtLeast(lands, sources, l, pips);
  }
  return all_ ? ok / all_ : 0;
}
const pipsOf = c => {
  const out = {};
  if (c.mc) for (const [, k] of c.mc.split(" // ")[0].matchAll(/\{([WUBRG])\}/g)) out[k] = (out[k] || 0) + 1;
  else for (const k of c.colors) out[k] = 1; // saved before costs were kept
  return out;
};
/* The hardest colour ask in the deck, per colour: the card whose cost your lands meet least often on time */
function colourAsks(d, I) {
  const src = {};
  for (const k of "WUBRG") src[k] = d.lands[k] || 0;
  for (const r of I.lrows) {
    for (const k of r.c.pm || []) if (k in src) src[k] += r.n;
    /* Fabled Passage and friends count for every colour of basic they could go and get from this deck */
    const f = (r.c.syn || []).find(x => x.startsWith("fetch"));
    if (f)
      for (const k in src)
        if (d.lands[k] && (f === "fetch" || f.slice(6).includes(k)) && !(r.c.pm || []).includes(k)) src[k] += r.n;
  }
  const worst = {};
  for (const r of I.rows) {
    if (!r.c || isLand(r.c)) continue;
    const ps = pipsOf(r.c),
      need = Math.max(1, Math.round(r.c.cmc || 0));
    for (const k in ps) {
      const p = colourOdds(I.total, I.lands, src[k], need, need, ps[k]);
      if (!worst[k] || p < worst[k].p) worst[k] = { k, p, name: r.name, need, pips: ps[k], have: src[k] };
    }
  }
  return Object.values(worst).map(w => {
    let want = w.have;
    while (want < I.lands && colourOdds(I.total, I.lands, want, w.need, w.need, w.pips) < 0.85) want++;
    return { ...w, more: want - w.have };
  });
}
const pct = p => Math.round(p * 100) + "%";
/* Everything worth saying about a deck, most important first. `s` is how much it matters; `fix` is where to put it right. */
function deckTips(d, I, rec) {
  const t = [],
    say = (s, txt, fix) => t.push({ s, t: txt, fix }),
    sz = d.size,
    box = !!d.box || d.cards.some(c => c.why === "From the box"),
    n = x => `${x} card${x === 1 ? "" : "s"}`,
    lands = { 40: [16, 18], 60: [23, 26], 100: [35, 39] }[sz] || [23, 26],
    rem = { 40: [3, 5], 60: [5, 8], 100: [8, 12] }[sz] || [5, 8],
    /* a control deck wants fewer creatures, and going big means fewer cheap cards: not faults if that's what was asked for */
    slow = { control: 1, big: 2 }[d.play] || 0,
    cre = ({ 40: [13, 17], 60: [16, 24], 100: [25, 35] }[sz] || [16, 24]).map(n =>
      d.play === "control" ? Math.round(n * 0.65) : n
    ),
    early = Math.round((sz === 40 ? 6 : sz === 100 ? 12 : 10) * (1 - slow * 0.15)),
    high = 3.5 + slow * 0.3,
    cheap = I.curve[1] + I.curve[2],
    full = I.total >= sz; // odds only mean something once the deck is complete
  if (I.total < sz)
    say(
      200,
      `It's ${n(sz - I.total)} short of ${sz} (${I.total} so far). Use "Fill the gaps" ${isPhone() ? "or" : `above, add cards from`} "Add cards" ${isPhone() ? "on the Cards tab" : d.blank ? "above" : "below"}, or add a few more lands.${d.theme ? ` Leaving out the "${d.theme}" theme or adding a colour gives the builder more to choose from.` : ""}`
    );
  else if (I.total > sz && !box)
    say(
      55,
      `It's ${n(I.total - sz)} over ${sz}. A bigger deck makes your best cards turn up less often, so cut the weakest.`,
      "swap"
    );
  if (I.lands < lands[0]) {
    const miss = 1 - oddsAtLeast(I.total, I.lands, 9, 3);
    say(
      60 + 10 * (lands[0] - I.lands),
      `${I.lands} lands is on the low side. Most ${sz}-card decks play ${lands[0]}–${lands[1]}${full && I.lands ? `; with ${I.lands} you'll be missing your third land on turn 3 in ${pct(miss)} of games.` : ", otherwise you'll often be stuck waiting for mana."}`,
      "land"
    );
  } else if (I.lands > lands[1] + 1)
    say(
      45 + 8 * (I.lands - lands[1]),
      `${I.lands} lands is a lot. Most ${sz}-card decks play ${lands[0]}–${lands[1]}, so you may draw lands when you want spells.`,
      "land"
    );
  if (full && I.lands)
    for (const a of sz === 100
      ? colourAsks(d, I) // one of everything in up to five colours is never smooth: only the worst of it is worth saying
          .sort((x, y) => x.p - y.p)
          .slice(0, 1)
          .filter(x => x.p < 0.6)
      : colourAsks(d, I)) {
      if (a.p >= 0.8) continue;
      const col = CNAME[a.k].toLowerCase();
      say(
        50 + (0.8 - a.p) * 120,
        a.have
          ? `Not enough ${col} mana. Even with ${a.need === 1 ? "a land" : `${a.need} lands`} on turn ${a.need}, you can only cast ${a.name} ${pct(a.p)} of the time. ${a.have} of your ${I.lands} lands make ${col}; ${a.more} more would get that to about 85%${box ? "." : `, or swap it for something easier to cast.`}`
          : `Nothing makes ${col} mana, so you can't cast ${a.name}. Add ${col} lands or take it out.`,
        "land"
      );
    }
  if (sz === 100 && !box) {
    const led = leadersOf(d),
      who = led.map(o => o.name.split(",")[0].split(" // ")[0]).join(" and "),
      name = l =>
        `${l
          .slice(0, 3)
          .map(r => r.name.split(" // ")[0])
          .join(", ")}${l.length > 3 ? ` and ${l.length - 3} more` : ""}`,
      off = led.length ? I.rows.filter(r => r.c && !within(r.c, d.cols)) : [],
      banned = I.rows.filter(r => r.c?.cx);
    if (!led.length)
      say(
        190,
        "It has no commander yet. Pick a legendary creature to lead it: its colours decide what else can go in."
      );
    if (off.length)
      say(
        72,
        `${n(off.length)} outside ${who}'s colours: ${name(off)}. In Commander every mana symbol on a card counts, even in its text, so ${off.length === 1 ? "it isn't" : "they aren't"} allowed.`
      );
    if (banned.length)
      say(
        48,
        `Not allowed in Commander: ${name(banned)}. Check your group's happy before you play ${banned.length === 1 ? "it" : "them"}.`
      );
    if (I.ramp < 8)
      say(
        30 + 5 * (8 - I.ramp),
        `${n(I.ramp)} that get you extra mana. Commander decks are full of big spells, so 8–12 helps you cast them on time.`,
        "swap"
      );
    if (I.draw < 8)
      say(
        28 + 5 * (8 - I.draw),
        `${n(I.draw)} that draw you more. Games are long, so 8–12 stops you running out of things to do.`,
        "swap"
      );
  }
  if (I.rem < rem[0])
    say(
      32 + 8 * (rem[0] - I.rem),
      `${I.rem} removal spell${I.rem === 1 ? "" : "s"} (cards that destroy, exile or damage a creature). ${rem[0]}–${rem[1]} lets you deal with your opponent's best threat.`,
      "swap"
    );
  if (I.types.Creatures < cre[0])
    say(
      25 + 3 * (cre[0] - I.types.Creatures),
      `${I.types.Creatures} creatures is fairly few. Around ${cre[0]}–${cre[1]} keeps you attacking${box ? "; this one likely wins with its spells instead" : ""}.`,
      "swap"
    );
  if (cheap < early)
    say(
      35 + 5 * (early - cheap),
      `Only ${cheap} cards cost 1 or 2 mana, so the first couple of turns may be quiet.${full && cheap ? ` You'll have one by turn 2 in ${pct(oddsAtLeast(I.total, cheap, 8, 1))} of games.` : ""}`,
      "swap"
    );
  if (I.avg > high)
    say(
      30 + 25 * (I.avg - high),
      `Its spells average ${I.avg.toFixed(1)} mana, which is high, so it starts slowly.${box ? "" : " Swapping a few expensive cards for cheaper ones, or adding ramp, speeds it up."}`,
      "swap"
    );
  t.sort((a, b) => b.s - a.s);
  if (!t.length)
    say(
      0,
      box
        ? "The numbers look healthy: a normal land count, plenty of creatures, some removal and early plays."
        : "Nicely balanced: a normal land count, plenty of creatures, some removal and things to do early. Go play it!"
    );
  if (box)
    t.unshift({
      s: 0,
      t: `This is the deck exactly as it comes in the box. Decks from the same box are designed to be evenly matched, so treat these numbers as things to know about it rather than problems to fix.`,
    });
  /* its real results come first: a deck that's winning doesn't need fixing */
  const r = rec && recordTip(rec, t.some(x => x.s >= 30) && !box);
  if (r) t.unshift({ s: 0, t: r, rec: true });
  return t;
}
/* A saved deck's games, by whoever played it, with when each was logged (ids start with the time) */
function deckGames(d) {
  const out = [];
  for (const g of allGames())
    for (const p of g.players) {
      const f = deckFor(p, g);
      if (!f || f.id !== d.id || f.by !== (user ? user.id : "")) continue;
      const foes = g.players.filter(x => x !== p);
      out.push({
        at: gameWhen(g),
        r: p.won ? "w" : g.players.some(x => x.won) ? "l" : "d",
        foe: foes.length === 1 && foes[0].deck ? `${pName(foes[0])}'s ${foes[0].deck}` : "",
      });
    }
  return out.sort((a, b) => a.at - b.at);
}
const tally = gs => ({ n: gs.length, w: gs.filter(g => g.r === "w").length, l: gs.filter(g => g.r === "l").length });
function deckRecord(d) {
  const gs = deckGames(d),
    m = new Map();
  for (const g of gs)
    if (g.foe) {
      const x = m.get(g.foe.toLowerCase()) || { name: g.foe, w: 0, l: 0 };
      if (g.r !== "d") x[g.r]++;
      m.set(g.foe.toLowerCase(), x);
    }
  const worst = [...m.values()].filter(x => x.l >= 2 && x.l > x.w).sort((a, b) => b.l - b.w - (a.l - a.w))[0];
  return { ...tally(gs), worst };
}
function recordTip(r, problems) {
  if (!r.n) return "";
  const bad = r.worst ? ` ${r.worst.name} gives it the most trouble (${r.worst.w}–${r.worst.l}).` : "";
  if (r.n < 4) return `It's won ${r.w} of ${plural(r.n, "game")} so far, which is too few to judge by.${bad}`;
  const rate = r.w / r.n;
  if (rate >= 0.6)
    return `It's won ${r.w} of ${r.n} games, so it's working.${problems ? " Treat the points below as polish, not repairs." : ""}${bad}`;
  if (rate < 0.4)
    return `It's won ${r.w} of ${r.n} games.${problems ? " The points below are the first things to try." : " The numbers look fine, so it may come down to how it's played or what it's up against."}${bad}`;
  return `It's won ${r.w} of ${r.n} games: holding its own.${bad}`;
}
function tipsHtml(d, I) {
  if (!I.total)
    return `<p>Empty so far. Search ${isPhone() ? "on the Cards tab" : "above"} for cards to add, from your collection or any card. Tips on balance start once there's something to look at.</p>`;
  const tips = deckTips(d, I, G.loaded && savedOf(d) ? deckRecord(d) : null),
    first = tips.findIndex(x => x.s >= 50);
  return tips
    .map((x, i) => {
      const go =
        x.fix && !(d.box || d.cards.some(c => c.why === "From the box"))
          ? ` <button type="button" class="linkish" data-tipgo="${x.fix}">${x.fix === "swap" ? "See swaps" : "Go to lands"} ›</button>`
          : "";
      return `<p${i === first ? ' class="tip1"' : x.rec ? ' class="tiprec"' : ""}>${i === first ? "<b>Fix first</b> " : ""}${esc(x.t)}${go}</p>`;
    })
    .join("");
}
/* results arrive after the deck is drawn: refresh only the tips, so nothing being typed is disturbed */
function drawTips(d) {
  const box = $("dkTips");
  if (box && DK === d) box.innerHTML = d.retired ? recordHtml(d) : tipsHtml(d, deckInfo(d));
  if ($("dkWon") && DK === d) $("dkWon").innerHTML = wonHtml(d);
  if ($("dkRec") && DK === d) $("dkRec").innerHTML = recordHtml(d);
}
let coachLoad = null;
const gamesIn = () => (coachLoad = coachLoad || loadGames().finally(() => (coachLoad = null)));
/* how a retired deck did, for weighing it up against whatever replaced it: "Won 7 of 10 · 70%" */
function wonHtml(d) {
  if (!G.loaded) return "";
  const r = deckRecord(d);
  return r.n ? `Won ${r.w} of ${r.n} · <b>${Math.round((r.w / r.n) * 100)}%</b>` : "No games logged";
}
function coach(d) {
  if (G.loaded || !savedOf(d)) return;
  gamesIn().then(() => {
    drawTips(d);
    if (DKHIST) drawHist();
  });
}

/* Deck history. Every save that changes the cards keeps a copy, one small row per version ("dver:<deck>:<time>") beside
   the deck itself, so any of them can be brought back. Saves close together count as one change. */
const VKEY = "spellbinder.deckVers",
  VMAX = 40,
  VJOIN = 30 * 6e4;
let DKHIST = false, // the panel is open
  HV = null; // the open deck's versions, newest first
const verPre = id => `dver:${id.replace(/^deck:/, "")}:`;
const verOf = (d, at) => ({
  kind: "dver",
  at,
  name: d.name,
  cols: d.cols,
  size: d.size,
  lands: d.lands,
  cards: d.cards.map(c => ({
    name: c.name,
    cid: c.cid,
    n: c.n,
    ...(/^(Commander|From the box)$/.test(c.why || "") ? { why: c.why } : {}),
  })),
  side: (d.side || []).map(c => ({ name: c.name, cid: c.cid, n: c.n })),
});
const verSig = v =>
  JSON.stringify(
    [v.cards, v.side || []]
      .map(l => l.map(c => fname(c.name) + "|" + c.n).sort())
      .concat("WUBRG".split("").map(c => +v.lands?.[c] || 0))
  );
function cleanVer(r) {
  try {
    const v = r.data,
      d = v && v.kind === "dver" && cleanDeck({ ...v, kind: "deck" });
    return d ? { ...d, rid: r.id, at: +v.at || 0 } : null;
  } catch (e) {
    return null;
  }
}
const verLocal = () => {
  try {
    return JSON.parse(lsGet(VKEY) || "[]") || [];
  } catch (e) {
    return [];
  }
};
async function verRows(id) {
  const pre = verPre(id),
    rows =
      db && user
        ? ok(
            await db
              .from("games")
              .select("id,data")
              .eq("user_id", user.id)
              .like("id", pre.replace(/_/g, "\\_") + "%")
          )
        : verLocal().filter(r => r.id.startsWith(pre));
  return rows
    .map(cleanVer)
    .filter(Boolean)
    .sort((a, b) => b.at - a.at);
}
async function verPut(rows, gone) {
  if (db && user) {
    if (rows.length) ok(await db.from("games").upsert(rows.map(r => ({ user_id: user.id, ...r }))));
    if (gone.length) ok(await db.from("games").delete().eq("user_id", user.id).in("id", gone));
    return;
  }
  const drop = new Set([...gone, ...rows.map(r => r.id)]);
  lsSet(
    VKEY,
    JSON.stringify(
      verLocal()
        .filter(r => !drop.has(r.id))
        .concat(rows)
    )
  );
}
/* one at a time, so two quick saves can't both think they're the first */
let verQ = Promise.resolve();
function keepVersion(prev, d) {
  verQ = verQ
    .then(async () => {
      const have = await verRows(d.id),
        now = verOf(d, d.updated),
        put = [],
        row = (v, at) => ({ id: verPre(d.id) + at.toString(36).padStart(8, "0"), data: { ...v, at } });
      const last = have[0];
      /* a deck from before histories: start from how it was before this save, dated from when that was */
      if (!last && prev && prev.cards.length) {
        const at = Math.min(prev.updated || 0, d.updated - VJOIN - 1);
        put.push(row(verOf(prev, at), at));
        if (verSig(prev) === verSig(now)) return verPut(put, []); // only its name or art changed
      }
      if (last && verSig(last) === verSig(now)) return;
      const gone = have.slice(VMAX - 2).map(v => v.rid);
      /* still the same sitting, with no game played in between: this replaces the last save instead of adding another */
      const played = last && G.loaded && deckGames(d).some(g => g.at >= last.at);
      if (last && !played && d.updated - last.at < VJOIN) {
        gone.push(last.rid);
        if (have[1] && verSig(have[1]) === verSig(now)) return verPut([], gone); // and it was all undone again
      }
      put.push(row(now, d.updated));
      await verPut(put, gone);
    })
    .catch(() => {}); // history is a bonus: never let it get in the way of saving
  return verQ;
}
const dropVersions = id =>
  (verQ = verQ
    .then(async () => {
      const gone = (await verRows(id)).map(v => v.rid);
      if (gone.length) await verPut([], gone);
    })
    .catch(() => {}));
/* "+2 Murder, −2 Duress, +1 Swamp" */
function verDiff(a, b) {
  const count = v => {
      const m = new Map();
      for (const c of v.cards) m.set(fname(c.name), { name: c.name, n: (m.get(fname(c.name))?.n || 0) + c.n });
      for (const k of "WUBRG") if (v.lands[k]) m.set("basic " + k, { name: BASIC[k], n: v.lands[k] });
      for (const c of v.side || []) m.set("side " + fname(c.name), { name: c.name + " (sideboard)", n: c.n });
      return m;
    },
    A = count(a),
    B = count(b),
    out = [];
  for (const [k, x] of B) if (x.n !== (A.get(k)?.n || 0)) out.push({ name: x.name, d: x.n - (A.get(k)?.n || 0) });
  for (const [k, x] of A) if (!B.has(k)) out.push({ name: x.name, d: -x.n });
  return out.sort((x, y) => y.d - x.d);
}
const wonOf = t => `won ${t.w} of ${t.n}`;
function histHtml(d) {
  if (!HV) return '<p class="meta">Loading…</p>';
  if (!HV.length)
    return '<p class="meta">Nothing yet. From now on, each time you change the cards and save, that version is kept here with how it did, and you can go back to it.</p>';
  const gs = G.loaded ? deckGames(d) : [],
    when = v => gs.filter(g => g.at >= v.at && !HV.some(o => o.at > v.at && o.at <= g.at)),
    early = gs.filter(g => g.at < HV[HV.length - 1].at),
    recs = HV.map(v => tally(when(v))),
    names = l =>
      l.map(
        x => `<span class="${x.d > 0 ? "up" : "down"}">${x.d > 0 ? "+" : "−"}${Math.abs(x.d)}</span> ${esc(x.name)}`
      );
  /* the question that matters: did the last change help? */
  let lead = "";
  const b4 = tally([...early, ...HV.slice(1).flatMap(when)]);
  if (HV.length > 1 && recs[0].n && b4.n)
    lead = `<p class="hlead">Since your last change it's <b>${wonOf(recs[0])}</b>. Before that, ${wonOf(b4)}.${Math.min(recs[0].n, b4.n) < 5 ? ' <span class="meta">Early days: a handful of games can be luck.</span>' : ""}</p>`;
  return `${lead}<ol class="hlist">${HV.map((v, i) => {
    const old = HV[i + 1],
      df = old ? verDiff(old, v) : [],
      total = v.cards.reduce((a, c) => a + c.n, 0) + Object.values(v.lands).reduce((a, x) => a + x, 0),
      l = names(df),
      dt = new Date(v.at);
    return `<li><div class="hh"><b>${v.at > 1e12 ? esc(dt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: dt.getFullYear() === new Date().getFullYear() ? undefined : "numeric" })) : "Earlier"}</b>${i ? "" : ' <span class="hnow">Now</span>'} <span class="meta">${total} cards${recs[i].n ? ` · ${wonOf(recs[i])}` : G.loaded ? " · no games" : ""}</span>${i ? `<button type="button" data-hback="${i}">Go back to this</button>` : ""}</div>
      <p>${old ? l.slice(0, 8).join(", ") + (l.length > 8 ? ` <span class="meta">and ${l.length - 8} more</span>` : "") : '<span class="meta">Where its history starts</span>'}</p></li>`;
  }).join(
    ""
  )}</ol>${early.length ? `<p class="meta">Before that: ${wonOf(tally(early))}, with versions from before history was kept.</p>` : ""}`;
}
function drawHist() {
  const box = $("dkHist");
  if (box && DK) box.innerHTML = histHtml(DK);
}
async function loadHist(d) {
  HV = null;
  drawHist();
  await verQ;
  const v = await verRows(d.id).catch(() => []);
  if (DK?.id !== d.id) return;
  HV = v;
  drawHist();
}
$("deckView").addEventListener("click", e => {
  const b = e.target.closest("button"),
    d = DK;
  if (!b || !d) return;
  if (b.dataset.tipgo) {
    if (isPhone()) deckTab(b.dataset.tipgo === "swap" ? "improve" : "cards");
    const to = $("deckView").querySelector(b.dataset.tipgo === "swap" ? ".dup" : ".dlands, .cvcol.lands");
    to?.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start",
    });
  } else if (b.dataset.hist) {
    DKHIST = !DKHIST;
    drawKeep(true);
    if (DKHIST) loadHist(d);
    (isPhone() ? $("dkMore") : $("deckView").querySelector("[data-hist]"))?.focus();
  } else if (b.dataset.hback) {
    const v = HV?.[+b.dataset.hback];
    if (!v) return;
    if (unsaved(d)) return toast("Save or reset your changes first, so they aren't lost.");
    const P = pool();
    d.cols = v.cols;
    d.size = v.size;
    d.lands = { ...v.lands };
    d.side = v.side.map(c => ({ ...c }));
    d.cards = v.cards.map(o => {
      const c = cardOf(o, P);
      return { ...o, why: o.why || (c ? (isLand(c) ? landWhy(c) : whyOf(c, d.theme)) : "") };
    });
    DKSEL = "";
    drawKeep();
    toast("That's how it was. Save changes to keep it, or Reset to undo.");
  }
});
