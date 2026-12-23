/* Goldfish: sample hands, London mulligans, keep verdicts and the 1,000-hand test.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* Goldfish: shuffle a deck, deal an opening seven (with a proper flip), mulligan the London way, and get a plain-English
   verdict on whether to keep, plus a 1,000-hand test of how often the deck gives you a good start. */
let FS = null;
/* "Test me": the verdict stays hidden until you've chosen, and your calls are scored (1 right, 0 wrong, newest last) */
let fishTest = lsGet("spellbinder.fishTest") === "1",
  fishCalls = [];
try {
  fishCalls = (JSON.parse(lsGet("spellbinder.fishCalls") || "[]") || []).map(x => (x ? 1 : 0)).slice(-200);
} catch (e) {}
function callHand(f, J, did) {
  const either = J.v === "risky",
    right = either || (did === "keep") === (J.v === "keep");
  fishCalls = [...fishCalls, right ? 1 : 0].slice(-200);
  lsSet("spellbinder.fishCalls", JSON.stringify(fishCalls));
  f.last = { did, right, either, v: J.v, why: J.why };
}
function scoreTxt() {
  const n = fishCalls.length,
    sum = l => l.reduce((a, x) => a + x, 0);
  if (!n) return "No calls yet";
  const ten = fishCalls.slice(-10),
    was = fishCalls.slice(0, -10);
  return n < 20
    ? `${sum(fishCalls)} of ${n} right`
    : `Last 10: ${sum(ten)} right. Before that: about ${Math.round((sum(was) / was.length) * 10)} in 10`;
}
function fishLib(d) {
  const P = pool(),
    lib = [],
    cz = [];
  let k = 0;
  for (const o of d.cards) {
    const c = cardOf(o, P),
      it = P.get(fname(o.name))?.it;
    const one = () => ({ k: k++, name: o.name, c, it });
    if (d.size === 100 && o.why === "Commander") {
      cz.push(one());
      continue;
    }
    for (let i = 0; i < o.n; i++) lib.push(one());
  }
  for (const col of "WUBRG")
    for (let i = 0; i < (d.lands[col] || 0); i++) lib.push({ k: k++, name: BASIC[col], basic: col, c: null });
  return { lib, cz };
}
const shuffle = a => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const fIsLand = x => x.basic || (x.c && isLand(x.c)),
  fCmc = x => (x.c ? +x.c.cmc || 0 : 0);
const fMakes = x => (x.basic ? [x.basic] : x.c && isLand(x.c) ? (x.c.pm || []).filter(c => c !== "C") : []);
function judge(hand, d) {
  const lands = hand.filter(fIsLand),
    spells = hand.filter(x => !fIsLand(x)),
    L = lands.length,
    cmdr = d.size === 100,
    makes = new Set(lands.flatMap(fMakes));
  const castable = x => !x.c || !x.c.colors.length || x.c.colors.every(c => makes.has(c)),
    cheap = spells.filter(x => fCmc(x) <= 2),
    cheapOk = cheap.filter(castable),
    ramp = spells.filter(x => (x.c?.roles || []).includes("ramp")).length;
  const missing = [
    ...new Set(
      spells
        .filter(x => fCmc(x) <= 3)
        .flatMap(x => (x.c ? x.c.colors : []))
        .filter(c => !makes.has(c))
    ),
  ];
  const lo = cmdr ? 3 : 2,
    hi = cmdr ? 5 : 4,
    why = [],
    plural_ = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  let v;
  if (L < lo - 1 || L === 0) {
    v = "mull";
    why.push(
      `Only ${plural_(L, "land")}. You'd need to draw lands on the next few turns just to cast anything, so this is a mulligan.`
    );
  } else if (L >= hi + 2) {
    v = "mull";
    why.push(
      `${L} lands and only ${plural_(spells.length, "spell")}. You'll run out of things to do, so most players mulligan this.`
    );
  } else if (L < lo) {
    v = cheapOk.length >= 2 || ramp ? "risky" : "mull";
    why.push(
      v === "risky"
        ? `${plural_(L, "land")} is light, but ${ramp ? "you have ramp" : `you have ${cheapOk.length} cheap plays`} to keep you going. A risky keep: you need to draw a land soon.`
        : `${plural_(L, "land")} and nothing cheap to cast. Too slow, so mulligan.`
    );
  } else if (L > hi) {
    v = "risky";
    why.push(`${L} lands is a lot for an opening hand. It'll cast what you have, but you may run out of gas.`);
  } else {
    v = "keep";
    why.push(`${plural_(L, "land")}: a healthy number.`);
    if (cheapOk.length) why.push(`${plural_(cheapOk.length, "play")} you can make on turn 1 or 2.`);
    else {
      why.push("Nothing to cast until turn 3, so it starts a bit slowly.");
      if (!cmdr && spells.every(x => fCmc(x) >= 4)) v = "risky";
    }
  }
  if (missing.length && v !== "mull") {
    why.push(
      `Your lands don't make ${missing.map(c => CNAME[c].toLowerCase()).join(" or ")} yet, which some of your early spells need.`
    );
    if (v === "keep" && missing.length && !cheapOk.length) v = "risky";
  }
  return { v, why, L, cheap: cheapOk.length };
}
function openFish(d) {
  const { lib, cz } = fishLib(d);
  if (lib.length < 7) {
    toast("This deck needs at least 7 cards to draw a hand.");
    return;
  }
  FS = {
    d,
    all: lib,
    cz,
    lib: [],
    hand: [],
    mull: 0,
    bottom: new Set(),
    kept: false,
    turn: 0,
    deal: 0,
    sim: null,
    last: null,
  };
  flag("fish");
  newHand(true);
  $("fishTitle").textContent = `Goldfish · ${d.name}`;
  $("fishDlg").showModal();
}
function newHand(fresh) {
  if (fresh) {
    FS.mull = 0;
    FS.last = null;
  }
  FS.lib = shuffle(FS.all.slice());
  FS.hand = FS.lib.splice(0, 7);
  FS.bottom = new Set();
  FS.kept = false;
  FS.turn = 0;
  FS.deal++;
  drawFish();
}
function fishCard(x, i, extra) {
  const back = '<span class="fcb" aria-hidden="true"><i>✦</i></span>',
    img =
      x.c && x.c.img
        ? `<img src="${esc(x.c.img)}" alt="${esc(x.name)}" draggable="false">`
        : x.basic
          ? `<span class="fbasic L${x.basic}">${msym(x.basic)}<b>${esc(x.name)}</b></span>`
          : `<span class="fbasic"><b>${esc(x.name)}</b></span>`;
  return `<button type="button" class="fc${extra || ""}" style="--i:${i}" data-fk="${x.k}" aria-label="${esc(x.name)}"><span class="fcin">${back}<span class="fcf">${img}</span></span></button>`;
}
function drawFish() {
  const f = FS,
    v = $("fishView");
  if (!f) return;
  const toBottom = f.mull,
    choosing = !f.kept && toBottom > 0,
    J = judge(
      f.hand.filter(x => !f.bottom.has(x.k)),
      f.d
    ),
    keepN = 7 - toBottom;
  const verdict = { keep: ["Keep", "👍"], risky: ["Risky keep", "🤔"], mull: ["Mulligan", "🔄"] }[J.v];
  v.innerHTML = `<div class="fwrap">
    <div class="fbar"><div><b>${f.kept ? `Turn ${f.turn || 1}` : f.mull ? `Mulligan ${f.mull}: keep ${keepN}` : "Opening hand"}</b><span class="meta"> · library ${f.lib.length}${f.cz.length ? ` · ${esc(f.cz.map(x => x.name).join(" & "))} in the command zone` : ""}</span></div>
      <div class="row">${f.kept ? `<button type="button" class="primary" id="fDraw"${f.lib.length ? "" : " disabled"}>Draw for turn ${f.turn + 1}</button>` : `<button type="button" class="primary" id="fKeep"${choosing && f.bottom.size !== toBottom ? " disabled" : ""}>Keep${choosing ? ` (${f.bottom.size}/${toBottom} chosen)` : ""}</button><button type="button" id="fMull"${f.mull >= 6 ? " disabled" : ""}>Mulligan</button>`}<button type="button" id="fNew">New hand</button></div></div>
    ${choosing ? `<p class="meta fhint">London mulligan: you drew 7 again. Tap ${toBottom === 1 ? "one card" : `${toBottom} cards`} to put on the bottom of your library, then keep.</p>` : ""}
    <div class="ftest"><button type="button" id="fTest" aria-pressed="${fishTest}">${fishTest ? "✓ " : ""}Test me</button><span class="meta">${fishTest ? scoreTxt() : "Hide the advice until you've chosen, and keep score."}</span></div>
    ${f.last ? `<div class="fverdict ${f.last.right ? "keep" : "mull"}" role="status"><span class="fv">${f.last.right ? "✓" : "✗"} ${f.last.did === "keep" ? "You kept" : "Last hand: you mulliganed"}</span><span>${f.last.either ? "Either call is fair here." : f.last.right ? "Good call." : f.last.v === "mull" ? "Most players would mulligan it." : "Most players would keep it."} ${f.last.why.map(esc).join(" ")}</span></div>` : ""}
    ${!f.kept && fishTest ? `<div class="fverdict"><span class="fv">Would you keep ${f.last ? "this one" : "this"}?</span><span>Count your lands, then look for something to do in the first few turns.</span></div>` : ""}
    ${!f.kept && !fishTest ? `<div class="fverdict ${J.v}"><span class="fv">${verdict[1]} ${verdict[0]}</span><span>${J.why.map(esc).join(" ")}</span></div>` : ""}
    <div class="fhand" data-deal="${f.deal}">${f.hand.map((x, i) => fishCard(x, i, f.bottom.has(x.k) ? " bottom" : "")).join("")}</div>
    <div class="fsim">${f.sim ? simHtml(f.sim) : `<button type="button" id="fSim">Test 1,000 opening hands</button><span class="meta">How often does this deck give you a hand worth keeping?</span>`}</div></div>`;
  /* animate a new deal once, and a newly drawn card; any other re-render (picking cards for the bottom) stays still */
  const firstShow = f.shown !== f.deal;
  f.shown = f.deal;
  v.querySelectorAll(".fc").forEach(el => {
    const x = f.hand.find(y => y.k === +el.dataset.fk);
    if (x && x.fresh) {
      el.style.setProperty("--i", 0);
      x.fresh = false;
    } else if (!firstShow) el.classList.add("still");
  });
  $("fNew").onclick = () => newHand(true);
  $("fTest").onclick = () => {
    fishTest = !fishTest;
    lsSet("spellbinder.fishTest", fishTest ? "1" : "");
    f.last = null;
    drawFish();
    $("fTest").focus();
  };
  if ($("fMull"))
    $("fMull").onclick = () => {
      if (fishTest) callHand(f, J, "mull");
      f.mull++;
      if (f.mull === 2) flag("mull5");
      newHand(false);
    };
  if ($("fKeep"))
    $("fKeep").onclick = () => {
      if (fishTest) callHand(f, J, "keep");
      if (choosing) {
        const b = f.hand.filter(x => f.bottom.has(x.k));
        f.hand = f.hand.filter(x => !f.bottom.has(x.k));
        f.lib.push(...b);
        f.bottom = new Set();
      }
      f.kept = true;
      f.turn = 1;
      drawFish();
    };
  if ($("fDraw"))
    $("fDraw").onclick = () => {
      const c = f.lib.shift();
      if (!c) return;
      f.turn++;
      f.last = null;
      c.fresh = true;
      f.hand.push(c);
      drawFish();
    };
  if ($("fSim"))
    $("fSim").onclick = () => {
      f.sim = simulate(f);
      flag("sim");
      drawFish();
    };
}
function simulate(f) {
  const N = 1000,
    r = { keep: 0, risky: 0, mull: 0, lands: 0, early: 0, n: N };
  for (let i = 0; i < N; i++) {
    const h = shuffle(f.all.slice()).slice(0, 7),
      j = judge(h, f.d);
    r[j.v]++;
    r.lands += j.L;
    if (j.cheap) r.early++;
  }
  return r;
}
function simHtml(r) {
  const p = k => Math.round((r[k] / r.n) * 100);
  return `<div class="simbar" role="img" aria-label="${p("keep")}% keep, ${p("risky")}% risky, ${p("mull")}% mulligan"><span class="keep" style="width:${p("keep")}%"></span><span class="risky" style="width:${p("risky")}%"></span><span class="mull" style="width:${p("mull")}%"></span></div>
    <div class="simk"><span><i class="keep"></i>${p("keep")}% keep</span><span><i class="risky"></i>${p("risky")}% risky</span><span><i class="mull"></i>${p("mull")}% mulligan</span><span>${(r.lands / r.n).toFixed(1)} lands on average</span><span>${p("early")}% have a turn 1–2 play</span></div>
    <p class="meta" style="margin:6px 0 0">${p("mull") > 25 ? "That's a lot of mulligans. Usually it means too few or too many lands, or not enough cheap spells." : p("keep") >= 65 ? "A consistent deck: most hands are good to go." : "Reasonable. A few more cheap spells or a land-count tweak would smooth it out."}</p>`;
}
$("fishView").addEventListener("click", e => {
  const b = e.target.closest(".fc");
  if (!b || !FS) return;
  const k = +b.dataset.fk,
    f = FS;
  if (!f.kept && f.mull > 0) {
    if (f.bottom.has(k)) f.bottom.delete(k);
    else if (f.bottom.size < f.mull) f.bottom.add(k);
    drawFish();
    return;
  }
  const items = f.hand.filter(x => x.c).map(x => x.it || { card: x.c, finish: "nonfoil", qty: 0 }),
    x = f.hand.find(x => x.k === k);
  if (!x || !x.c) return;
  zf = items;
  zi = f.hand.filter(y => y.c).indexOf(x);
  zWho = "";
  eBack = false;
  drawZoom();
  $("zoomDlg").showModal();
  fitZoom();
});
