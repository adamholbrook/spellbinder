/* Play: life counter with pod mode, the game log (shared with friends), combat simulator and Wrapped.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* Play: life counter and game log */
const LCOL = ["#8f7bff", "#4fd69c", "#ffb86b", "#5ab0ff", "#ff7a85", "#e6d36b"];
const myName = () => FR.me || "You";
let L = (() => {
  try {
    const x = JSON.parse(lsGet("spellbinder.life") || "null");
    if (x && Array.isArray(x.p)) return x;
  } catch (e) {}
  return null;
})() || {
  start: 20,
  p: [
    { name: "You", life: 20, poison: 0 },
    { name: "Opponent", life: 20, poison: 0 },
  ],
};
const saveL = () => lsSet("spellbinder.life", JSON.stringify(L));
let dlT = {};
/* Pod mode: each seat can be linked to a friend's account (or you) with a deck, so "Game over" logs the game by itself.
   Commander games (start on 40) track commander damage from each opponent; 21 from one commander knocks you out. */
const isDefaultName = n => /^(you|opponent|player \d)$/i.test(String(n || "").trim());
const lDead = p => p.life <= 0 || p.poison >= 10 || Object.values(p.cmd || {}).some(v => v >= 21);
let podOpen = false;
function drawLife() {
  const v = $("lifeView"),
    n = L.p.length,
    narrow = innerWidth < innerHeight,
    cmdr = L.start === 40;
  const cols = n === 2 ? (narrow ? 1 : 2) : 2,
    people = user ? [[user.id, FR.me || "You"], ...friendIds().map(id => [id, nameOf(id)])] : [];
  v.innerHTML = `<div class="lset"><select id="lN" aria-label="Players">${[2, 3, 4].map(k => `<option value="${k}"${k === n ? " selected" : ""}>${k} players</option>`).join("")}</select><select id="lS" aria-label="Starting life">${[20, 30, 40].map(k => `<option value="${k}"${k === L.start ? " selected" : ""}>Start on ${k}${k === 40 ? " (Commander)" : ""}</option>`).join("")}</select>
      <button type="button" id="lPodB" aria-expanded="${podOpen}">Players &amp; decks</button><button type="button" id="lSpin">Who goes first?</button><span class="sp"></span><button type="button" id="lReset">New game</button><button type="button" class="primary" id="lEnd">Game over</button></div>
    ${
      podOpen
        ? `<div class="lpod"><datalist id="podDecks">${deckList()
            .map(d => `<option value="${esc(d)}">`)
            .join("")}</datalist>
      <p class="meta" style="margin:0 0 8px">${user ? (friendIds().length ? "Pick who's playing. Friends are linked to their accounts, so the game shows up in their log too." : "Add friends in Friends to pick them here. For now, type names.") : "Type each player's name."} Decks are optional, but they power the matchup stats.</p>
      ${L.p
        .map(
          (p, i) => `<div class="podrow"><span class="sw" style="background:${LCOL[i]}"></span>
        ${people.length ? `<select data-pw="${i}" aria-label="Seat ${i + 1} player"><option value="">${p.uid ? "Someone else" : "Type a name"}</option>${people.map(([id, nm]) => `<option value="${esc(id)}"${p.uid === id ? " selected" : ""}${L.p.some((q, k) => k !== i && q.uid === id) ? " disabled" : ""}>${esc(nm)}${id === user.id ? " (you)" : ""}</option>`).join("")}</select>` : ""}
        <input data-pn="${i}" value="${esc(p.name)}" maxlength="24" aria-label="Seat ${i + 1} name"${p.uid ? " readonly" : ""}><input data-pd="${i}" list="podDecks" value="${esc(p.deck || "")}" maxlength="40" placeholder="Deck (optional)" aria-label="Seat ${i + 1} deck"></div>`
        )
        .join("")}
      <div class="row"><button type="button" class="primary" id="lPodDone">Done</button></div></div>`
        : ""
    }
    <div id="lWin" hidden></div><div class="lgrid" style="--cols:${cols}">${L.p
      .map(
        (
          p,
          i
        ) => `<div class="lp${(n === 2 && narrow && i === 0) || (n > 2 && i < Math.ceil(n / 2) && narrow) ? " flip" : ""}${lDead(p) ? " dead" : ""}${L.first === i ? " first" : ""}" style="--pc:${LCOL[i]}" data-i="${i}"><button type="button" class="tap m" data-d="-1" aria-label="${esc(p.name)} lose 1 life">−</button><button type="button" class="tap p" data-d="1" aria-label="${esc(p.name)} gain 1 life">+</button>
      <div class="mid"><button type="button" class="nm" data-rn="${i}" title="Rename">${p.uid ? "🔗 " : ""}${esc(p.name)}</button>${p.deck ? `<span class="ldeck">${pips(p.deck)}${esc(p.deck)}</span>` : ""}<div class="n" aria-live="polite">${p.life}<span class="dl" id="dl${i}"></span></div><div class="row2"><button type="button" data-d="-5">−5</button><button type="button" data-d="5">+5</button><button type="button" data-po="1" title="Poison counters">☠ ${p.poison}</button></div>
      ${cmdr ? `<div class="row2 cmd">${L.p.map((q, j) => (j === i ? "" : `<span class="cmdp" style="--qc:${LCOL[j]}">${(p.cmd || {})[j] ? `<button type="button" data-cm="${j}" data-d="-1" aria-label="Undo commander damage from ${esc(q.name)}">−</button>` : ""}<button type="button" data-cm="${j}" data-d="1" title="Commander damage from ${esc(q.name)}" aria-label="Commander damage from ${esc(q.name)}: ${(p.cmd || {})[j] || 0}">⚔ ${initial(q.name)} ${(p.cmd || {})[j] || 0}</button></span>`)).join("")}</div>` : ""}</div></div>`
      )
      .join("")}</div>`;
  $("lN").onchange = e => {
    const k = +e.target.value;
    while (L.p.length < k) L.p.push({ name: "Player " + (L.p.length + 1), life: L.start, poison: 0, cmd: {} });
    L.p.length = k;
    L.first = null;
    saveL();
    drawLife();
  };
  $("lS").onchange = e => {
    L.start = +e.target.value;
    L.p.forEach(p => {
      p.life = L.start;
      p.poison = 0;
      p.cmd = {};
    });
    saveL();
    drawLife();
  };
  $("lReset").onclick = () => {
    L.p.forEach(p => {
      p.life = L.start;
      p.poison = 0;
      p.cmd = {};
    });
    L.dl = {};
    L.first = null;
    saveL();
    drawLife();
  };
  $("lPodB").onclick = () => {
    podOpen = !podOpen;
    drawLife();
  };
  if (podOpen) {
    v.querySelectorAll("[data-pw]").forEach(
      sel =>
        (sel.onchange = () => {
          const p = L.p[+sel.dataset.pw],
            id = sel.value;
          if (id) {
            p.uid = id;
            p.name = id === user.id ? FR.me || "You" : nameOf(id);
          } else {
            p.uid = "";
            if (!isDefaultName(p.name)) p.name = "";
          }
          saveL();
          drawLife();
          if (!id) v.querySelector(`[data-pn="${sel.dataset.pw}"]`)?.focus();
        })
    );
    v.querySelectorAll("[data-pn]").forEach(
      inp =>
        (inp.onchange = () => {
          const p = L.p[+inp.dataset.pn];
          if (p.uid) return;
          p.name = inp.value.trim().slice(0, 24) || "Player " + (+inp.dataset.pn + 1);
          saveL();
        })
    );
    v.querySelectorAll("[data-pd]").forEach(
      inp =>
        (inp.onchange = () => {
          L.p[+inp.dataset.pd].deck = inp.value.trim().slice(0, 40);
          saveL();
        })
    );
    $("lPodDone").onclick = () => {
      v.querySelectorAll("[data-pn],[data-pd]").forEach(x => x.dispatchEvent(new Event("change")));
      podOpen = false;
      drawLife();
    };
  }
  $("lSpin").onclick = () => {
    const tiles = [...v.querySelectorAll(".lp")],
      win = Math.floor(Math.random() * tiles.length),
      steps = tiles.length * 3 + win;
    let k = 0;
    flag("spin");
    v.querySelectorAll(".lp").forEach(t => t.classList.remove("first"));
    $("lSpin").disabled = true;
    const tick = () => {
      tiles.forEach(t => t.classList.remove("spin"));
      tiles[k % tiles.length].classList.add("spin");
      if (k >= steps) {
        tiles[k % tiles.length].classList.remove("spin");
        L.first = win;
        saveL();
        drawLife();
        toast(`${L.p[win].name} goes first`);
        return;
      }
      k++;
      setTimeout(tick, 60 + k * k * 1.2);
    };
    tick();
  };
  $("lEnd").onclick = () => {
    const w = $("lWin"),
      alive = L.p.map((p, i) => i).filter(i => !lDead(L.p[i]));
    w.hidden = false;
    w.innerHTML = `<div class="winpick"><b>Who won?</b>${L.p.map((p, i) => `<button type="button" data-win="${i}"${alive.length === 1 && alive[0] === i ? ' class="primary"' : ""}>${esc(p.name)}</button>`).join("")}<button type="button" data-win="-1">Draw</button><button type="button" data-win="x">Cancel</button></div>`;
  };
}
$("lifeView").onclick = async e => {
  const b = e.target.closest("button");
  if (!b) return;
  const lp = b.closest(".lp");
  if (b.dataset.win != null) {
    if (b.dataset.win === "x") {
      $("lWin").hidden = true;
      return;
    }
    const w = +b.dataset.win;
    flag("life");
    const players = L.p.map((p, i) => ({ name: pName(p), uid: p.uid || "", deck: p.deck || "", won: i === w })), // a seat linked before names loaded says "You"
      fmt = L.start === 40 ? "Commander" : "Casual";
    /* everyone named (or linked): log it straight away; otherwise open the form so names can be filled in */
    if (players.every(p => p.uid || !isDefaultName(p.name))) {
      const g = cleanGame({ id: uid(), date: today(), format: fmt, players, note: "" });
      g.players = g.players.map(p => (p.uid ? p : linkPlayer(p)));
      try {
        await saveGame(g);
        if (user && g.players.some(p => p.uid && p.uid !== user.id)) flag("podlog");
        GF = null;
        toast("Game logged");
        pop("Logged");
        L.p.forEach(p => {
          p.life = L.start;
          p.poison = 0;
          p.cmd = {};
        });
        L.first = null;
        saveL();
        setPT("log", true);
        return;
      } catch (x) {
        toast("Couldn't log it automatically, so check the details and save.");
      }
    }
    GF = { date: today(), format: fmt, players, note: "" };
    setPT("log", true);
    return;
  }
  if (b.dataset.rn != null) {
    if (L.p[+b.dataset.rn].uid) {
      podOpen = true;
      drawLife();
      return;
    }
    renameP(+b.dataset.rn);
    return;
  }
  if (!lp) return;
  const i = +lp.dataset.i,
    p = L.p[i];
  if (b.dataset.cm != null) {
    const j = +b.dataset.cm,
      d = +b.dataset.d;
    p.cmd = p.cmd || {};
    const before = p.cmd[j] || 0;
    p.cmd[j] = Math.max(0, before + d);
    if (p.cmd[j] !== before) p.life -= d;
    if (p.cmd[j] >= 21 && before < 21) flag("cmdkill");
    saveL();
    drawLife();
    return;
  }
  if (b.dataset.po) {
    p.poison = (p.poison + 1) % 11;
  } else {
    const d = +b.dataset.d;
    p.life += d;
    L.dl = L.dl || {};
    L.dl[i] = (dlT[i] ? L.dl[i] || 0 : 0) + d;
    clearTimeout(dlT[i]);
    dlT[i] = setTimeout(() => {
      dlT[i] = 0;
      L.dl[i] = 0;
      const x = $("dl" + i);
      if (x) x.classList.remove("on");
    }, 1400);
  }
  if (p.life < 0 && !flags().neg) flag("neg");
  saveL();
  const n = lp.querySelector(".n");
  n.firstChild.textContent = p.life;
  const x = $("dl" + i);
  if (x && L.dl && L.dl[i]) {
    x.textContent = (L.dl[i] > 0 ? "+" : "") + L.dl[i];
    x.classList.add("on");
  }
  lp.querySelector("[data-po]").textContent = "☠ " + p.poison;
  lp.classList.toggle("dead", lDead(p));
};
function renameP(i) {
  const lp = document.querySelector(`.lp[data-i="${i}"] .nm`);
  if (!lp) return;
  const inp = document.createElement("input");
  inp.value = L.p[i].name;
  inp.maxLength = 24;
  inp.setAttribute("list", "gNames");
  inp.className = "nm";
  inp.style.color = "#11121d";
  inp.style.width = "12em";
  lp.replaceWith(inp);
  inp.focus();
  inp.select();
  const done = () => {
    L.p[i].name = inp.value.trim().slice(0, 24) || "Player " + (i + 1);
    saveL();
    drawLife();
  };
  inp.onblur = done;
  inp.onkeydown = e => {
    if (e.key === "Enter") inp.blur();
  };
}
addEventListener("resize", () => {
  if ($("playDlg").open && !$("lifeView").hidden && !document.activeElement?.closest?.(".lp")) drawLife();
});

/* Game log: signed in → Supabase "games" table; otherwise this browser only */
const today = () => new Date().toLocaleDateString("en-CA");
let G = { mine: [], friends: [], orders: [], loaded: false, err: "" },
  GF = null,
  GO = null /* the night being re-ordered: { date, ids } with the first game played first */,
  GKEY = "spellbinder.games",
  GOKEY = "spellbinder.gameorder";
const pkey = p =>
  p.uid
    ? "u:" + p.uid
    : "n:" +
      String(p.name || "")
        .trim()
        .toLowerCase();
function cleanGame(g) {
  if (!g || !Array.isArray(g.players)) return null;
  return {
    id: String(g.id || ""),
    date: /^\d{4}-\d{2}-\d{2}$/.test(g.date) ? g.date : "",
    format: String(g.format || "").slice(0, 30),
    note: String(g.note || "").slice(0, 300),
    players: g.players.slice(0, 6).map(p => ({
      name: String(p.name || "?").slice(0, 24),
      uid: typeof p.uid === "string" && /^[\w-]{1,64}$/.test(p.uid) ? p.uid : "",
      deck: String(p.deck || "").slice(0, 40),
      won: !!p.won,
    })),
  };
}
/* The order games were played in on a night. By default that's the order they were logged; re-ordering saves a small row of
   its own ("order:<date>") rather than touching the games, so it also works for games a friend logged. Each entry lists
   every id a game goes by, because two friends can each have logged it. The most recent re-order wins. */
function cleanOrder(o) {
  if (!o || o.kind !== "order" || !Array.isArray(o.ids)) return null;
  return {
    id: "order:" + String(o.date || ""),
    kind: "order",
    date: String(o.date || ""),
    at: +o.at || 0,
    ids: o.ids
      .filter(Array.isArray)
      .slice(0, 100)
      .map(k => k.slice(0, 6).map(x => String(x).slice(0, 64))),
  };
}
async function saveOrder(date, ids) {
  const o = cleanOrder({ kind: "order", date, at: Date.now(), ids });
  if (db && user) ok(await db.from("games").upsert({ user_id: user.id, id: o.id, data: o }));
  G.orders = G.orders.filter(x => x.by || x.id !== o.id).concat(o);
  if (!db || !user) lsSet(GOKEY, JSON.stringify(G.orders));
  setTimeout(queueBadges, 50);
}
const byLogged = (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
  byPlayed = (a, b) => a.date.localeCompare(b.date) || (a.seq || 0) - (b.seq || 0) || a.id.localeCompare(b.id);
/* Number each night's games. An order only shuffles the games it knows about among the places they already hold, so a game
   logged later, or one the friend who re-ordered can't see, stays where it was. */
function numberGames(games) {
  const nights = new Map();
  for (const g of games.slice().sort(byLogged)) {
    if (!nights.has(g.date)) nights.set(g.date, []);
    nights.get(g.date).push(g);
  }
  for (const o of G.orders.slice().sort((a, b) => a.at - b.at)) {
    const gs = nights.get(o.date);
    if (!gs) continue;
    const pos = new Map(o.ids.flatMap((k, i) => k.map(id => [id, i]))),
      at = g => [g.id, ...(g.alts || [])].map(id => pos.get(id)).find(x => x != null),
      slots = gs.map((g, i) => (at(g) != null ? i : -1)).filter(i => i >= 0),
      known = slots.map(i => gs[i]).sort((a, b) => at(a) - at(b));
    slots.forEach((i, k) => (gs[i] = known[k]));
  }
  for (const gs of nights.values()) gs.forEach((g, i) => (g.seq = i + 1));
  return games;
}
async function loadGames() {
  G.err = "";
  if (!db || !user) {
    try {
      G.mine = (JSON.parse(lsGet(GKEY) || "[]") || []).map(cleanGame).filter(Boolean);
    } catch (e) {
      G.mine = [];
    }
    try {
      G.orders = (JSON.parse(lsGet(GOKEY) || "[]") || []).map(cleanOrder).filter(Boolean);
    } catch (e) {
      G.orders = [];
    }
    G.friends = [];
    G.loaded = true;
    return;
  }
  try {
    if (!FR.names[user.id]) await loadFriends().catch(() => {});
    const rows0 = await all("games", "id,data", user.id, "id");
    G.mine = rows0.map(r => cleanGame(r.data)).filter(Boolean);
    /* gathered here and swapped in together at the end: two loads can overlap (signing in, then opening the log), and
       adding to a shared list as they go would show a friend's games twice */
    const orders = rows0.map(r => cleanOrder(r.data)).filter(Boolean),
      friends = [];
    if (!D.loaded) {
      D.list = rows0
        .filter(r => r.id.startsWith("deck:"))
        .map(r => cleanDeck(r.data))
        .filter(Boolean);
      D.loaded = true;
    }
    for (const f of new Set([...FR.in])) {
      try {
        const rows = await all("games", "id,data", f, "id");
        keepFriendDecks(f, rows);
        for (const r of rows) {
          const o = cleanOrder(r.data);
          if (o) orders.push({ ...o, by: f });
          const g = cleanGame(r.data);
          if (g && g.players.some(p => p.uid === user.id)) {
            g.by = f;
            friends.push(g);
          }
        }
      } catch (e) {}
    }
    G.orders = orders;
    G.friends = friends;
  } catch (e) {
    G.err = /games|schema cache|42P01|PGRST20/.test((e.message || "") + (e.code || "")) ? "setup" : "load";
  }
  G.loaded = true;
}
async function saveGame(g) {
  setTimeout(queueBadges, 50);
  if (!db || !user) {
    const l = G.mine.filter(x => x.id !== g.id);
    l.push(g);
    G.mine = l;
    lsSet(GKEY, JSON.stringify(l));
    return;
  }
  ok(await db.from("games").upsert({ user_id: user.id, id: g.id, data: g }));
  G.mine = G.mine.filter(x => x.id !== g.id).concat(g);
}
async function delGame(id) {
  if (!db || !user) {
    G.mine = G.mine.filter(x => x.id !== id);
    lsSet(GKEY, JSON.stringify(G.mine));
    return;
  }
  ok(await db.from("games").delete().eq("user_id", user.id).eq("id", id));
  G.mine = G.mine.filter(x => x.id !== id);
}
function meKey() {
  return user ? "u:" + user.id : "n:" + myName().toLowerCase();
}
function linkPlayer(p) {
  const nm = p.name.trim(),
    lc = nm.toLowerCase();
  p.name = nm;
  if (user && (lc === "you" || lc === "me" || lc === (FR.me || "").toLowerCase())) {
    p.uid = user.id;
    p.name = FR.me || "You";
    return p;
  }
  if (user) {
    const hit = Object.entries(FR.names).find(([id, n]) => n.toLowerCase() === lc);
    if (hit) p.uid = hit[0];
  }
  return p;
}
/* The same game can be logged by two friends: keep one copy (yours), and note that they logged it too */
const gSig = g =>
  g.date +
  "|" +
  g.players.map(pkey).sort().join(",") +
  "|" +
  g.players
    .filter(p => p.won)
    .map(pkey)
    .sort()
    .join(",");
function allGames() {
  const mine = new Map(G.mine.map(g => [gSig(g), g])),
    out = G.mine.map(g => ({ ...g, also: "", alts: [], from: [] }));
  for (const g of G.friends.slice().sort(byLogged)) {
    const k = gSig(g);
    if (mine.has(k)) {
      /* the same pairing and result can happen twice in a night: match first with first, second with second */
      const same = out.filter(x => x.from && gSig(x) === k).sort(byLogged),
        m = same.find(x => !x.from.includes(g.by)) || same[0];
      if (m) {
        m.also = g.by;
        m.alts.push(g.id);
        m.from.push(g.by);
      }
    } else out.push(g);
  }
  return numberGames(out);
}
function gameStats(games) {
  const me = meKey(),
    mine = games.filter(g => g.players.some(p => pkey(p) === me)).sort(byPlayed);
  const res = g => {
    const p = g.players.find(p => pkey(p) === me);
    return g.players.some(x => x.won) ? (p.won ? "W" : "L") : "D";
  };
  const w = mine.filter(g => res(g) === "W").length,
    l = mine.filter(g => res(g) === "L").length;
  let st = 0,
    sk = "";
  for (let i = mine.length - 1; i >= 0; i--) {
    const r = res(mine[i]);
    if (!sk) sk = r;
    if (r !== sk) break;
    st++;
  }
  const h2h = new Map(),
    decks = new Map(),
    mu = new Map();
  for (const g of mine) {
    const r = res(g),
      p = g.players.find(p => pkey(p) === me);
    if (p.deck)
      for (const o of g.players)
        if (pkey(o) !== me && o.deck) {
          const k = p.deck.toLowerCase() + "|" + pkey(o) + "|" + o.deck.toLowerCase(),
            x = mu.get(k) || { mine: p.deck, opp: (o.uid && FR.names[o.uid]) || o.name, od: o.deck, w: 0, l: 0, d: 0 };
          x[r === "W" ? "w" : r === "L" ? "l" : "d"]++;
          mu.set(k, x);
        }
    for (const o of g.players)
      if (pkey(o) !== me) {
        const k = pkey(o),
          x = h2h.get(k) || { name: (o.uid && FR.names[o.uid]) || o.name, w: 0, l: 0, d: 0, dk: new Map() };
        x[r === "W" ? "w" : r === "L" ? "l" : "d"]++;
        if (p.deck) {
          const dk = x.dk.get(p.deck.toLowerCase()) || { name: p.deck, w: 0, l: 0 };
          if (r === "W") dk.w++;
          if (r === "L") dk.l++;
          x.dk.set(p.deck.toLowerCase(), dk);
        }
        h2h.set(k, x);
      }
    if (p.deck) {
      const k = p.deck.toLowerCase(),
        x = decks.get(k) || { name: p.deck, n: 0, w: 0 };
      x.n++;
      if (r === "W") x.w++;
      decks.set(k, x);
    }
  }
  return {
    n: mine.length,
    w,
    l,
    form: mine.slice(-5).map(res),
    streak: st
      ? `${st} ${sk === "W" ? "win" : sk === "L" ? "loss" : "draw"}${st > 1 ? (sk === "L" ? "es" : "s") : ""}`
      : "",
    sk,
    st,
    h2h: [...h2h.values()].sort((a, b) => b.w + b.l + b.d - (a.w + a.l + a.d)),
    decks: [...decks.values()].sort((a, b) => b.n - a.n),
    matchups: [...mu.values()].sort((a, b) => b.w + b.l + b.d - (a.w + a.l + a.d) || b.w - b.l - (a.w - a.l)),
  };
}
/* Night MVP: most wins that night (ties shared). Season table: everyone in the games you can see, by wins then win rate. */
function nightMvp(gs) {
  if (gs.length < 2) return null;
  const w = new Map();
  for (const g of gs)
    for (const p of g.players) {
      const k = pkey(p),
        x = w.get(k) || { name: pName(p), key: k, w: 0, n: 0 };
      x.n++;
      if (p.won) x.w++;
      w.set(k, x);
    }
  const l = [...w.values()],
    top = Math.max(0, ...l.map(x => x.w));
  if (!top) return null;
  return { w: top, who: l.filter(x => x.w === top) };
}
function seasonTable(games) {
  const m = new Map();
  for (const g of games)
    for (const p of g.players) {
      const k = pkey(p),
        x = m.get(k) || { key: k, name: pName(p), n: 0, w: 0, mvp: 0 };
      x.n++;
      if (p.won) x.w++;
      m.set(k, x);
    }
  const nights = new Map();
  for (const g of games) {
    if (!nights.has(g.date)) nights.set(g.date, []);
    nights.get(g.date).push(g);
  }
  for (const gs of nights.values()) {
    const mv = nightMvp(gs);
    if (mv)
      for (const x of mv.who) {
        const r = m.get(x.key);
        if (r) r.mvp++;
      }
  }
  return [...m.values()].sort((a, b) => b.w - a.w || b.w / b.n - a.w / a.n || b.n - a.n);
}
const monthKey = d => (d || "").slice(0, 7),
  monthName = k => {
    const x = new Date(k + "-15T12:00:00");
    return isNaN(x) ? k : x.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  };
let GSEASON = "";
function nameList() {
  const s = new Set([myName()]);
  Object.values(FR.names).forEach(n => s.add(n));
  [...G.mine, ...G.friends].forEach(g => g.players.forEach(p => s.add(p.name)));
  L.p.forEach(p => s.add(p.name));
  return [...s].filter(Boolean).slice(0, 60);
}
function deckList() {
  const s = new Set();
  [...G.mine, ...G.friends].forEach(g => g.players.forEach(p => p.deck && s.add(p.deck)));
  D.list.forEach(d => s.add(d.name));
  friendDecks().forEach(d => s.add(d.name));
  own().forEach(i => (i.tags || []).forEach(t => /deck/i.test(t) && s.add(t)));
  /* a retired deck isn't offered for new games, unless a new one has taken its name */
  const all_ = [...D.list, ...friendDecks()],
    inPlay = new Set(all_.filter(d => !d.retired).map(d => deckKey(d.name))),
    gone = new Set(all_.filter(d => d.retired && !inPlay.has(deckKey(d.name))).map(d => deckKey(d.name)));
  return [...s].filter(n => !gone.has(deckKey(n))).slice(0, 80);
}
/* Mana pips for a deck: a saved deck's own colours, otherwise colour words in its name ("Mono white", "Blue / Black", "WG lifegain") */
const MANA = { W: "#f3ecd2", U: "#4a8be8", B: "#a08aa8", R: "#ec5b45", G: "#45b066" };
function deckCols(name) {
  if (!name) return [];
  const d = [...D.list, ...friendDecks()]
    .sort((a, b) => !!a.retired - !!b.retired)
    .find(x => x.name.toLowerCase() === name.toLowerCase());
  if (d && d.cols.length) return d.cols;
  const out = [],
    t = name.toLowerCase(),
    add = c => {
      if (!out.includes(c)) out.push(c);
    };
  [
    ["white", "W"],
    ["blue", "U"],
    ["black", "B"],
    ["red", "R"],
    ["green", "G"],
  ].forEach(([w, c]) => {
    if (new RegExp("\\b" + w + "\\b").test(t)) add(c);
  });
  for (const tok of name.split(/[\s/,+-]+/)) if (/^[WUBRG]{1,5}$/.test(tok)) [...tok].forEach(add);
  return "WUBRG".split("").filter(c => out.includes(c));
}
const pips = name =>
  deckCols(name)
    .map(
      c =>
        `<span class="mp" style="background:${MANA[c]}" title="${{ W: "White", U: "Blue", B: "Black", R: "Red", G: "Green" }[c]}"></span>`
    )
    .join("");
const pName = p => (p.uid && FR.names[p.uid]) || p.name;
const initial = n => esc((String(n || "?").trim()[0] || "?").toUpperCase());
/* Old games typed "Chris" before he was linked: offer to link those names to a friend (or to you) */
function unlinkedNames() {
  if (!user) return [];
  let ign = [];
  try {
    ign = JSON.parse(lsGet("spellbinder.nolink") || "[]") || [];
  } catch (e) {}
  const m = new Map();
  for (const g of G.mine)
    for (const p of g.players)
      if (!p.uid) {
        const k = p.name.trim().toLowerCase();
        if (!k || ign.includes(k)) continue;
        const x = m.get(k) || { key: k, name: p.name.trim(), n: 0 };
        x.n++;
        m.set(k, x);
      }
  return [...m.values()].sort((a, b) => b.n - a.n).slice(0, 3);
}
function guessFriend(n) {
  const lc = n.toLowerCase(),
    fr = friendIds();
  return (
    fr.find(id => nameOf(id).toLowerCase() === lc) ||
    fr.find(id => nameOf(id).toLowerCase().split(/\s+/)[0] === lc.split(/\s+/)[0]) ||
    ""
  );
}
async function linkName(key, to) {
  const id = to === "me" ? user.id : to;
  let n = 0;
  for (const g of G.mine) {
    if (!g.players.some(p => !p.uid && p.name.trim().toLowerCase() === key)) continue;
    const c = JSON.parse(JSON.stringify(g));
    c.players.forEach(p => {
      if (!p.uid && p.name.trim().toLowerCase() === key) {
        p.uid = id;
        p.name = to === "me" ? FR.me || p.name : nameOf(id);
      }
    });
    await saveGame(c);
    n++;
  }
  return n;
}
const longDate = d => {
  const x = new Date(d + "T12:00:00");
  return isNaN(x) ? d || "Undated" : x.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" });
};
function gameCard(g, num) {
  const me = meKey(),
    mineP = g.players.find(p => pkey(p) === me),
    anyWin = g.players.some(p => p.won),
    r = !mineP ? "" : anyWin ? (mineP.won ? "W" : "L") : "D";
  const tile = p =>
    `<div class="vt${p.won ? " won" : anyWin ? " lost" : ""}">${p.won ? '<div class="crown">♛ Winner</div>' : '<div class="crown"></div>'}<div class="vn">${esc(pName(p))}${pkey(p) === me && pName(p).toLowerCase() !== "you" ? ' <span class="you">you</span>' : ""}</div><div class="vd">${deckLink(p, g)}</div></div>`;
  const two = g.players.length === 2;
  return `<article class="vgame${r ? " r" + r : ""}">${two ? `<div class="vs2">${tile(g.players[0])}<div class="vsx">VS</div>${tile(g.players[1])}</div>` : `<div class="vsn">${g.players.map(tile).join("")}</div>`}
    <div class="vfoot"><span class="meta">Game ${num}${g.format ? " · " + esc(g.format) : ""}${r ? ` · <b class="${r === "W" ? "up" : r === "L" ? "down" : ""}">${{ W: "Win", L: "Loss", D: "Draw" }[r]}</b>` : ""} · ${g.by ? `logged by ${esc(FR.names[g.by] || "a friend")}` : "logged by you"}${g.also ? ` · ${esc(FR.names[g.also] || "a friend")} logged it too` : ""}</span>
    ${g.by ? '<span class="meta">Read only</span>' : `<span class="acts"><button type="button" data-ge="${esc(g.id)}">Edit</button><button type="button" data-gd="${esc(g.id)}">Delete</button></span>`}</div>${g.note ? `<div class="vnote">${esc(g.note)}</div>` : ""}</article>`;
}
/* Re-ordering a night: short rows, latest game at the top like the log itself. Drag the handle, or use the arrows. */
function orderList(gs) {
  const rows = GO.ids
    .map(id => gs.find(g => g.id === id))
    .filter(Boolean)
    .reverse();
  const line = g => {
    const w = g.players.filter(p => p.won).map(pName),
      l = g.players.filter(p => !p.won).map(pName),
      dk = g.players.filter(p => p.deck).map(p => p.deck);
    return `<span class="gtxt"><b>${w.length ? `${esc(w.join(" & "))} beat ${esc(l.join(", "))}` : `${esc(l.join(" & "))} drew`}</b>${dk.length ? `<span class="meta">${esc(dk.join(" vs "))}</span>` : ""}</span>`;
  };
  return `<div class="gorder"><p class="meta">Put them in the order you played them: first game at the bottom, last at the top.</p><ol class="olist" id="gOrd">${rows
    .map(
      (g, i) =>
        `<li class="orow" data-oid="${esc(g.id)}"><span class="ohand" aria-hidden="true">⠿</span><span class="onum">${rows.length - i}</span>${line(g)}<span class="oarr"><button type="button" data-omv="1" aria-label="Move game ${rows.length - i} up"${i ? "" : " disabled"}>↑</button><button type="button" data-omv="-1" aria-label="Move game ${rows.length - i} down"${i < rows.length - 1 ? "" : " disabled"}>↓</button></span></li>`
    )
    .join(
      ""
    )}</ol><div class="row"><button type="button" class="primary" data-osave="1">Save order</button><button type="button" data-ocancel="1">Cancel</button></div></div>`;
}
/* read the rows back off the page (after a drag), then renumber them in place */
function readOrder() {
  const li = [...document.querySelectorAll("#gOrd .orow")];
  GO.ids = li.map(x => x.dataset.oid).reverse();
  li.forEach((x, i) => {
    const n = li.length - i,
      [up, dn] = x.querySelectorAll("[data-omv]");
    x.querySelector(".onum").textContent = n;
    up.disabled = !i;
    dn.disabled = i === li.length - 1;
    up.setAttribute("aria-label", `Move game ${n} up`);
    dn.setAttribute("aria-label", `Move game ${n} down`);
  });
}
$("logView").addEventListener("pointerdown", e => {
  const h = e.target.closest(".ohand");
  if (!h || e.button) return;
  e.preventDefault();
  const row = h.closest(".orow"),
    list = row.parentElement;
  let y0 = e.clientY;
  row.classList.add("drag");
  const move = ev => {
      if (ev.pointerId !== e.pointerId) return;
      row.style.transform = `translateY(${ev.clientY - y0}px)`;
      /* swap with a neighbour once the finger passes its middle, and keep the row under the finger */
      for (;;) {
        const pv = row.previousElementSibling,
          nx = row.nextElementSibling,
          top = row.offsetTop;
        if (pv && ev.clientY < pv.getBoundingClientRect().top + pv.offsetHeight / 2) pv.before(row);
        else if (nx && ev.clientY > nx.getBoundingClientRect().top + nx.offsetHeight / 2) nx.after(row);
        else break;
        y0 += row.offsetTop - top;
        row.style.transform = `translateY(${ev.clientY - y0}px)`;
      }
    },
    end = ev => {
      if (ev.pointerId !== e.pointerId) return;
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", end);
      document.removeEventListener("pointercancel", end);
      row.classList.remove("drag");
      row.style.transform = "";
      if (GO && list.isConnected) readOrder();
    };
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", end);
  document.addEventListener("pointercancel", end);
});
async function drawLog() {
  const v = $("logView");
  if (!G.loaded) {
    v.innerHTML = '<p class="meta">Loading your games…</p>';
    await loadGames();
  }
  if (G.err === "setup") {
    v.innerHTML =
      "<p class=\"meta\">The game log isn't set up yet. Run games.sql in the Supabase SQL Editor (it's in the repo), then reopen this.</p>";
    return;
  }
  const all_ = allGames().sort((a, b) => byPlayed(b, a)),
    st = gameStats(all_),
    pct = st.n ? Math.round((st.w / st.n) * 100) : 0;
  const chips =
    GF && user
      ? [[user.id, FR.me || "You"], ...friendIds().map(id => [id, nameOf(id)])].filter(
          ([id]) => !GF.players.some(p => p.uid === id)
        )
      : [];
  const form = GF
    ? `<form class="gform" id="gForm"><div class="top"><label>Date<input type="date" id="gDate" value="${esc(GF.date)}" required></label><label>Format<input id="gFmt" list="gFmts" value="${esc(GF.format)}" maxlength="30"></label></div>
    <div class="meta">${user ? (friendIds().length ? "Tap a friend to add them, so the game shows up in their log too. Type a name for anyone else." : "Add friends in Friends to pick them here and share games with them. For now, type each player's name.") : "Players: type a name, pick who won."}</div>
    ${chips.length ? `<div class="gchips">${chips.map(([id, n]) => `<button type="button" class="gchip" data-addf="${esc(id)}"><span class="av">${initial(n)}</span>+ ${esc(n)}</button>`).join("")}</div>` : ""}
    ${GF.players.map((p, i) => `<div class="pl"><label><input type="radio" name="gWon" value="${i}"${p.won ? " checked" : ""} aria-label="Player ${i + 1} won"> Won</label><input class="pn${p.uid ? " linked" : ""}" data-i="${i}" list="gNames" placeholder="Player name" aria-label="Player ${i + 1} name" value="${esc(p.uid ? pName(p) : p.name)}" maxlength="24" required${p.uid ? ' readonly title="Linked to their Spellbinder account"' : ""}><input class="deck" data-i="${i}" list="gDecks" placeholder="Deck (optional)" aria-label="Player ${i + 1} deck" value="${esc(p.deck)}" maxlength="40"><button type="button" data-rmp="${i}"${GF.players.length <= 2 ? " disabled" : ""} aria-label="Remove player">✕</button></div>`).join("")}
    <div class="row"><button type="button" id="gAddP"${GF.players.length >= 6 ? " disabled" : ""}>Add player</button><label style="display:flex;align-items:center;gap:6px"><input type="radio" name="gWon" value="-1"${GF.players.every(p => !p.won) ? " checked" : ""} style="width:auto"> Draw</label></div>
    <label>Note<input id="gNote" maxlength="300" value="${esc(GF.note)}" placeholder="Lyra carried, Ben forgot his trigger"></label>
    <div class="row"><button class="primary">${GF.id ? "Save changes" : "Save game"}</button><button type="button" id="gCancel">Cancel</button></div></form>`
    : "";
  const ul = GF ? [] : unlinkedNames(),
    fr = friendIds();
  const links =
    ul.length && (fr.length || ul.some(u => u.key === (FR.me || "").toLowerCase()))
      ? ul
          .map(u => {
            const gs = guessFriend(u.name);
            return `<div class="glink"><span>“${esc(u.name)}” in ${plural(u.n, "game")} isn't linked to an account yet.</span>
      <select data-lk="${esc(u.key)}" aria-label="Who is ${esc(u.name)}?"><option value="">Who is this?</option><option value="me">That's me</option>${fr.map(id => `<option value="${esc(id)}"${id === gs ? " selected" : ""}>${esc(nameOf(id))}</option>`).join("")}</select>
      <button type="button" class="primary" data-lkgo="${esc(u.key)}">Link</button><button type="button" data-lkno="${esc(u.key)}">Not on Spellbinder</button></div>`;
          })
          .join("")
      : "";
  const months = [...new Set(all_.map(g => monthKey(g.date)).filter(Boolean))].sort().reverse(),
    cur = monthKey(today());
  if (!GSEASON || (GSEASON !== "all" && !months.includes(GSEASON)))
    GSEASON = months.includes(cur) ? cur : months[0] || "all";
  const season = {
    months,
    key: GSEASON,
    rows: seasonTable(GSEASON === "all" ? all_ : all_.filter(g => monthKey(g.date) === GSEASON)),
  };
  const top = st.h2h[0],
    dkTop = top ? [...top.dk.values()].sort((a, b) => b.w - a.w || a.l - b.l)[0] : null,
    share = top && top.w + top.l ? Math.round((top.w / (top.w + top.l)) * 100) : 50;
  const board = st.n
    ? `<div class="gboard${top && st.matchups.length && season.months.length && st.decks.length ? " full" : ""}">
      <div class="gcard rec"><div class="lbl">Your record</div><div class="recn">${st.w}<i>–</i>${st.l}${st.n - st.w - st.l ? `<i>–</i>${st.n - st.w - st.l}` : ""}</div>
        <div class="form">${st.form.map(r => `<span class="f${r}">${r}</span>`).join("")}</div><div class="meta">${plural(st.n, "game")} · ${pct}% wins${st.streak ? ` · on a ${st.streak} streak` : ""}</div></div>
      ${
        top
          ? `<div class="gcard riv"><div class="lbl">Rivalry</div><div class="rivrow"><span class="rw"><span class="av me">${initial(FR.me || "You")}</span>You</span><span class="rivn">${top.w} – ${top.l}</span><span class="rw">${esc(top.name)}<span class="av">${initial(top.name)}</span></span></div>
        <div class="rivbar"><span style="width:${share}%"></span></div><div class="meta">${dkTop && dkTop.w ? `Best deck against ${esc(top.name)}: ${esc(dkTop.name)}, ${dkTop.w}–${dkTop.l}` : `${plural(top.w + top.l + top.d, "game")} played`}</div>
        ${
          st.h2h.length > 1
            ? `<table>${st.h2h
                .slice(1, 5)
                .map(h => `<tr><td>${esc(h.name)}</td><td>${h.w}–${h.l}${h.d ? "–" + h.d : ""}</td></tr>`)
                .join("")}</table>`
            : ""
        }</div>`
          : ""
      }
      ${
        st.matchups.length
          ? `<div class="gcard mup"><div class="lbl">Matchups</div><table class="mu">${st.matchups
              .slice(0, 6)
              .map(
                m =>
                  `<tr><td><span class="mud">${pips(m.mine)}${esc(m.mine)}</span><span class="muv">vs ${esc(m.opp)}'s ${pips(m.od)}${esc(m.od)}</span></td><td class="${m.w > m.l ? "up" : m.l > m.w ? "down" : ""}">${m.w}–${m.l}${m.d ? "–" + m.d : ""}</td></tr>`
              )
              .join("")}</table></div>`
          : ""
      }
      ${
        season.months.length
          ? `<div class="gcard tab"><div class="lbl" style="display:flex;justify-content:space-between;align-items:center;gap:8px">Table<select id="gSeason" aria-label="Season">${season.months.map(k => `<option value="${k}"${k === season.key ? " selected" : ""}>${monthName(k)}</option>`).join("")}<option value="all"${season.key === "all" ? " selected" : ""}>All time</option></select></div>
        <table class="ltab"><tr><th><span class="sr">Place</span></th><th>Player</th><th>W</th><th>P</th><th>🏅</th></tr>${season.rows
          .slice(0, 8)
          .map(
            (r, i) =>
              `<tr class="${r.key === meKey() ? "me" : ""}"><td>${["🥇", "🥈", "🥉"][i] || i + 1}</td><td>${esc(r.name)}</td><td>${r.w}</td><td>${r.n}</td><td>${r.mvp || ""}</td></tr>`
          )
          .join("")}</table>
        <div class="meta" style="margin-top:6px">W wins · P played · 🏅 night MVPs</div></div>`
          : ""
      }
      ${
        st.decks.length
          ? `<div class="gcard dks"><div class="lbl">Your decks</div><table>${st.decks
              .slice(0, 6)
              .map(
                d =>
                  `<tr><td>${pips(d.name)}${esc(d.name)}</td><td>${d.w}/${d.n} · ${Math.round((d.w / d.n) * 100)}%</td></tr>`
              )
              .join("")}</table></div>`
          : ""
      }</div>`
    : GF
      ? ""
      : '<p class="meta">No games yet. Log one here, or finish a game in the Life counter and pick the winner.</p>';
  const nights = new Map();
  for (const g of all_) {
    if (!nights.has(g.date)) nights.set(g.date, []);
    nights.get(g.date).push(g);
  }
  const nightHtml = [...nights]
    .map(([d, gs]) => {
      const ns = gameStats(gs),
        opp = [...new Set(gs.flatMap(g => g.players.filter(p => pkey(p) !== meKey()).map(pName)))];
      return `<section class="gnight"><div class="nhead"><div><span class="nday">${esc(longDate(d))}</span> <span class="meta">· ${plural(gs.length, "game")}${opp.length ? " with " + esc(opp.slice(0, 3).join(", ")) + (opp.length > 3 ? " and others" : "") : ""}</span></div><span class="row nact">${ns.n > 1 ? `<span class="nrec">Night: ${ns.w}–${ns.l}${ns.n - ns.w - ns.l ? "–" + (ns.n - ns.w - ns.l) : ""}</span>` : ""}${gs.length > 1 && !(GO && GO.date === d) ? `<button type="button" class="nre" data-gore="${esc(d)}" aria-label="Reorder the games on ${esc(longDate(d))}">⇅ Reorder</button>` : ""}</span></div>
      ${(() => {
        const mv = nightMvp(gs);
        return mv
          ? `<div class="nmvp">🏅 Night MVP: <b>${mv.who.map(x => esc(x.name)).join(" &amp; ")}</b> · ${plural(mv.w, "win")}</div>`
          : "";
      })()}
      ${GO && GO.date === d ? orderList(gs) : `<div class="nline">${gs.map(g => gameCard(g, g.seq)).join("")}</div>`}</section>`;
    })
    .join("");
  v.innerHTML = `<datalist id="gNames">${nameList()
    .map(n => `<option value="${esc(n)}">`)
    .join("")}</datalist><datalist id="gDecks">${deckList()
    .map(n => `<option value="${esc(n)}">`)
    .join(
      ""
    )}</datalist><datalist id="gFmts"><option value="Casual"><option value="Commander"><option value="Draft"><option value="Sealed"></datalist>
    <div class="row" style="justify-content:flex-end;flex-wrap:wrap">${GF ? "" : `<span class="row">${all_.some(g => g.date.startsWith(today().slice(0, 4))) ? `<button type="button" id="gWrap">✨ Wrapped ${today().slice(0, 4)}</button>` : ""}<button type="button" class="primary" id="gNew">Log a game</button></span>`}</div>
    ${!user || !db ? '<p class="meta">Not signed in, so games are saved in this browser only.</p>' : ""}${G.err === "load" ? '<p class="meta">Couldn\'t load games from your account. Check your connection.</p>' : ""}${links}${form}${board}
    <div class="glist">${nightHtml}</div>`;
  const f = $("gForm");
  if (f) {
    const sync_ = () => {
      GF.date = $("gDate").value;
      GF.format = $("gFmt").value;
      GF.note = $("gNote").value;
      f.querySelectorAll(".pn").forEach(x => {
        const p = GF.players[+x.dataset.i];
        if (!p.uid) p.name = x.value;
      });
      f.querySelectorAll(".deck").forEach(x => (GF.players[+x.dataset.i].deck = x.value));
      const w = f.querySelector("[name=gWon]:checked");
      GF.players.forEach((p, i) => (p.won = w && +w.value === i));
    };
    $("gAddP").onclick = () => {
      sync_();
      GF.players.push({ name: "", uid: "", deck: "", won: false });
      drawLog();
    };
    $("gCancel").onclick = () => {
      GF = null;
      drawLog();
    };
    f.querySelectorAll("[data-rmp]").forEach(
      b =>
        (b.onclick = () => {
          sync_();
          GF.players.splice(+b.dataset.rmp, 1);
          drawLog();
        })
    );
    f.querySelectorAll("[data-addf]").forEach(
      b =>
        (b.onclick = () => {
          sync_();
          const id = b.dataset.addf,
            n = id === user.id ? FR.me || "You" : nameOf(id),
            slot = GF.players.find(p => !p.uid && !p.name.trim());
          if (slot) {
            slot.uid = id;
            slot.name = n;
          } else if (GF.players.length < 6) GF.players.push({ name: n, uid: id, deck: "", won: false });
          drawLog();
        })
    );
    f.onsubmit = async e => {
      e.preventDefault();
      sync_();
      const g = cleanGame({ ...GF, id: GF.id || uid() });
      g.players = g.players.filter(p => p.name.trim()).map(p => (p.uid ? p : linkPlayer(p)));
      if (g.players.length < 2) return toast("A game needs at least two players.");
      if (new Set(g.players.filter(p => p.uid).map(p => p.uid)).size < g.players.filter(p => p.uid).length)
        return toast("Someone's in this game twice.");
      const b = f.querySelector(".primary");
      b.disabled = true;
      try {
        await saveGame(g);
        GF = null;
        toast("Game saved");
        pop("Logged");
        drawLog();
      } catch (x) {
        b.disabled = false;
        toast(x.message || "Couldn't save the game.");
      }
    };
  }
  if ($("gSeason"))
    $("gSeason").onchange = e => {
      GSEASON = e.target.value;
      drawLog();
    };
  if ($("gWrap")) $("gWrap").onclick = () => openWrapped(all_);
  const nb = $("gNew");
  if (nb)
    nb.onclick = () => {
      GF = {
        date: today(),
        format: "Casual",
        players: [
          { name: myName(), uid: user ? user.id : "", deck: "", won: false },
          { name: "", uid: "", deck: "", won: false },
        ],
        note: "",
      };
      drawLog();
    };
}
let gDelArm = "";
$("logView").addEventListener("click", async e => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.lkgo) {
    const k = b.dataset.lkgo,
      to = $("logView").querySelector(`[data-lk="${CSS.escape(k)}"]`).value;
    if (!to) return toast("Pick who this is first.");
    b.disabled = true;
    try {
      const n = await linkName(k, to);
      flag("linked");
      toast(
        to === "me"
          ? `Linked ${plural(n, "game")} to you`
          : `Linked ${plural(n, "game")} to ${nameOf(to)}. They'll see them in their log now.`
      );
      drawLog();
    } catch (x) {
      b.disabled = false;
      toast(x.message || "Couldn't link those games.");
    }
    return;
  }
  if (b.dataset.lkno) {
    let ign = [];
    try {
      ign = JSON.parse(lsGet("spellbinder.nolink") || "[]") || [];
    } catch (_) {}
    ign.push(b.dataset.lkno);
    lsSet("spellbinder.nolink", JSON.stringify(ign.slice(-50)));
    drawLog();
    return;
  }
  if (b.dataset.gore != null) {
    const y = $("logView").scrollTop,
      gs = allGames()
        .filter(g => g.date === b.dataset.gore)
        .sort(byPlayed);
    GO = { date: b.dataset.gore, ids: gs.map(g => g.id) };
    await drawLog();
    $("logView").scrollTop = y;
    $("gOrd")?.closest(".gnight").scrollIntoView({ block: "nearest" });
    return;
  }
  if (b.dataset.omv) {
    const row = b.closest(".orow"),
      up = b.dataset.omv === "1";
    if (up) row.previousElementSibling?.before(row);
    else row.nextElementSibling?.after(row);
    readOrder();
    /* keep focus on the row, on the other arrow if this one has just run out */
    (b.disabled ? row.querySelector("[data-omv]:not(:disabled)") : b)?.focus();
    return;
  }
  if (b.dataset.osave || b.dataset.ocancel) {
    const y = $("logView").scrollTop;
    if (b.dataset.osave) {
      b.disabled = true;
      try {
        const by = new Map(allGames().map(g => [g.id, g]));
        await saveOrder(
          GO.date,
          GO.ids.map(id => [id, ...(by.get(id)?.alts || [])])
        );
        toast("Order saved");
      } catch (x) {
        b.disabled = false;
        toast(x.message || "Couldn't save the order.");
        return;
      }
    }
    GO = null;
    await drawLog();
    $("logView").scrollTop = y;
    return;
  }
  if (b.dataset.ge) {
    const g = G.mine.find(x => x.id === b.dataset.ge);
    if (g) {
      GF = JSON.parse(JSON.stringify(g));
      drawLog();
      $("logView").scrollTop = 0;
    }
  }
  if (b.dataset.gd) {
    if (gDelArm !== b.dataset.gd) {
      gDelArm = b.dataset.gd;
      b.textContent = "Tap again to delete";
      setTimeout(() => {
        if (gDelArm === b.dataset.gd) {
          gDelArm = "";
          b.textContent = "Delete";
        }
      }, 3000);
      return;
    }
    gDelArm = "";
    try {
      await delGame(b.dataset.gd);
      toast("Game deleted");
      drawLog();
    } catch (x) {
      toast(x.message || "Couldn't delete.");
    }
  }
});
function setPT(t, fromLife) {
  if (!["life", "log", "combat", "keywords"].includes(t)) t = "life";
  document.querySelectorAll("#playTabs button").forEach(b => b.setAttribute("aria-pressed", b.dataset.pt === t));
  $("lifeView").hidden = t !== "life";
  $("logView").hidden = t !== "log";
  $("combatView").hidden = t !== "combat";
  $("kwView").hidden = t !== "keywords";
  /* the log is its own screen, opened from the main page; it only has a way back if a game just sent you here */
  $("playTabs").hidden = t === "log";
  $("logHead").hidden = t !== "log";
  $("logBack").hidden = t !== "log" || !fromLife;
  $("playDlg").setAttribute("aria-label", t === "log" ? "Game log" : "Play");
  if (t === "life" || t === "combat") lsSet("spellbinder.playTab", t); // not Keywords: you look one up, then go back to your game
  t === "life" ? drawLife() : t === "log" ? drawLog() : t === "keywords" ? drawKeywords() : drawCombat();
}
$("playTabs").onclick = e => {
  const b = e.target.closest("[data-pt]");
  if (b) setPT(b.dataset.pt);
};
$("logBack").onclick = () => setPT("life");
function openPlay(t) {
  GO = null;
  G.loaded = false;
  if (!D.loaded) loadDecks().catch(() => {});
  if (L.p[0] && /^you$/i.test(L.p[0].name) && user) {
    L.p[0].name = FR.me || "You";
    L.p[0].uid = user.id;
    saveL();
  }
  $("playDlg").showModal();
  setPT(t);
}
$("playBtn").onclick = () => openPlay(lsGet("spellbinder.playTab") === "combat" ? "combat" : "life");
$("logBtn").onclick = () => openPlay("log");

/* Combat simulator: an exact, rules-based answer to "what happens if I block with this?" for the common combat keywords.
   Cards are looked up on Scryfall for power, toughness and keywords; everything can be tweaked for pumps and counters. */
const CKW = [
  "Flying",
  "Reach",
  "Menace",
  "First strike",
  "Double strike",
  "Deathtouch",
  "Trample",
  "Lifelink",
  "Indestructible",
  "Defender",
];
const cbSlot = () => ({ name: "", img: "", p: 2, t: 2, kw: new Set(), loading: false, err: "" });
let CB = { att: Object.assign(cbSlot(), { name: "Attacker" }), blk: [Object.assign(cbSlot(), { name: "Blocker" })] };
async function cbLoad(slot, name) {
  slot.loading = true;
  slot.err = "";
  drawCombat();
  try {
    let j = await api("/cards/named?exact=" + encodeURIComponent(name));
    if (!j || !j.id) j = await api("/cards/named?fuzzy=" + encodeURIComponent(name));
    if (!j || !j.id) throw new Error("Couldn't find that card.");
    const f = j.card_faces ? j.card_faces[0] : j;
    if (f.power == null) {
      slot.err = `${j.name} isn't a creature, so it can't fight. Set power and toughness yourself if it becomes one.`;
    }
    slot.name = j.name;
    slot.img = (j.image_uris || f.image_uris || {}).normal || "";
    slot.p = parseInt(f.power) || 0;
    slot.t = parseInt(f.toughness) || 0;
    slot.kw = new Set((j.keywords || []).map(k => CKW.find(x => x.toLowerCase() === k.toLowerCase())).filter(Boolean));
  } catch (e) {
    slot.err = e.message || "Couldn't look that card up.";
  }
  slot.loading = false;
  drawCombat();
}
function resolveCombat(A, Bs) {
  const has = (x, k) => x.kw.has(k),
    steps = [],
    out = { playerDmg: 0, gain: { att: 0, blk: 0 }, dead: new Set(), notes: [] },
    nm = x => x.name || "Creature";
  if (has(A, "Defender")) {
    out.notes.push(`${nm(A)} has defender, so it can't attack.`);
    return out;
  }
  let blk = Bs.filter(b => {
    if (has(A, "Flying") && !has(b, "Flying") && !has(b, "Reach")) {
      out.notes.push(
        `${nm(b)} can't block: ${nm(A)} has flying, and only creatures with flying or reach can block it.`
      );
      return false;
    }
    return true;
  });
  if (has(A, "Menace") && blk.length === 1) {
    out.notes.push(`${nm(A)} has menace, so it can't be blocked by just one creature. It's unblocked.`);
    blk = [];
  }
  const st = new Map([A, ...blk].map(x => [x, { dmg: 0, dt: false }])),
    alive = x => !out.dead.has(x);
  if (!blk.length) {
    const m = has(A, "Double strike") ? 2 : 1,
      d = A.p * m;
    out.playerDmg = d;
    if (has(A, "Lifelink")) out.gain.att = d;
    steps.push(
      `Unblocked: ${nm(A)} deals ${d} damage to the defending player${m === 2 ? " (double strike hits twice)" : ""}${has(A, "Lifelink") ? `, and its controller gains ${d} life (lifelink)` : ""}.`
    );
    out.steps = steps;
    return out;
  }
  const fsAny = [A, ...blk].some(x => has(x, "First strike") || has(x, "Double strike")),
    phases = fsAny ? ["first", "regular"] : ["regular"];
  const acts = (x, ph) =>
    ph === "first"
      ? has(x, "First strike") || has(x, "Double strike")
      : !has(x, "First strike") || has(x, "Double strike");
  for (const ph of phases) {
    if (!alive(A) && blk.every(b => !alive(b))) break;
    const lines = [],
      deal = [];
    if (alive(A) && acts(A, ph) && A.p > 0) {
      let left = A.p;
      const live = blk.filter(alive);
      live.forEach((b, i) => {
        const s = st.get(b),
          need = has(A, "Deathtouch") ? 1 : Math.max(0, b.t - s.dmg),
          give = i === live.length - 1 && !has(A, "Trample") ? left : Math.min(left, need);
        if (give > 0) {
          deal.push([A, b, give]);
          left -= give;
        }
      });
      if (left > 0 && has(A, "Trample")) deal.push([A, "player", left]);
    }
    for (const b of blk) if (alive(b) && acts(b, ph) && b.p > 0 && alive(A)) deal.push([b, A, b.p]);
    for (const [src, tgt, n] of deal) {
      if (tgt === "player") {
        out.playerDmg += n;
        lines.push(`${nm(src)} tramples over for ${n} to the defending player.`);
      } else {
        const s = st.get(tgt);
        s.dmg += n;
        if (has(src, "Deathtouch")) s.dt = true;
        lines.push(
          `${nm(src)} deals ${n} to ${nm(tgt)}${has(src, "Deathtouch") ? " (deathtouch: any damage is lethal)" : ""}.`
        );
      }
      if (has(src, "Lifelink")) {
        if (src === A) out.gain.att += n;
        else out.gain.blk += n;
      }
    }
    const died = [];
    for (const x of [A, ...blk]) {
      if (!alive(x)) continue;
      const s = st.get(x);
      if (((s.dmg >= x.t && x.t >= 0 && s.dmg > 0) || (s.dt && s.dmg > 0)) && !has(x, "Indestructible")) {
        out.dead.add(x);
        died.push(x);
      } else if (s.dmg >= x.t && s.dmg > 0 && has(x, "Indestructible"))
        lines.push(`${nm(x)} takes lethal damage but is indestructible, so it survives.`);
    }
    if (died.length)
      lines.push(
        `${died.map(nm).join(" and ")} ${died.length > 1 ? "die" : "dies"}${ph === "first" && phases.length > 1 ? " before dealing regular damage" : ""}.`
      );
    steps.push(
      `${phases.length > 1 ? (ph === "first" ? "First-strike damage: " : "Regular damage: ") : ""}${lines.join(" ") || "No damage is dealt."}`
    );
  }
  if (out.gain.att) steps.push(`Lifelink: the attacking player gains ${out.gain.att} life.`);
  if (out.gain.blk) steps.push(`Lifelink: the defending player gains ${out.gain.blk} life.`);
  out.steps = steps;
  out.blk = blk;
  return out;
}
function cbSlotHtml(x, role, i) {
  return `<div class="cbslot" data-cbs="${role}${i != null ? ":" + i : ""}">${x.img ? `<img src="${esc(x.img)}" alt="">` : '<span class="cbph">⚔</span>'}
  <div class="cbf"><div class="row" style="flex-wrap:nowrap"><input class="cbn" list="cbNames" value="${esc(x.name)}" placeholder="Type a card name" aria-label="${role === "att" ? "Attacker" : "Blocker"} card">${role === "blk" ? `<button type="button" class="cbx" aria-label="Remove blocker">✕</button>` : ""}</div>
    ${x.loading ? '<span class="meta">Looking it up…</span>' : x.err ? `<span class="meta" style="color:var(--down)">${esc(x.err)}</span>` : ""}
    <div class="cbpt"><label>Power<input type="number" class="cbp" value="${x.p}" min="0" max="99"></label><label>Toughness<input type="number" class="cbt" value="${x.t}" min="0" max="99"></label></div>
    <div class="cbkw">${CKW.filter(k => (role === "att" ? k !== "Reach" : k !== "Menace" && k !== "Defender"))
      .map(k => `<button type="button" class="cbk" data-kw="${k}" aria-pressed="${x.kw.has(k)}">${k}</button>`)
      .join("")}</div></div></div>`;
}
function drawCombat() {
  const v = $("combatView");
  if (v.hidden) return;
  const r = resolveCombat(CB.att, CB.blk),
    A = CB.att,
    focus =
      document.activeElement && v.contains(document.activeElement)
        ? document.activeElement.closest("[data-cbs]")?.dataset.cbs +
          "|" +
          [...document.activeElement.classList].join(".")
        : "";
  const names = [
    ...new Set(
      own()
        .filter(i => /\bCreature\b/.test(i.card.type || ""))
        .map(i => i.card.name)
    ),
  ].slice(0, 200);
  v.innerHTML = `<datalist id="cbNames">${names.map(n => `<option value="${esc(n)}">`).join("")}</datalist><div class="cbwrap"><h2 style="margin:0;font-family:var(--disp)">What happens in this fight?</h2>
    <p class="meta" style="margin:0">Pick the attacker and who blocks it. Cards fill in their power, toughness and keywords; change anything for pump spells, counters or auras.</p>
    <div class="cbgrid"><div><div class="lbl">Attacking</div>${cbSlotHtml(A, "att")}</div><div class="cbvs">VS</div><div><div class="lbl">Blocking ${CB.blk.length ? `(${CB.blk.length})` : "(nobody)"}</div>${CB.blk.map((b, i) => cbSlotHtml(b, "blk", i)).join("")}${CB.blk.length < 3 ? '<button type="button" id="cbAdd">+ Add a blocker</button>' : ""}</div></div>
    <div class="cbres"><div class="cbout">
      <span class="${r.dead.has(A) ? "dies" : "lives"}">${esc(A.name || "Attacker")}: ${r.dead.has(A) ? "dies" : "survives"}</span>
      ${(r.blk || []).map(b => `<span class="${r.dead.has(b) ? "dies" : "lives"}">${esc(b.name || "Blocker")}: ${r.dead.has(b) ? "dies" : "survives"}</span>`).join("")}
      ${r.playerDmg ? `<span class="pl">Defending player takes ${r.playerDmg}</span>` : ""}${r.gain.att ? `<span class="ll">Attacker gains ${r.gain.att} life</span>` : ""}${r.gain.blk ? `<span class="ll">Defender gains ${r.gain.blk} life</span>` : ""}</div>
      ${r.notes.map(n => `<p class="cbnote">${esc(n)}</p>`).join("")}<ol class="cbsteps">${(r.steps || []).map(s => `<li>${esc(s)}</li>`).join("")}</ol>
      <p class="meta" style="margin:0">Covers flying, reach, menace, first strike, double strike, deathtouch, trample, lifelink, indestructible and defender. Cards with unusual abilities may change the result; tap a card in your collection for its rulings.</p></div></div>`;
  if (focus) {
    const [slot, cls] = focus.split("|");
    const el = v.querySelector(`[data-cbs="${slot}"] .${cls.split(".")[0]}`);
    if (el) {
      el.focus();
      if (el.select && el.type !== "number")
        try {
          el.setSelectionRange(el.value.length, el.value.length);
        } catch (_) {}
    }
  }
  if ($("cbAdd"))
    $("cbAdd").onclick = () => {
      CB.blk.push(Object.assign(cbSlot(), { name: "Blocker " + (CB.blk.length + 1) }));
      drawCombat();
    };
}
const cbOf = el => {
  const k = el.closest("[data-cbs]")?.dataset.cbs;
  if (!k) return null;
  return k === "att" ? CB.att : CB.blk[+k.split(":")[1]];
};
$("combatView").addEventListener("click", e => {
  const b = e.target.closest("button");
  if (!b) return;
  const x = cbOf(b);
  if (b.classList.contains("cbk") && x) {
    const k = b.dataset.kw;
    x.kw.has(k) ? x.kw.delete(k) : x.kw.add(k);
    if (k === "Double strike" && x.kw.has(k)) x.kw.delete("First strike");
    if (k === "First strike" && x.kw.has(k)) x.kw.delete("Double strike");
    flag("combat");
    drawCombat();
  } else if (b.classList.contains("cbx")) {
    CB.blk.splice(+b.closest("[data-cbs]").dataset.cbs.split(":")[1], 1);
    drawCombat();
  }
});
$("combatView").addEventListener("change", e => {
  const x = cbOf(e.target);
  if (!x) return;
  if (e.target.classList.contains("cbn")) {
    const n = e.target.value.trim();
    if (n.length >= 2 && n !== x.name) {
      flag("combat");
      cbLoad(x, n);
    }
  } else if (e.target.classList.contains("cbp")) {
    x.p = Math.max(0, Math.min(99, parseInt(e.target.value) || 0));
    drawCombat();
  } else if (e.target.classList.contains("cbt")) {
    x.t = Math.max(0, Math.min(99, parseInt(e.target.value) || 0));
    drawCombat();
  }
});
/* Spellbinder Wrapped: the year so far in games, decks, rivals, packs and collection value */
function openWrapped(allG) {
  const yr = today().slice(0, 4),
    me = meKey(),
    games = allG.filter(g => g.date.startsWith(yr)),
    st = gameStats(games),
    mine = games.filter(g => g.players.some(p => pkey(p) === me)).sort(byPlayed);
  let run = 0,
    best = 0;
  for (const g of mine) {
    const p = g.players.find(p => pkey(p) === me);
    if (p.won) {
      run++;
      best = Math.max(best, run);
    } else run = 0;
  }
  const nights = new Map();
  for (const g of games) {
    if (!nights.has(g.date)) nights.set(g.date, []);
    nights.get(g.date).push(g);
  }
  let mvps = 0,
    bestNight = null;
  for (const [d, gs] of nights) {
    const mv = nightMvp(gs);
    if (mv && mv.who.some(x => x.key === me)) mvps++;
    const w = gs.filter(g => g.players.some(p => pkey(p) === me && p.won)).length;
    if (!bestNight || w > bestNight.w) bestNight = { d, w, n: gs.length };
  }
  const most = st.decks[0],
    bestDeck = st.decks.filter(d => d.n >= 2).sort((a, b) => b.w / b.n - a.w / a.n || b.n - a.n)[0],
    rival = st.h2h[0],
    nem = st.h2h.slice().sort((a, b) => b.l - a.l)[0];
  const killers = new Map();
  for (const g of mine) {
    const p = g.players.find(p => pkey(p) === me);
    if (p.won) continue;
    const w = g.players.find(x => x.won && pkey(x) !== me);
    if (w && w.deck) {
      const k = pkey(w) + "|" + w.deck.toLowerCase(),
        x = killers.get(k) || { who: pName(w), deck: w.deck, n: 0 };
      x.n++;
      killers.set(k, x);
    }
  }
  const nemDeck = [...killers.values()].sort((a, b) => b.n - a.n)[0];
  const pulls = PK.list.filter(p => p.date.startsWith(yr)).flatMap(p => p.cards),
    pull = pulls.sort((a, b) => b.v - a.v)[0],
    packs = packCount(PK.list.filter(p => p.date.startsWith(yr)));
  const jump = own()
      .map(i => ({ i, c: calc(i) }))
      .filter(x => x.c.gain != null)
      .sort((a, b) => b.c.gain - a.c.gain)[0],
    h0 = (S.history || []).find(h => h.d.startsWith(yr)),
    tot = totals();
  const badgesYr = Object.values(BG || {}).filter(t => new Date(t).getFullYear() === +yr).length;
  const card = (cls, k, big, sub) =>
    `<div class="wcard ${cls}"><div class="k">${k}</div><div class="big">${big}</div>${sub ? `<div class="sub">${sub}</div>` : ""}</div>`;
  const parts = [];
  if (mine.length) {
    parts.push(
      card("w1", "Games played", mine.length, `${st.w} won · ${Math.round((st.w / mine.length) * 100)}% win rate`)
    );
    if (best > 1) parts.push(card("w2", "Longest win streak", best, "in a row"));
    if (bestNight && bestNight.w)
      parts.push(
        card(
          "w3",
          "Best night",
          esc(longDate(bestNight.d)),
          `${plural(bestNight.w, "win")} from ${plural(bestNight.n, "game")}`
        )
      );
    if (mvps)
      parts.push(
        card("w4", "Night MVP", mvps, mvps === 1 ? "night you topped the table" : "nights you topped the table")
      );
    if (most)
      parts.push(
        card(
          "w5",
          "Most-played deck",
          `${pips(most.name)}${esc(most.name)}`,
          `${plural(most.n, "game")} · ${Math.round((most.w / most.n) * 100)}% wins`
        )
      );
    if (bestDeck && bestDeck !== most)
      parts.push(
        card("w6", "Best deck", `${pips(bestDeck.name)}${esc(bestDeck.name)}`, `${bestDeck.w}/${bestDeck.n} won`)
      );
    if (rival)
      parts.push(
        card(
          "w7",
          "Rival",
          esc(rival.name),
          `${rival.w}–${rival.l}${rival.d ? "–" + rival.d : ""} in ${plural(rival.w + rival.l + rival.d, "game")}`
        )
      );
    if (nem && nem.l && nem !== rival)
      parts.push(card("w8", "Nemesis", esc(nem.name), `beat you ${plural(nem.l, "time")}`));
    if (nemDeck)
      parts.push(
        card(
          "w8",
          "Nemesis deck",
          `${pips(nemDeck.deck)}${esc(nemDeck.deck)}`,
          `${esc(nemDeck.who)}'s deck beat you ${plural(nemDeck.n, "time")}`
        )
      );
  }
  if (pull)
    parts.push(card("w9", "Biggest pull", esc(pull.name), `${gbp(pull.v)} from ${plural(packs, "pack")} opened`));
  if (jump && jump.c.gain > 0)
    parts.push(card("w10", "Best value jump", esc(jump.i.card.name), `up ${gbp(jump.c.gain)} since you added it`));
  if (own().length)
    parts.push(
      card(
        "w11",
        "Your collection",
        gbp(tot.value),
        h0
          ? `${tot.value >= h0.v ? "up" : "down"} ${gbp(Math.abs(tot.value - h0.v))} since ${new Date(h0.d + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`
          : `${own()
              .reduce((a, i) => a + i.qty, 0)
              .toLocaleString("en-GB")} cards`
      )
    );
  if (badgesYr) parts.push(card("w12", "Badges unlocked", badgesYr, `of ${BLIST.length}`));
  $("wrapTitle").textContent = `Spellbinder Wrapped ${yr}`;
  $("wrapSub").textContent = `${FR.me ? FR.me + "'s" : "Your"} year in Magic, so far`;
  $("wrapView").innerHTML = parts.length
    ? `<div class="wgrid">${parts.map((p, i) => p.replace('<div class="wcard', `<div style="--i:${i}" class="wcard`)).join("")}</div>`
    : '<p class="meta">Play some games this year and your Wrapped fills up.</p>';
  flag("wrapped");
  $("wrapDlg").showModal();
}
