/* Pack log: single packs and whole boxes, yours and your friends'.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* ---------- Pack log ---------- */
let PK = { list: [], friends: [], loaded: false },
  PN = null, // the pack or box being logged
  PKV = null, // the id of the one being looked at
  pkY = 0, // how far down the list you were when you opened it
  pkFrom = "", // whose packs the list shows: "" for everyone, "me", or a friend
  pkMax = 30,
  PKG = null, // joining packs into a box: { ids, type, paid (null: what the packs add up to) }
  pkBy = false, // looking at a box pack by pack, rather than best first
  pkRev = 0; // goes up with every change, so a slow load can't put back an old list
const PKEY = "spellbinder.packs";
const PTYPES = ["Play booster", "Collector booster", "Draft booster", "Set booster", "Jumpstart", "Other"];
/* What's in each kind of box. The number of packs can be changed on the form, as older sets differ. `promo` is how to spot
   that box's promo card among a set's cards; `last` is what the final pack is, when it isn't like the others. */
const BOXES = {
  "Prerelease pack": { n: 6, promo: /Prerelease promo/ },
  Bundle: { n: 9, promo: /Bundle promo/ },
  "Gift bundle": { n: 10, promo: /Bundle promo/, last: "Collector booster" },
  "Play booster box": { n: 30, promo: /Buy-a-box/ },
  "Collector booster box": { n: 12, promo: /Buy-a-box/, each: "Collector booster" },
  "Other box": { n: 3, promo: null },
};
/* A saved row is one pack. The database limits how big a row can be, and a box is far over it, so a box is saved as its packs,
   each carrying the same `box`: { id, type, n: how many packs, k: which one (n is the promo) }. What you paid is on the first.
   A box made by joining packs you'd already logged also keeps what each cost, `was`, so it can be split up again. */
function cleanPack(p) {
  if (!p || p.kind !== "pack" || !Array.isArray(p.cards)) return null;
  const b = p.box && typeof p.box === "object" && p.box.id ? p.box : null,
    int = (x, lo, hi) => Math.max(lo, Math.min(hi, parseInt(x) || 0));
  return {
    id: String(p.id || "").slice(0, 64),
    kind: "pack",
    date: /^\d{4}-\d{2}-\d{2}$/.test(p.date) ? p.date : today(),
    at: Math.max(0, +p.at || 0),
    code: /^[a-z0-9]{1,8}$/.test(p.code) ? p.code : "",
    setName: String(p.setName || "").slice(0, 60),
    type: PTYPES.includes(p.type) || p.type === "Promo" ? p.type : "Other",
    paid: Math.max(0, Math.min(5000, +p.paid || 0)),
    ...(b && {
      box: {
        id: String(b.id).slice(0, 64),
        type: Object.hasOwn(BOXES, b.type) ? b.type : "Other box",
        n: int(b.n, 1, 60),
        k: int(b.k, 0, 60),
        ...(b.was != null && { was: Math.max(0, Math.min(5000, +b.was || 0)) }),
      },
    }),
    cards: p.cards
      .slice(0, 60)
      .map(c => ({
        id: String(c.id || "").slice(0, 64),
        name: String(c.name || "").slice(0, 80),
        finish: ["foil", "etched"].includes(c.finish) ? c.finish : "nonfoil",
        n: Math.max(1, Math.min(60, parseInt(c.n) || 1)),
        img: safeImg(c.img) ? c.img : "",
        v: Math.max(0, +c.v || 0),
      }))
      .filter(c => c.name),
  };
}
async function loadPacks() {
  const rev = pkRev;
  let list = PK.list,
    friends = [];
  try {
    list = await xLoad("pack:", PKEY, cleanPack);
  } catch (e) {} // keep what we had
  if (db && user) {
    if (!FR.names[user.id]) await loadFriends().catch(() => {});
    friends = await Promise.all(
      FR.in.map(async f => {
        try {
          const rows = ok(
            await db.from("games").select("id,data").eq("user_id", f).like("id", "pack:%").order("id").limit(1000)
          );
          return { id: f, packs: rows.map(r => cleanPack(r.data)).filter(Boolean) };
        } catch (e) {
          return PK.friends.find(x => x.id === f) || { id: f, packs: [] };
        }
      })
    );
  }
  if (rev === pkRev) PK.list = list;
  PK.friends = friends;
  PK.loaded = true;
}
/* Rows back into the things you bought: a pack on its own, or a box with its packs in order. `who` is "" for yours. */
function packEntries(list, who = "") {
  const m = new Map();
  for (const p of list) {
    const k = p.box ? p.box.id : p.id;
    if (!m.has(k))
      m.set(k, { id: k, who, date: p.date, at: p.at, code: p.code, setName: p.setName, type: p.box ? p.box.type : p.type, box: !!p.box, n: p.box ? p.box.n : 1, paid: 0, cards: [], rows: [] }); // prettier-ignore
    const e = m.get(k);
    e.paid += p.paid;
    e.rows.push(p);
  }
  for (const e of m.values()) {
    e.rows.sort((a, b) => (a.box?.k || 0) - (b.box?.k || 0) || a.id.localeCompare(b.id));
    e.cards = e.rows.flatMap(p => p.cards);
  }
  return [...m.values()].sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at || b.id.localeCompare(a.id));
}
const packCount = list => packEntries(list).reduce((a, e) => a + e.n, 0);
const friendPacks = fid => packEntries(PK.friends.find(f => f.id === fid)?.packs || [], fid);
const findPack = id =>
  [...packEntries(PK.list), ...PK.friends.flatMap(f => packEntries(f.packs, f.id))].find(e => e.id === id);
const packTitle = e => e.setName || e.code.toUpperCase() || "Pack";
/* Today's prices for cards you don't have yourself, fetched when a pack is opened */
const PKC = new Map();
let pkIdx = null;
/* your copies by printing, made once per redraw: a box is 85 cards or more, and looking each one up in a big collection adds up */
function ownIdx() {
  if (!pkIdx) {
    pkIdx = new Map();
    for (const i of own()) {
      if (!pkIdx.has(i.card.id)) pkIdx.set(i.card.id, i);
      if (!pkIdx.has(i.card.id + i.finish)) pkIdx.set(i.card.id + i.finish, i);
    }
    queueMicrotask(() => (pkIdx = null));
  }
  return pkIdx;
}
const pkCard = c => ownIdx().get(c.id + c.finish) || ownIdx().get(c.id);
/* A foil is picked for one copy at a time: two of a card can be one of each. Joins the row it now matches, if there is one. */
function refinish(cards, i, finish, v) {
  const c = cards[i],
    to = cards.find(x => x !== c && x.id === c.id && x.finish === finish);
  if (to) to.n++;
  else cards.splice(i + 1, 0, { ...c, finish, v, n: 1 });
  if (--c.n <= 0) cards.splice(cards.indexOf(c), 1);
}
const otherFin = (fins, f) =>
  f === "nonfoil"
    ? fins.find(x => x === "foil") || fins.find(x => x !== "nonfoil")
    : fins.includes("nonfoil")
      ? "nonfoil"
      : null;
const FINNAME = { foil: "✨ Foil", etched: "✨ Etched", nonfoil: "Regular" };
async function storePack(row) {
  await storePacks([row]);
}
async function storePacks(rows) {
  if (db && user) ok(await db.from("games").upsert(rows.map(r => ({ user_id: user.id, id: r.id, data: r }))));
  const ids = new Set(rows.map(r => r.id));
  pkRev++;
  PK.list = PK.list.filter(x => !ids.has(x.id)).concat(rows);
  if (!db || !user) lsSet(PKEY, JSON.stringify(PK.list));
}
const pcVal = c => {
  const card = ownIdx().get(c.id + c.finish)?.card || PKC.get(c.id),
    u = card && unit(card, c.finish)?.v;
  return (u != null ? u : c.v) * c.n;
};
const packVal = (p, live) => p.cards.reduce((a, c) => a + (live ? pcVal(c) : c.v * c.n), 0);
const signedG = v => (v >= 0 ? "+" : "−") + gbp(Math.abs(v));
function packStats(list, live) {
  const n = packCount(list),
    paid = list.reduce((a, p) => a + p.paid, 0),
    val = list.reduce((a, p) => a + packVal(p, live), 0);
  let best = null;
  for (const p of list)
    for (const c of p.cards) {
      const v = live ? pcVal(c) / c.n : c.v;
      if (!best || v > best.v) best = { ...c, v };
    }
  return { n, paid, val, net: val - paid, best };
}
const copiesIn = cards => cards.reduce((a, c) => a + c.n, 0);
const packSize = e => `${e.box ? `${plural(e.n, "pack")} · ` : ""}${plural(copiesIn(e.cards), "card")}`;
async function drawPacks() {
  const v = $("packView"),
    seen = PKV && findPack(PKV);
  $("pkTitle").textContent = PN
    ? PN.box
      ? "Log a box"
      : "Log a pack"
    : seen
      ? packTitle(seen)
      : PKG
        ? "Group into a box"
        : "Packs";
  $("pkBack").hidden = !PN && !seen && !PKG;
  $("pkBack").onclick = async () => {
    const y = PKV ? pkY : 0;
    PN = PKV = PKG = null;
    await drawPacks();
    v.scrollTop = y;
  };
  if (PN) return drawPackForm();
  if (seen) return drawPackCards(seen);
  if (PKG) return drawGroup();
  if (!PK.loaded) {
    v.innerHTML = '<p class="meta">Loading your packs…</p>';
    await loadPacks();
    if (PN || PKV) return drawPacks();
  }
  const fr = PK.friends.filter(f => f.packs.length);
  if (pkFrom && pkFrom !== "me" && !fr.some(f => f.id === pkFrom)) pkFrom = "";
  const mine = packEntries(PK.list),
    all = (
      pkFrom === "me" ? mine : pkFrom ? friendPacks(pkFrom) : [...mine, ...fr.flatMap(f => packEntries(f.packs, f.id))]
    ).sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at),
    drafts = packDrafts();
  const stat = (who, st, live) =>
    `<div><div class="meta">${esc(who)}</div><div class="pknet ${st.net >= 0 ? "up" : "down"}">${st.n ? signedG(st.net) : "–"}</div><div class="meta">${st.n ? `${plural(st.n, "pack")} · paid ${gbp(st.paid)} · pulled ${gbp(st.val)}${live ? "" : " (at opening)"}` : "No packs logged yet"}</div>${st.best ? `<div class="meta">Best pull: ${esc(st.best.name)} (${gbp(st.best.v)})</div>` : ""}</div>`;
  patch(
    v,
    `<div class="pkhead"><p class="meta">Log what you paid and pulled. It adds the cards to your collection and keeps score of whether your packs pay for themselves.${fr.length || (user && FR.in.length) ? " Your friends can see them too." : ""}</p><span class="row"><button type="button" class="primary" data-pknew="pack">📦 Log a pack</button><button type="button" class="primary" data-pknew="box">🎁 Log a box</button></span></div>
    ${drafts.map(p => `<div class="pkdraft" data-key="${esc(p.did)}"><span><b>${p.edit ? "Changes not saved yet:" : "Half-logged:"}</b> ${esc(p.setName)} ${esc((p.box || p.type).toLowerCase())}, ${plural(copiesIn(allPulls(p)), "card")}${p.edit ? "" : " so far"}${!p.edit && p.box && p.at !== "promo" ? `, up to Pack ${p.at + 1}` : ""}</span><span class="row"><button type="button" class="primary" data-pkresume="${esc(p.did)}">Carry on</button><button type="button" data-pkdrop="${esc(p.did)}">Discard</button></span></div>`).join("")}
    ${fr.length ? `<div class="seg pkwho" role="group" aria-label="Whose packs">${[["", "Everyone"], ["me", "You"], ...fr.map(f => [f.id, nameOf(f.id)])].map(([k, n]) => `<button type="button" data-pkwho="${esc(k)}" aria-pressed="${k === pkFrom}">${esc(n)}</button>`).join("")}</div>` : ""}
    <div class="gstats pkstats">${pkFrom && pkFrom !== "me" ? "" : stat("You", packStats(PK.list, true), true)}${fr
      .filter(f => !pkFrom || f.id === pkFrom)
      .map(f => stat(nameOf(f.id), packStats(f.packs, false), false))
      .join("")}</div>
    ${D.err === "setup" || G.err === "setup" ? '<p class="meta">Saving packs to your account needs games.sql.</p>' : ""}
    ${pkFrom && pkFrom !== "me" ? "" : mine.filter(e => !e.box).length > 1 ? '<button type="button" class="slink" data-pkgroup="1">🎁 Group packs into a box ›</button>' : ""}
    <div class="pklist">${all.length ? all.slice(0, pkMax).map(packRow).join("") : '<p class="meta">Nothing here yet.</p>'}</div>
    ${all.length > pkMax ? `<button type="button" data-pkall="1">Show ${Math.min(30, all.length - pkMax)} more</button>` : ""}
    ${all.some(e => !e.who) ? '<p class="meta">Deleting a pack or box only removes it from this log. The cards stay in your collection.</p>' : ""}`
  );
}
/* ---------- Joining packs you've already logged into the box they came in ---------- */
/* A "pack" of one or two cards isn't a booster: it's the box's promo, logged on its own */
const isPromo = e => copiesIn(e.cards) < 3;
function groupPicked() {
  const singles = packEntries(PK.list).filter(e => !e.box),
    on = singles.filter(e => PKG.ids.has(e.id));
  return {
    on,
    shown: on.length ? singles.filter(e => e.code === on[0].code) : singles, // a box is all one set
    packs: on.filter(e => !isPromo(e)),
    promos: on.filter(isPromo),
    paid: PKG.paid ?? Math.round(on.reduce((a, e) => a + e.paid, 0) * 100) / 100,
  };
}
function drawGroup() {
  const { on, shown, packs, promos, paid } = groupPicked(),
    usual = BOXES[PKG.type].n;
  patch(
    $("packView"),
    `<p class="meta">Tick the packs that came in the same box. They'll show as one box, for you and your friends. Nothing is added to your collection again.</p>
    <div class="pkgrp"><label>Kind of box<select id="pgType">${Object.keys(BOXES)
      .map(t => `<option>${t}</option>`)
      .join(
        ""
      )}</select></label><label>Paid for the lot (£)<input id="pgPaid" type="number" value="${on.length ? paid : ""}" min="0" step="0.01" inputmode="decimal"></label></div>
    <div class="pklist">${shown
      .map(
        e =>
          `<label class="pkrow pkpick" data-key="${esc(e.id)}"><input type="checkbox" data-pgid="${esc(e.id)}"><span><b>${esc(packTitle(e))}</b> <span class="meta">${esc(e.type)} · ${esc(e.date === today() ? "Today" : longDate(e.date))} · ${packSize(e)}${isPromo(e) ? " · counts as the promo" : ""}</span><span class="meta pkpv">${e.paid ? `Paid ${gbp(e.paid)} · ` : ""}worth ${gbp(packVal(e, true))} now</span><span class="thumbs">${e.cards
            .slice()
            .sort((a, b) => b.v - a.v)
            .slice(0, 5)
            .map(c => (c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy">` : ""))
            .join("")}</span></span></label>`
      )
      .join("")}</div>
    <div class="pkgrpbar"><span class="meta">${on.length ? `${plural(packs.length, "pack")}${promos.length ? " and the promo" : ""} ticked${PKG.type !== "Other box" && packs.length !== usual ? ` · a ${esc(PKG.type.toLowerCase())} usually has ${usual}` : ""}` : "Nothing ticked yet"}</span><button type="button" class="primary" data-pgok="1"${on.length > 1 && packs.length ? "" : " disabled"}>Make it a box</button></div>`
  );
  $("packView")
    .querySelectorAll("[data-pgid]")
    .forEach(x => (x.checked = PKG.ids.has(x.dataset.pgid)));
  $("pgType").value = PKG.type;
  $("pgType").onchange = x => {
    PKG.type = x.target.value;
    drawGroup();
  };
  $("pgPaid").oninput = x => (PKG.paid = x.target.value === "" ? null : Math.max(0, +x.target.value || 0));
}
$("packView").addEventListener("change", e => {
  const id = PKG && e.target.dataset.pgid;
  if (!id) return;
  PKG.ids[e.target.checked ? "add" : "delete"](id);
  drawGroup();
});
/* The packs keep their own rows; they just all get the same box. The price goes on the first, as for any box. */
async function makeBox() {
  const { packs, promos, paid } = groupPicked(),
    old = e => [e.date, e.at, e.id],
    inOrder = l => l.sort((a, b) => (old(a) < old(b) ? -1 : 1)),
    all = [...inOrder(packs), ...promos],
    box = { id: "box:" + uid(), type: PKG.type, n: packs.length },
    date = all.map(e => e.date).sort().at(-1); // prettier-ignore
  const rows = all.map((e, i) =>
    cleanPack({ ...e.rows[0], date, paid: i ? 0 : paid, box: { ...box, k: Math.min(i, packs.length), was: e.paid } })
  );
  await storePacks(rows);
  toast(`${plural(packs.length, "pack")} grouped into one ${PKG.type.toLowerCase()}`);
  PKG = null;
  openPack(box.id);
}
async function splitBox(e) {
  await storePacks(e.rows.map(({ box, ...p }) => cleanPack({ ...p, paid: box.was })));
  toast("Split back into separate packs");
  PKV = null;
  drawPacks();
}
/* One line of the list. Yours are valued at today's prices; a friend's at the prices when they opened it, until you look inside. */
function packRow(e) {
  const live = !e.who,
    val = packVal(e, live),
    each = c => (live ? pcVal(c) / c.n : c.v),
    x = SETS && SETS.find(z => z.code === e.code),
    top = e.cards.slice().sort((a, b) => each(b) - each(a)),
    many = copiesIn(top.slice(8));
  return `<div class="pkrow" data-key="${esc(e.id)}"><span class="sym">${x && safeIcon(x.icon) ? `<img src="${esc(x.icon)}" alt="">` : "📦"}</span><div>${e.who ? `<span class="pkby"><span class="av">${initial(nameOf(e.who))}</span>${esc(nameOf(e.who))} opened</span>` : ""}<button type="button" class="pkopen" data-pko="${esc(e.id)}">${esc(packTitle(e))}</button> <span class="meta">${esc(e.type)} · ${esc(e.date === today() ? "Today" : longDate(e.date))} · ${packSize(e)}</span><div class="meta">${e.paid ? `Paid ${gbp(e.paid)} · ` : ""}worth ${gbp(val)} ${live ? "now" : "when opened"}${e.paid ? ` · <b class="${val - e.paid >= 0 ? "up" : "down"}">${signedG(val - e.paid)}</b>` : ""}</div></div>
        ${e.who ? "" : `<span class="pkacts"><button type="button" data-pkedit="${esc(e.id)}" aria-label="Edit ${esc(packTitle(e))}">Edit</button><button type="button" data-pkdel="${esc(e.id)}">Delete</button></span>`}<div class="thumbs">${top
          .slice(0, 8)
          .map(c =>
            c.img
              ? `<img src="${esc(c.img)}" alt="${esc(c.name)}" title="${esc(c.name)} · ${gbp(each(c))}" loading="lazy">`
              : ""
          )
          .join("")}<span class="pkmore">${many ? `+${many} more · ` : ""}See the cards ›</span></div></div>`;
}
/* Straight to one pack from another screen */
function openPack(id) {
  PN = PKG = null;
  PKV = id;
  pkY = 0;
  pkBy = false;
  if (!$("packDlg").open) $("packDlg").showModal();
  drawPacks();
  $("packView").scrollTop = 0;
}
/* What friends have opened lately, as lines to tap on the Friends and New cards screens */
const packLine = e =>
  `<button type="button" class="pkline" data-pkgo="${esc(e.id)}">${e.cards[0]?.img ? `<img src="${esc(e.cards.slice().sort((a, b) => b.v - a.v)[0].img)}" alt="" loading="lazy">` : ""}<span><b>${esc(nameOf(e.who))}</b> opened ${esc(packTitle(e))} <span class="meta">${esc(e.type)} · ${esc(e.date === today() ? "Today" : longDate(e.date))}</span></span><b class="pklv">${gbp(packVal(e, false))} ›</b></button>`;
const recentPacks = (fids, days = 30) => {
  const from = new Date(Date.now() - days * 864e5).toLocaleDateString("en-CA");
  return fids
    .flatMap(friendPacks)
    .filter(e => e.date >= from)
    .sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
};
async function drawFriendPacks() {
  const box = $("fPacks"),
    draw = () => {
      const l = recentPacks(friendIds(), 60).slice(0, 5);
      box.hidden = !l.length;
      box.innerHTML = l.length
        ? `<h3>Packs they've opened</h3><div class="pklines">${l.map(packLine).join("")}</div><button type="button" class="slink" data-pkgo="">See everyone's packs ›</button>`
        : "";
    };
  draw();
  await loadPacks().catch(() => {});
  draw();
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-pkgo]");
  if (!b) return;
  if (b.dataset.pkgo) return openPack(b.dataset.pkgo);
  pkFrom = "";
  $("packBtn").onclick();
});
/* One pack or box, laid out like the cards on the table: best first, each with today's price for the finish that was pulled */
function pkTiles(e) {
  const each = c => pcVal(c) / c.n,
    sort = l => l.sort((a, b) => b.each - a.each || a.c.name.localeCompare(b.c.name)),
    rows = e.rows.flatMap(p => p.cards.map((c, i) => ({ c, i, pid: p.id, k: p.box?.k || 0, n: c.n, each: each(c) })));
  if (e.box && pkBy) {
    const ks = [...new Set(rows.map(r => r.k))];
    return ks.map(k => [k, sort(rows.filter(r => r.k === k))]);
  }
  const m = new Map(); // the same card from two packs is one tile
  for (const r of rows) {
    const x = m.get(r.c.id + r.c.finish);
    if (x) x.n += r.n;
    else m.set(r.c.id + r.c.finish, r);
  }
  return [[null, sort([...m.values()])]];
}
const boxPart = (n, k) => (k >= n ? "Promo & extras" : `Pack ${k + 1}`);
/* the shape the big card viewer needs, for a card you don't have */
const pkShow = (e, r) => ({
  card: PKC.get(r.c.id) ||
    pkCard(r.c)?.card || { id: r.c.id, name: r.c.name, set: e.setName, code: "", num: "", colors: [], img: r.c.img, back: "", finishes: [r.c.finish], prices: {} }, // prettier-ignore
  finish: r.c.finish,
  qty: r.n,
  cond: "Near Mint",
});
function drawPackCards(e) {
  const v = $("packView"),
    val = packVal(e, true),
    then = packVal(e, false),
    foils = copiesIn(e.cards.filter(c => c.finish !== "nonfoil")),
    parts = new Set(e.rows.map(p => p.box?.k)).size,
    groups = pkTiles(e);
  let at = 0;
  const tile = ({ c, i, pid, each, n }) => {
    const it = pkCard(c),
      card = it?.card || PKC.get(c.id),
      pic = c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy">` : '<span class="ph"></span>',
      foil = c.finish !== "nonfoil",
      nm = esc(c.name.split(" // ")[0]),
      swap = !e.who && !(card && !otherFin(card.finishes, c.finish));
    return `<div class="pkc${foil ? " foil" : ""}" data-key="${esc(pid + c.id + c.finish)}"><button type="button" class="pkcb" data-pkc="${at++}">${pic}<b>${nm}</b></button>
      <div class="pkcv">${gbp(each)}${n > 1 ? ` <span class="meta">each, ×${n}</span>` : ""}</div>${Math.abs(each - c.v) >= 0.01 ? `<div class="meta">${gbp(c.v)} when ${e.who ? "opened" : "logged"}</div>` : ""}${e.who ? (it ? '<div class="meta up">✓ you own it</div>' : "") : it ? "" : '<div class="meta">Not in your collection now</div>'}
      ${swap ? `<button type="button" class="pkfin" data-pkf="${i}" data-pid="${esc(pid)}" aria-pressed="${foil}" aria-label="Foil: ${nm}">${foil ? FINNAME[c.finish] : "Foil?"}</button>` : foil ? `<div class="meta">${FINNAME[c.finish]}</div>` : ""}</div>`;
  };
  patch(
    v,
    `<div class="pksum">${e.who ? `<span class="pkby"><span class="av">${initial(nameOf(e.who))}</span>${esc(nameOf(e.who))} opened this</span>` : ""}<p class="meta">${dots(`${esc(e.type)} · ${esc(longDate(e.date))} · ${packSize(e)}${foils ? ` · ${foils} foil` : ""}`)}</p><div class="pknet ${val - e.paid >= 0 ? "up" : "down"}">${gbp(val)}</div><p class="meta">${dots(`${e.paid ? `${e.who ? "They" : "You"} paid ${gbp(e.paid)} · <b class="${val - e.paid >= 0 ? "up" : "down"}">${signedG(val - e.paid)}</b>` : "Worth now"}${Math.abs(val - then) >= 0.01 ? ` · ${gbp(then)} when ${e.who ? "opened" : "logged"}` : ""}`)}</p>${e.who ? "" : `<button type="button" class="pkeditb" data-pkedit="${esc(e.id)}">✏️ Edit this ${e.box ? "box" : "pack"}</button>`}</div>
    ${parts > 1 ? `<div class="seg pkwho" role="group" aria-label="Show cards"><button type="button" data-pkby="" aria-pressed="${!pkBy}">Best first</button><button type="button" data-pkby="1" aria-pressed="${pkBy}">Pack by pack</button></div>` : ""}
    ${groups.map(([k, rows]) => `<section data-key="g${k}">${k == null ? "" : `<h3 class="pkgh">${boxPart(e.n, k)} <span class="meta">${gbp(rows.reduce((a, r) => a + r.each * r.n, 0))}</span></h3>`}<div class="pkcards">${rows.map(tile).join("")}</div></section>`).join("")}
    ${e.box && !e.who ? `<div class="row pkmend">${e.rows.some(p => p.box.k >= e.n) ? "" : '<button type="button" data-pkadd="1">+ Add the promo</button>'}${e.rows.every(p => p.box.was != null) ? '<button type="button" class="quiet" data-pksplit="1">Split back into packs</button>' : ""}</div>` : ""}
    ${e.who ? '<p class="meta">Tap a card to see it large, or to put it on your wishlist.</p>' : '<p class="meta">Logged one as the wrong kind? Tap its Foil button to switch it, here and in your collection.</p>'}`
  );
  pkPrices(e);
}
/* today's prices for whatever in this pack isn't in your collection */
async function pkPrices(e) {
  const need = [...new Set(e.cards.filter(c => c.id && !pkCard(c) && !PKC.has(c.id)).map(c => c.id))];
  if (!need.length || offline()) return;
  for (const id of need) PKC.set(id, null); // asked for: don't ask again on the next redraw
  try {
    for (const c of await fetchCards(need.map(id => ({ id })))) PKC.set(c.id, c);
  } catch (x) {
    for (const id of need) if (!PKC.get(id)) PKC.delete(id);
    return;
  }
  if ($("packDlg").open && PKV === e.id && !PN) drawPacks();
}
/* Putting a logged card's finish right: the pack first, then the same copy in the collection (unless you've already changed it there) */
async function packFoil(p, i) {
  const row = structuredClone(p),
    c = row.cards[i],
    from = c.finish,
    card = pkCard(c)?.card || PKC.get(c.id) || (await fetchCards([{ id: c.id }]))[0];
  if (!card) return toast(offline() ? needNet("Switching this card") : "Couldn't find that card on Scryfall.");
  const to = otherFin(card.finishes, from);
  if (!to) return toast(`${c.name} only comes ${from === "nonfoil" ? "as a regular card" : "in foil"}`);
  refinish(row.cards, i, to, unit(card, to)?.v || 0);
  await storePack(row);
  const it = own().find(x => x.card.id === c.id && x.finish === from);
  if (it) {
    S.items.push({ ...it, id: uid(), qty: 1, finish: to, tags: [...(it.tags || [])], base: { ...it.base } });
    queue(S.items.at(-1).id, "put");
    if ((+it.qty || 1) > 1) {
      it.qty--;
      queue(it.id, "put");
    } else {
      S.items = S.items.filter(x => x !== it);
      queue(it.id, "del");
    }
    pkIdx = null;
    dedupe();
    changed();
  }
  toast(`${c.name.split(" // ")[0]} is now ${to === "nonfoil" ? "regular" : to}`);
  if (PKV) drawPacks();
}
function packSets() {
  return (SETS || [])
    .filter(x => MAIN_SETS.has(x.type) && x.rel && x.rel <= today())
    .slice()
    .sort((a, b) => b.rel.localeCompare(a.rel))
    .slice(0, 250);
}
/* ---------- Logging one ---------- */
const newPack = box => ({
  box: box ? "Prerelease pack" : "", // which kind of box, or "" for a single pack
  code: "",
  setName: "",
  type: "Play booster",
  paid: "",
  packs: Array.from({ length: box ? 6 : 1 }, () => []), // what came out of each one
  promo: [],
  edit: "", // the pack or box of yours being changed, if it's already logged
  when: 0, // and when it was logged, so changing it doesn't make it news again
  sync: true, // whether your collection changes to match
  did: uid(), // which half-logged entry this is
  kept: true, // whether what you've added so far has been kept on this device
  into: "", // the box these cards are being added to, if it's already logged
  date: "",
  at: 0, // the pack you're filling in, or "promo"
  q: "",
  list: [], // the set's cards
  promos: null, // its promo cards, once asked for
  tokens: [], // and its tokens
  more: null, // cards from other sets, when you've searched for one
  loading: false,
  foil: false,
});
const pulls = p => (p.at === "promo" ? p.promo : p.packs[p.at]),
  allPulls = p => [...p.packs, p.promo].flat();
/* Change the kind of box or how many packs it has. Cards already added are never dropped: they move to the last pack. */
function sizeBox(p, n) {
  n = Math.max(1, Math.min(36, n || 1));
  while (p.packs.length < n) p.packs.push([]);
  const over = p.packs.splice(n).flat();
  for (const c of over) addPull(p.packs[n - 1], c, c.n);
  if (p.at !== "promo" && p.at >= n) p.at = n - 1;
}
function addPull(to, c, n = 1) {
  const ex = to.find(x => x.id === c.id && x.finish === c.finish);
  if (ex) ex.n += n;
  else to.push({ ...c, n });
}
/* What you've added so far is kept on this device until it's saved: a box is a lot of tapping to lose to a stray Close */
const draftKey = () => "spellbinder.packDraft." + (user ? user.id : "guest");
/* newest first; one entry each, so starting another pack never replaces the one you've half done */
function packDrafts() {
  try {
    const l = JSON.parse(lsGet(draftKey()) || "[]");
    return (Array.isArray(l) ? l : [l]) // it used to be just the one
      .filter(p => p && p.code && Array.isArray(p.packs) && p.packs.length && allPulls({ promo: [], ...p }).length)
      .map(p => ({ ...newPack(!!p.box), did: "first", ...p }));
  } catch (e) {
    return [];
  }
}
function setDrafts(l) {
  try {
    if (l.length) localStorage.setItem(draftKey(), JSON.stringify(l));
    else localStorage.removeItem(draftKey());
    return true;
  } catch (e) {
    return false; // storage is full or switched off
  }
}
const dropDraft = did => setDrafts(packDrafts().filter(x => x.did !== did));
function keepDraft() {
  const p = PN;
  if (!p || (!p.code && allPulls(p).length)) return; // between sets: keep the last one
  const rest = packDrafts().filter(x => x.did !== p.did);
  p.kept = setDrafts(
    allPulls(p).length
      ? [{ ...p, q: "", list: [], tokens: [], promos: null, more: null, loading: false }, ...rest]
      : rest
  );
}
function loadPackSet(p) {
  const code = p.code,
    same = () => PN === p && p.code === code;
  p.loading = true;
  fetchSet(code, acc => {
    if (!same()) return;
    p.list = acc;
    drawPackForm();
  })
    .then(acc => {
      if (!same()) return;
      p.list = acc;
      p.loading = false;
      drawPackForm();
      /* a set's tokens are listed as a set of their own too, with a t in front */
      fetchSet("t" + code)
        .then(l => {
          if (!same()) return;
          p.tokens = l;
          if (p.q) drawPackForm();
        })
        .catch(() => {});
    })
    .catch(() => {
      if (PN !== p) return;
      p.loading = false;
      toast(offline() ? needNet("Loading a set") : "Couldn't load that set from Scryfall.");
      drawPackForm();
    });
}
/* A set's promos are listed as a set of their own: the same code with a p in front */
async function loadPromos(p) {
  if (p.promos || !p.code) return;
  const code = p.code;
  p.promos = [];
  const l = await fetchSet("p" + code).catch(() => []);
  if (PN !== p || p.code !== code) return;
  p.promos = l;
  drawPackForm();
}
/* Does a card match what's been typed? Every word is in its name, in any order; a number is its collector number, and the
   set's own code can come along too. So "robot", "10", "robot 10" and "robot 10 eoe" all find it, as in Add a card. */
function pullHit(q, code) {
  const w = q.toLowerCase().split(/\s+/).filter(Boolean),
    i = w.findIndex(t => CN.test(t)),
    cn = i < 0 ? "" : w[i].replace(/^#?0*(?=.)/, ""), // cards print it as 0010
    names = w.filter((t, k) => k !== i && t !== code && t !== "t" + code);
  return c => {
    const n = c.name.toLowerCase();
    return n.includes(q) || ((!cn || c.num.toLowerCase() === cn) && names.every(t => n.includes(t)));
  };
}
/* the cards to choose from: this set's, or for the promo, the ones that come in this kind of box */
function pkChoices(p) {
  const q = p.q.trim().toLowerCase(),
    hit = pullHit(q, p.code),
    promo = p.at === "promo",
    want = promo && BOXES[p.box]?.promo,
    own = q ? [...p.list, ...p.tokens] : p.list, // tokens turn up once you look for one, after the set's cards
    pool = promo ? [...(p.promos || []), ...own] : own,
    fits = want ? pool.filter(c => want.test(c.kind)) : [];
  let l = (q ? [...new Set([...fits, ...pool])] : fits.length ? fits : pool).filter(hit);
  if (q && p.more?.q === q) l = l.concat(p.more.list.filter(c => !l.some(x => x.id === c.id)));
  return l.slice(0, q || promo ? 60 : 36);
}
/* Some packs hold cards from another set (Star Trek's Stardates, Special Guests), so any card can be found by name */
async function searchEverywhere() {
  const p = PN,
    q = p.q.trim().toLowerCase();
  p.more = { q, list: [], busy: true };
  drawPackForm();
  let list = [];
  try {
    const byNum = await numQuery(q),
      words = q.replace(/["():!]/g, " "),
      j = await api(
        byNum
          ? byNum.path
          : "/cards/search?unique=prints&order=released&include_extras=true&q=" +
              encodeURIComponent(`${words} game:paper`)
      );
    list = (j.data || []).map(slim);
    if (!byNum) list = list.filter(pullHit(words, ""));
  } catch (x) {
    toast(noScryfall());
  }
  if (PN !== p) return;
  p.more = { q, list, busy: false };
  drawPackForm();
}
/* what tapping a card in the grid adds: the kind you've picked, or the only kind it comes in. Box promos are foil. */
const tapFin = c =>
  PN.foil || PN.at === "promo"
    ? c.finishes.find(f => f === "foil") || c.finishes.find(f => f !== "nonfoil") || c.finishes[0]
    : c.finishes.includes("nonfoil")
      ? "nonfoil"
      : c.finishes[0];
function drawPackForm() {
  const v = $("packView"),
    p = PN,
    all = allPulls(p),
    now = pulls(p),
    promo = p.at === "promo",
    tot = all.reduce((a, c) => a + c.v * c.n, 0),
    paid = +p.paid || 0,
    q = p.q.trim().toLowerCase(),
    res = pkChoices(p),
    what = p.box ? p.box.toLowerCase() : "pack";
  $("pkTitle").textContent = p.edit
    ? `Edit ${p.box ? "box" : "pack"}`
    : p.into
      ? "Add to the box"
      : p.box
        ? "Log a box"
        : "Log a pack";
  if (!SETS)
    loadSets()?.then(() => {
      if (PN === p) drawPackForm();
    });
  if (promo) loadPromos(p);
  const chip = (k, n, l) =>
    `<button type="button" data-pkat="${k}" data-key="at${k}" aria-pressed="${p.at === k}">${n}${l.length ? `<small>${copiesIn(l)}</small>` : ""}</button>`;
  const gridBtn = c =>
    `<button type="button" data-pa="${esc(c.id)}" data-key="${esc(c.id)}" title="${esc(c.name)}">${c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<span>${esc(c.name)}</span>${promo && c.kind !== "Regular" ? `<span class="meta">${esc(c.kind.split(" · ")[0])}</span>` : !promo && c.code !== p.code ? `<span class="meta">${esc(c.set)}</span>` : ""}<span class="meta">${p.foil && tapFin(c) === "nonfoil" ? "No foil · " : ""}${gbp(unit(c, tapFin(c))?.v)}</span></button>`;
  patch(
    v,
    `<div class="pkform">${p.into ? `<p class="meta"><b>${esc(p.setName)}</b> ${esc(p.box.toLowerCase())}</p><div hidden>` : "<div>"}<div class="seg pkwho" role="group" aria-label="What are you logging?"${p.edit ? " hidden" : ""}><button type="button" data-pkmode="" aria-pressed="${!p.box}">📦 One pack</button><button type="button" data-pkmode="1" aria-pressed="${!!p.box}">🎁 A whole box</button></div>
    <div class="top"><label>Set<input id="pkSet" list="pkSets" value="${esc(p.setName)}" placeholder="Start typing the set name" autocomplete="off"></label>
      <label>${p.box ? "Kind of box" : "Pack type"}<select id="pkType">${(p.box ? Object.keys(BOXES) : PTYPES).map(t => `<option${t === (p.box || p.type) ? " selected" : ""}>${t}</option>`).join("")}</select></label>${p.box ? `<label class="pkn">Packs in it<input id="pkN" type="number" value="${p.packs.length}" min="1" max="36" inputmode="numeric"></label>` : '<span hidden id="pkN"></span>'}<label>You paid (£)<input id="pkPaid" type="number" value="${esc(String(p.paid))}" min="0" step="0.01" inputmode="decimal" placeholder="${p.box ? "for the lot" : "e.g. 4.50"}"></label></div>
    </div><datalist id="pkSets">${packSets()
      .map(x => `<option value="${esc(x.name)}">`)
      .join("")}</datalist>
    ${
      p.code
        ? `${p.box ? `<div class="pkbox"><div class="pkparts" role="group" aria-label="Which pack">${p.packs.map((l, k) => chip(k, `Pack ${k + 1}`, l)).join("")}${chip("promo", "Promo &amp; extras", p.promo)}</div><p class="meta">${promo ? "The special card that comes in the box, plus anything loose, like a bundle's lands." : "Go pack by pack, or if you're not fussed which card came from where, put the lot in Pack 1. The totals come out the same."}</p></div>` : ""}<label>${promo ? "Which promo did you get?" : "What did you pull?"} Tap a card to add it.<input id="pkQ" type="search" value="${esc(p.q)}" placeholder="Name or number, e.g. Robot 10" autocomplete="off"></label>
      ${promo ? "" : `<div class="pkkind"><span class="meta" id="pkKindLab">Adding</span><div class="seg" role="group" aria-labelledby="pkKindLab"><button type="button" data-pkind="" aria-pressed="${!p.foil}">Regular</button><button type="button" data-pkind="1" aria-pressed="${p.foil}">✨ Foil</button></div></div>`}
      ${p.loading && !p.list.length ? '<p class="meta">Loading the set…</p>' : `<div class="pkres" data-key="res${p.at === "promo" ? "p" : ""}">${res.map(gridBtn).join("")}</div>`}
      ${q.length > 2 && !p.loading ? (p.more?.q === q ? `<p class="meta">${p.more.busy ? "Searching every set…" : p.more.list.length ? "Showing every set." : `Nothing matches “${esc(p.q.trim())}” in any set.`}</p>` : `<button type="button" class="slink" data-pkall="1">${res.length ? "Not the one?" : `Nothing in ${esc(p.setName)}.`} Look for “${esc(p.q.trim())}” in every set ›</button>`) : ""}`
        : '<p class="meta">Pick the set first, then add what you pulled.</p>'
    }
    ${now.length ? `<div class="pkgot"><h3>${p.box ? (promo ? "Promo & extras" : `Pack ${p.at + 1}`) : "Pulled"} (${copiesIn(now)})</h3>${now.map((c, i) => `<div class="drow">${c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<span class="t"><b>${esc(c.name)}</b><span class="why">${dots(`${gbp(c.v)} each`)}</span></span><span class="qc">${c.fins.length > 1 ? `<button type="button" class="pkfin" data-pf="${i}" aria-pressed="${c.finish !== "nonfoil"}" aria-label="Foil: ${esc(c.name)}">${c.finish === "nonfoil" ? "Foil" : "✨ Foil"}</button>` : ""}<button type="button" data-pq="${i}" data-d="-1" aria-label="One fewer">−</button><span>${c.n}</span><button type="button" data-pq="${i}" data-d="1" aria-label="One more">+</button></span></div>`).join("")}</div>` : ""}
    ${p.box && p.code && !promo ? `<button type="button" class="pknext" data-pkat="${p.at + 1 < p.packs.length ? p.at + 1 : "promo"}">${p.at + 1 < p.packs.length ? `Next: Pack ${p.at + 2}` : "Next: the promo"} ›</button>` : ""}
    ${p.edit ? editNote(p) : all.length && p.code ? `<p class="meta pkkept">${p.kept ? `✓ Saved on this device as you go, so you can stop any time. Nothing joins your collection until you press ${p.into ? "Add to the box" : `Save ${esc(what)} &amp; add cards`}.` : "⚠️ This browser won't let Spellbinder save as you go (its storage is full or switched off), so finish this in one sitting."}</p>` : ""}
    <div class="pkfoot"><div><div class="meta">Pulled ${gbp(tot)}${paid ? ` · paid ${gbp(paid)}` : ""}${p.box && all.length ? ` · ${plural(copiesIn(all), "card")}` : ""}</div>${paid && all.length ? `<div class="pknet ${tot - paid >= 0 ? "up" : "down"}">${signedG(tot - paid)} ${tot - paid >= 0 ? "– it paid for itself!" : ""}</div>` : ""}</div>
      <span class="row"><button type="button" id="pkCancel">${all.length && !p.edit ? "Discard" : "Cancel"}</button>${all.length && p.code && !p.edit ? '<button type="button" id="pkLater">Save for later</button>' : ""}<button type="button" class="primary" id="pkSave"${p.code && all.length ? "" : " disabled"}>${p.edit ? "Save changes" : p.into ? "Add to the box" : `Save ${esc(what)} &amp; add cards`}</button></span></div></div>`
  );
  const pick = name => {
    const x = packSets().find(z => z.name.toLowerCase() === name.trim().toLowerCase());
    p.setName = name;
    if (x && x.code !== p.code) {
      p.code = x.code;
      p.setName = x.name;
      p.list = [];
      p.promos = p.more = null;
      p.tokens = [];
      p.q = "";
      loadPackSet(p);
      drawPackForm();
    } else if (!x && p.code) {
      /* the name's been cleared or changed: don't go on showing, or saving under, the old set */
      p.code = "";
      p.list = [];
      p.promos = p.more = null;
      p.tokens = [];
      p.q = "";
      drawPackForm();
    }
  };
  $("pkSet").onchange = $("pkSet").oninput = e => pick(e.target.value);
  /* Enter on part of a name takes the set it most likely means. After a moment, so a choice from the list goes first. */
  const enter = () => {
    if (PN !== p) return;
    p.enter = !SETS; // the list of sets is still loading: as soon as it's here
    const q = p.setName.trim().toLowerCase(),
      l = q
        ? packSets()
            .map(x => x.name)
            .filter(n => n.toLowerCase().includes(q))
        : [],
      starts = l.filter(n => n.toLowerCase().startsWith(q)),
      best = (starts.length ? starts : l).sort((a, b) => a.length - b.length)[0];
    if (!p.code && best) pick(best);
    if (p.code && matchMedia("(hover: hover)").matches) $("pkQ")?.focus();
  };
  $("pkSet").onkeydown = e => {
    if (e.key === "Enter") setTimeout(enter, 0);
  };
  if (!p.code && p.setName) pick(p.setName); // typed before the list of sets had loaded
  if (p.enter && SETS) enter();
  $("pkType").onchange = e => {
    if (p.box) {
      p.box = e.target.value;
      sizeBox(p, BOXES[p.box].n);
      e.target.blur();
      drawPackForm();
    } else p.type = e.target.value;
    keepDraft();
  };
  $("pkN").onchange = e => {
    sizeBox(p, parseInt(e.target.value));
    e.target.value = p.packs.length;
    keepDraft();
    drawPackForm();
  };
  $("pkPaid").oninput = e => {
    p.paid = e.target.value;
    keepDraft();
  };
  $("pkPaid").onchange = () => {
    keepDraft();
    drawPackForm();
  };
  if ($("pkQ"))
    $("pkQ").oninput = e => {
      p.q = e.target.value;
      drawPackForm();
    };
  $("pkCancel").onclick = e => {
    const lose = p.edit ? editDiff(p).length : copiesIn(allPulls(p)) > 5;
    if (lose && !armed(e.currentTarget, "Tap again to lose it", p.edit ? "Cancel" : "Discard")) return;
    dropDraft(p.did);
    PN = null;
    if (p.edit) return openPack(p.edit);
    drawPacks();
  };
  if ($("pkSync"))
    $("pkSync").onchange = e => {
      p.sync = e.target.checked;
      keepDraft();
    };
  if ($("pkLater"))
    $("pkLater").onclick = () => {
      keepDraft();
      if (!p.kept) return drawPackForm();
      PN = null;
      toast("Saved for later. Nothing's in your collection yet.");
      drawPacks();
    };
  $("pkSave").onclick = savePack;
}
/* ---------- Changing one you've already logged ---------- */
/* what's different from the saved one, by printing and finish: [card, how many more (or fewer)] */
function editDiff(p) {
  const m = new Map(),
    add = (c, n) => {
      const k = c.id + c.finish,
        x = m.get(k) || [c, 0];
      m.set(k, [c.card ? c : x[0], x[1] + n]);
    };
  for (const c of allPulls(p)) add(c, c.n);
  for (const c of packEntries(PK.list).find(e => e.id === p.edit)?.cards || []) add(c, -c.n);
  return [...m.values()].filter(x => x[1]);
}
function editNote(p) {
  const d = editDiff(p),
    more = d.reduce((a, x) => a + Math.max(0, x[1]), 0),
    fewer = d.reduce((a, x) => a + Math.max(0, -x[1]), 0),
    says = [more ? `add ${plural(more, "card")} to` : "", fewer ? `take ${plural(fewer, "card")} out of` : ""];
  return more + fewer
    ? `<label class="pksync"><input type="checkbox" id="pkSync"${p.sync ? " checked" : ""}><span>Also ${says.filter(Boolean).join(" and ")} my collection to match</span></label>`
    : '<p class="meta pkkept">Change the set, price, cards or foils, then save. Nothing changes until you do.</p>';
}
async function startEdit(id) {
  const e = packEntries(PK.list).find(x => x.id === id);
  if (!e) return;
  const did = "edit:" + id,
    kept = packDrafts().find(x => x.did === did);
  if (kept) return startPack(kept); // you'd started changing it already
  const need = [...new Set(e.cards.filter(c => !pkCard(c) && !PKC.get(c.id)).map(c => c.id))];
  if (need.length) {
    if (offline()) return toast(needNet("Editing this one"));
    for (const c of await fetchCards(need.map(x => ({ id: x })))) PKC.set(c.id, c);
  }
  const p = { ...newPack(e.box), did, edit: e.id, when: e.at, date: e.date, code: e.code, setName: e.setName, paid: e.paid || "" }; // prettier-ignore
  if (e.box) {
    p.box = e.type;
    p.packs = Array.from({ length: e.n }, () => []);
  } else p.type = e.type;
  for (const row of e.rows)
    for (const c of row.cards) {
      const card = pkCard(c)?.card || PKC.get(c.id);
      addPull(row.box && row.box.k >= e.n ? p.promo : p.packs[row.box?.k || 0], { ...c, card, fins: card?.finishes || [c.finish] }, c.n); // prettier-ignore
    }
  startPack(p);
}
/* The rows keep their ids, so it's the same pack to everyone; any it no longer needs go afterwards */
async function saveEdit(p) {
  const old = packEntries(PK.list).find(e => e.id === p.edit);
  if (!old) {
    dropDraft(p.did);
    PN = null;
    toast("That one's been deleted, so there's nothing to change");
    return drawPacks();
  }
  const diff = editDiff(p),
    ids = old.rows.map(r => r.id),
    rows = packRows(p).map((r, i) => ({ ...r, id: ids[i] || r.id }));
  await storePacks(rows);
  await removePackRows(ids.slice(rows.length));
  if (p.sync) {
    for (const [c, n] of diff)
      if (n > 0 && c.card) addPulled(c, n);
      else if (n < 0) takeBack(c, -n);
    pkIdx = null;
    dedupe();
    changed();
  }
  dropDraft(p.did);
  toast("Changes saved");
  openPack(p.edit);
}
async function removePackRows(ids) {
  if (!ids.length) return;
  if (db && user) for (const id of ids) ok(await db.from("games").delete().eq("user_id", user.id).eq("id", id));
  pkRev++;
  PK.list = PK.list.filter(x => !ids.includes(x.id));
  if (!db || !user) lsSet(PKEY, JSON.stringify(PK.list));
}
function addPulled(c, n) {
  const it = {
    id: uid(),
    added: Date.now(),
    card: c.card,
    finish: c.finish,
    cond: "Near Mint",
    qty: n,
    tags: [],
    base: { ...c.card.prices },
  };
  S.items.push(it);
  queue(it.id, "put");
}
/* take copies out of the collection: the Near Mint ones first, as that's how a pack adds them, and never more than you have */
function takeBack(c, n) {
  const l = own()
    .filter(i => i.card.id === c.id && i.finish === c.finish)
    .sort((a, b) => (b.cond === "Near Mint") - (a.cond === "Near Mint"));
  for (const it of l) {
    if (n <= 0) return;
    const k = Math.min(n, +it.qty || 1);
    n -= k;
    if ((+it.qty || 1) > k) {
      it.qty -= k;
      queue(it.id, "put");
    } else {
      S.items = S.items.filter(x => x !== it);
      queue(it.id, "del");
    }
  }
}
/* A button that has to be tapped twice */
function armed(b, ask, was) {
  if (b.dataset.arm === "1") return true;
  b.dataset.arm = "1";
  b.textContent = ask;
  setTimeout(() => {
    delete b.dataset.arm;
    if (b.textContent === ask) b.textContent = was;
  }, 3000);
  return false;
}
const showPart = () =>
  $("packView").querySelector(".pkparts [aria-pressed=true]")?.scrollIntoView({ block: "nearest", inline: "center" });
function startPack(p) {
  PN = p;
  PKV = null;
  $("packView").scrollTop = 0;
  drawPacks();
  if (p.code) {
    loadPackSet(p);
    drawPackForm();
    showPart();
  } else $("pkSet").focus();
}
let pkqFocus = false;
$("packView").addEventListener("click", () => (pkqFocus = document.activeElement?.id === "pkQ"), true);
$("packView").addEventListener("click", async e => {
  /* anywhere on a pack's row opens it */
  const b = e.target.closest("button") || e.target.closest(".pkrow")?.querySelector("[data-pko]");
  if (!b) return;
  const p = PN,
    d = b.dataset,
    seen = PKV && !p && findPack(PKV);
  if (d.pknew) return startPack(newPack(d.pknew === "box"));
  if (d.pkresume) return startPack(packDrafts().find(x => x.did === d.pkresume) || newPack(false));
  if (d.pkdrop) {
    if (!armed(b, "Tap again", "Discard")) return;
    dropDraft(d.pkdrop);
    return drawPacks();
  }
  if (d.pkwho != null) {
    pkFrom = d.pkwho;
    pkMax = 30;
    return drawPacks();
  }
  if (d.pkgroup) {
    PKG = { ids: new Set(), type: "Prerelease pack", paid: null };
    $("packView").scrollTop = 0;
    return drawPacks();
  }
  if (d.pgok || (d.pksplit && seen)) {
    b.disabled = true;
    try {
      await (d.pgok ? makeBox() : splitBox(seen));
    } catch (x) {
      b.disabled = false;
      toast(x.message || "Couldn't save that.");
    }
    return;
  }
  if (d.pkedit) {
    pkY = PKV ? pkY : $("packView").scrollTop;
    b.disabled = true;
    try {
      await startEdit(d.pkedit);
    } catch (x) {
      toast(noScryfall());
    }
    b.disabled = false;
    return;
  }
  if (d.pkadd && seen) {
    const n = newPack(true);
    return startPack({ ...n, box: seen.type, code: seen.code, setName: seen.setName, packs: Array.from({ length: seen.n }, () => []), at: seen.rows.some(r => r.box.k >= seen.n) ? 0 : "promo", into: seen.id, date: seen.date }); // prettier-ignore
  }
  if (d.pkall && !p) {
    pkMax += 30;
    return drawPacks();
  }
  if (d.pko) {
    const y = $("packView").scrollTop;
    openPack(d.pko);
    pkY = y;
    $("pkBack").focus({ preventScroll: true });
    return;
  }
  if (d.pkby != null && seen) {
    pkBy = !!d.pkby;
    return drawPacks();
  }
  if (d.pkc && seen) {
    const rows = pkTiles(seen).flatMap(g => g[1]),
      r = rows[+d.pkc],
      it = pkCard(r.c);
    if (!seen.who && it) return openEdit(it, [...new Set(rows.map(x => pkCard(x.c)).filter(Boolean))]);
    zf = rows.map(x => pkShow(seen, x));
    zi = +d.pkc;
    zWho = seen.who ? nameOf(seen.who) : "";
    eBack = false;
    drawZoom();
    $("zoomDlg").showModal();
    return fitZoom();
  }
  if (d.pkf && seen) {
    b.disabled = true;
    try {
      await packFoil(
        seen.rows.find(x => x.id === d.pid),
        +d.pkf
      );
    } catch (x) {
      toast(offline() ? needNet("Switching this card") : x.message || "Couldn't save that.");
    }
    b.disabled = false;
    return;
  }
  if (d.pkdel) {
    if (!armed(b, "Tap again", "Delete")) return;
    try {
      await removePackRows((packEntries(PK.list).find(x => x.id === d.pkdel)?.rows || []).map(r => r.id));
      toast("Removed from the log");
      drawPacks();
    } catch (x) {
      toast(x.message || "Couldn't delete.");
    }
    return;
  }
  if (!p) return;
  if (d.pkmode != null) {
    if (!!d.pkmode === !!p.box) return;
    p.box = d.pkmode ? "Prerelease pack" : "";
    if (!p.box) {
      for (const c of p.promo.splice(0)) addPull(p.packs[0], c, c.n);
      p.at = 0;
    }
    sizeBox(p, p.box ? BOXES[p.box].n : 1);
  } else if (d.pkat != null) {
    p.at = d.pkat === "promo" ? "promo" : +d.pkat;
    p.q = "";
    if ($("pkQ")) $("pkQ").value = "";
  } else if (d.pkind != null) p.foil = !!d.pkind;
  else if (d.pkall) return searchEverywhere();
  else if (d.pa) {
    const c = pkChoices(p).find(x => x.id === d.pa);
    if (!c) return;
    const fin = tapFin(c);
    addPull(pulls(p), { id: c.id, name: c.name, img: c.img, finish: fin, fins: c.finishes, v: unit(c, fin)?.v || 0, card: c }); // prettier-ignore
  } else if (d.pq) {
    const l = pulls(p),
      c = l[+d.pq];
    c.n += +d.d;
    if (c.n <= 0) l.splice(+d.pq, 1);
  } else if (d.pf) {
    const l = pulls(p),
      c = l[+d.pf],
      to = otherFin(c.fins, c.finish);
    if (to) refinish(l, +d.pf, to, unit(c.card, to)?.v || 0);
  } else return;
  keepDraft();
  drawPackForm();
  if (d.pkat != null) showPart();
  /* found by typing: ready for the next name, as when adding to your collection or a deck */
  if (d.pa && p.q && e.detail && (pkqFocus || matchMedia("(hover: hover)").matches)) {
    $("pkQ").focus({ preventScroll: true });
    $("pkQ").select();
  }
});
/* the rows to save: a pack each, and no row with more different cards than the database will take */
function packRows(p) {
  const at = p.edit ? p.when : Date.now(),
    base = { kind: "pack", date: p.date || today(), at, code: p.code, setName: p.setName };
  if (!p.box) return [cleanPack({ ...base, id: "pack:" + uid(), type: p.type, paid: +p.paid || 0, cards: p.packs[0] })];
  const B = BOXES[p.box],
    n = p.packs.length,
    box = { id: p.edit || p.into || "box:" + uid(), type: p.box, n },
    rows = [];
  [...p.packs, p.promo].forEach((l, k) => {
    for (let i = 0; i < l.length; i += 45)
      rows.push(
        cleanPack({
          ...base,
          id: "pack:" + uid(),
          type:
            k === n ? "Promo" : B.each || (k === n - 1 && B.last) || (p.box === "Other box" ? "Other" : "Play booster"),
          paid: rows.length ? 0 : +p.paid || 0,
          box: { ...box, k },
          cards: l.slice(i, i + 45),
        })
      );
  });
  return rows;
}
async function savePack() {
  const p = PN;
  if (!p || !p.code || !allPulls(p).length) return;
  const b = $("pkSave");
  b.disabled = true;
  if (p.edit)
    try {
      return await saveEdit(p);
    } catch (x) {
      b.disabled = false;
      return toast(x.message || "Couldn't save your changes.");
    }
  const rows = packRows(p);
  try {
    await storePacks(rows);
  } catch (x) {
    b.disabled = false;
    toast(x.message || "Couldn't save the pack.");
    return;
  }
  for (const c of allPulls(p)) addPulled(c, c.n);
  const [e] = packEntries(rows);
  if (e.paid >= 20 && !flags().big) flag("big");
  dropDraft(p.did);
  dedupe();
  changed();
  PN = null;
  pkFrom = pkFrom === "me" ? "me" : "";
  if (p.into) {
    toast(`Added ${plural(copiesIn(e.cards), "card")} to the box`);
    return openPack(p.into);
  }
  const net = packVal(e, false) - e.paid;
  toast(
    `Added ${plural(copiesIn(e.cards), "card")}${e.paid ? ` · ${net >= 0 ? "paid for itself" : "down " + gbp(-net)}` : ""}`
  );
  pop(e.box ? "Box logged" : "Pack logged");
  drawPacks();
}
$("editDlg").addEventListener("close", () => {
  if ($("packDlg").open && PKV) drawPacks();
});
$("packDlg").addEventListener("close", () => {
  PN = PKV = PKG = null;
  queueBadges();
});
$("packBtn").onclick =
  $("packsBtn").onclick =
  $("packsTop").onclick =
    () => {
      if ($("addDlg").open) $("addDlg").close();
      PN = PKV = PKG = null;
      pkMax = 30;
      $("packDlg").showModal();
      if (!SETS) loadSets();
      const had = PK.loaded;
      drawPacks();
      /* friends may have opened something since: show what we have, then catch up */
      if (had && db && user)
        loadPacks().then(() => {
          if ($("packDlg").open && !PN && !PKV) drawPacks();
        });
    };
