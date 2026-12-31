/* Collection screen: "Your collection says…", value breakdown, movers and the card grid.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* "Your collection says…": a plain-English read of what you own */
let saysOpen = lsGet("spellbinder.says") === "1";
/* "Your collection says…": a plain-English read that adapts to how big the collection is.
   Starting out: can you make a deck yet, and what would help most. Growing: your best decks.
   Big: best decks, tribes, possible Commander decks and spare copies to trade. */
const PAIRS = ["WU", "WB", "WR", "WG", "UB", "UR", "UG", "BR", "BG", "RG"],
  PNAME = p =>
    p
      .split("")
      .map(c => CNAME[c])
      .join("-");
function collectionRead() {
  const o = own().filter(i => i.card.roles),
    nonland = o.filter(i => !/\bLand\b/.test(i.card.type)),
    total = o.reduce((a, i) => a + i.qty, 0);
  const by = new Map();
  for (const i of nonland) {
    const k = fname(i.card.name),
      x = by.get(k);
    if (x) x.q += i.qty;
    else by.set(k, { c: i.card, q: i.qty });
  }
  const U = [...by.values()];
  const fitsIn = (c, cols) => c.colors.every(x => cols.includes(x));
  const pool = cols => {
    const l = U.filter(u => fitsIn(u.c, cols) && (u.c.colors.length || cols.length)),
      cap = l.reduce((a, u) => a + Math.min(4, u.q), 0);
    return {
      cols,
      cards: l.length,
      spells: cap,
      rem: l.filter(u => u.c.roles.includes("removal")).reduce((a, u) => a + Math.min(4, u.q), 0),
      cre: l.filter(u => /\bCreature\b/.test(u.c.type)).reduce((a, u) => a + Math.min(4, u.q), 0),
      early: l.filter(u => (u.c.cmc || 0) <= 2).reduce((a, u) => a + Math.min(4, u.q), 0),
    };
  };
  /* a two-colour suggestion only counts if both colours really contribute cards */
  const each = (cols, c) => U.filter(u => fitsIn(u.c, cols) && u.c.colors.includes(c)).length;
  const decks = PAIRS.map(p => pool(p.split("")))
    .filter(d => d.cols.every(c => each(d.cols, c) >= Math.max(3, d.cards * 0.15)))
    .concat(
      "WUBRG"
        .split("")
        .map(c => pool([c]))
        .filter(d => each(d.cols, d.cols[0]) > 0)
    );
  const score = d =>
    Math.min(d.spells, 36) * 3 +
    Math.min(d.rem, 8) * 4 +
    Math.min(d.cre, 20) * 2 +
    Math.min(d.early, 12) * 2 -
    (d.cols.length === 1 ? 6 : 0);
  const ranked = decks.slice().sort((a, b) => score(b) - score(a)),
    buildable = ranked.filter(d => d.spells >= 36 && d.cre >= 14);
  const tribes = {};
  for (const u of U)
    if (/\bCreature\b/.test(u.c.type)) {
      const sub = (u.c.type.split("—")[1] || "").trim();
      for (const t of new Set(sub.split(/\s+/).filter(w => w.length > 2))) tribes[t] = (tribes[t] || 0) + 1;
    }
  const topTribes = Object.entries(tribes)
    .filter(([, k]) => k >= 12)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const legends = U.length > 62 ? bestLeaders() : [];
  const spare = U.filter(u => u.q > 4).reduce((a, u) => a + u.q - 4, 0),
    spareKinds = U.filter(u => u.q > 4).length;
  return {
    o,
    total,
    unique: U.length,
    lands: o.filter(i => /\bLand\b/.test(i.card.type)).reduce((a, i) => a + i.qty, 0),
    ranked,
    buildable,
    topTribes,
    legends,
    spare,
    spareKinds,
    tier: total < 150 ? "new" : total < 600 ? "growing" : "big",
    avg: nonland.length
      ? nonland.reduce((a, i) => a + (i.card.cmc || 0) * i.qty, 0) / nonland.reduce((a, i) => a + i.qty, 0)
      : 0,
  };
}
function renderSays() {
  const el = $("says");
  if (!el) return;
  const R = collectionRead();
  if (R.o.length < 5) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  const best = R.ranked[0],
    fmt = x => x.toLocaleString("en-GB"),
    btn = (cols, theme, label) =>
      `<button type="button" class="sayb" data-bc="${cols.join("")}" data-bt="${esc(theme || "")}">${label || "Build it"}</button>`;
  let head = "",
    more = [],
    lists = []; // [title, [[name, detail, button]…], note]
  if (R.tier === "new") {
    const need = Math.max(0, 36 - best.spells);
    head = need
      ? `You've got ${fmt(R.total)} cards. Your strongest colours are ${PNAME(best.cols.join(""))}, with ${best.spells} playable cards towards a 60-card deck (which wants about 36 plus 24 lands). ${need} more and it's a full deck.${best.spells >= 23 ? " A 40-card quick-play deck works already." : ""}`
      : `You've got ${fmt(R.total)} cards, enough for a full ${PNAME(best.cols.join(""))} deck. ${btn(best.cols, "", "Build it")}`;
    if (best.rem < 5)
      more.push(
        `What would help most: removal (cards that destroy, exile or damage a creature). Your ${PNAME(best.cols.join(""))} cards have ${best.rem}; a deck wants 5–8. Cheap ones are easy to pick up.`
      );
    if (best.early < 10)
      more.push(
        `Next: cheap cards. Only ${best.early} of them cost 1 or 2 mana, and you want about 10 so you can do something on your first turns.`
      );
    if (best.cre < 14)
      more.push(`More creatures would help too: ${best.cre} so far, and most casual decks want 16 or more.`);
    if (R.lands < 24)
      more.push(
        `Basic lands (Plains, Islands and so on) are free at most shops and games nights, so you don't need to collect them.`
      );
    if (!more.length)
      more.push("Your best colours have a good mix of creatures, removal and cheap plays. Time to build and play!");
  } else {
    head = `${fmt(R.total)} cards, ${fmt(R.unique)} different spells. ${R.buildable.length ? `You can build ${R.buildable.length === 1 ? "one full deck" : `${R.buildable.length} different full decks`} from it; the strongest is ${PNAME(best.cols.join(""))}.` : `Your deepest colours are ${PNAME(best.cols.join(""))}, nearly enough for a full deck.`}`;
    const show = (R.buildable.length ? R.buildable : R.ranked).slice(0, R.tier === "big" ? 3 : 2);
    lists.push([
      "Best decks to build",
      show.map(d => [
        PNAME(d.cols.join("")),
        `${d.spells} playable · ${d.rem} removal · ${plural(d.cre, "creature")}`,
        btn(d.cols),
      ]),
    ]);
    if (R.topTribes.length)
      lists.push([
        "Tribes with enough for a deck",
        R.topTribes.map(([t, k]) => [t, `${k} different`, btn([], t.toLowerCase())]),
      ]);
    if (R.tier === "big" && R.legends.length)
      lists.push([
        "Possible Commander decks",
        R.legends.map(l => [
          l.x.name,
          l.with.length ? `${l.with.length} of your cards go with it` : `${l.fit} of your cards are in its colours`,
          `<button type="button" class="sayb" data-blead="${esc(l.x.name)}">Build it</button>`,
        ]),
        "100 cards with one copy of each, led by a legendary creature.",
      ]);
    if (R.spareKinds)
      more.push(
        `<b>Spare copies:</b> ${plural(R.spare, "card")} beyond a playset of 4${R.spareKinds > 1 ? `, across ${R.spareKinds} different cards` : ""}. Good trade fodder. Tag them "trade binder" so they show up when you Compare.`
      );
    if (R.avg > 3.6)
      more.push(
        `Your spells average ${R.avg.toFixed(1)} mana, on the expensive side, so cheap 1–2 mana cards are what decks from this collection will miss first.`
      );
  }
  el.innerHTML =
    `<div class="ihead"><h2>Your collection says…</h2><button type="button" id="saysBtn" aria-expanded="${saysOpen}">${saysOpen ? "Less" : "More"}</button></div><p>${head}</p>` +
    (saysOpen
      ? (lists.length
          ? `<div class="sayg">${lists
              .map(
                ([t, l, note]) =>
                  `<div><h3>${t}</h3>${l.map(([n, x, b]) => `<div class="sayr"><span><b>${esc(n)}</b><span class="meta">${x}</span></span>${b}</div>`).join("")}${note ? `<p class="meta">${note}</p>` : ""}</div>`
              )
              .join("")}</div>`
          : "") +
        more.map(x => `<p>${x}</p>`).join("") +
        '<p class="meta">Worked out from card types and rules text, so treat it as a rough guide. "Playable" counts up to 4 copies of each card.</p>'
      : "");
  $("saysBtn").onclick = () => {
    saysOpen = !saysOpen;
    lsSet("spellbinder.says", saysOpen ? "1" : "0");
    renderSays();
  };
  el.querySelectorAll("[data-blead]").forEach(
    b =>
      (b.onclick = () => {
        const o = findLeaders({ own: true }).find(l => l.x.name === b.dataset.blead);
        if (!o) return;
        $("deckDlg").showModal();
        if (!D.loaded) loadDecks().catch(() => {});
        DK = buildCmd(o, { own: true });
        DK.dirty = true;
        drawDeck();
        $("deckView").scrollTop = 0;
      })
  );
  el.querySelectorAll("[data-bc]").forEach(
    b =>
      (b.onclick = () => {
        dkForm.cols = b.dataset.bc ? b.dataset.bc.split("") : [];
        dkForm.theme = b.dataset.bt || "";
        dkForm.size = 60;
        DK = null;
        $("deckDlg").showModal();
        if (!D.loaded) loadDecks().catch(() => {});
        DK = buildDeck(dkForm.cols, dkForm.theme, 60);
        DK.dirty = true;
        drawDeck();
        $("deckView").scrollTop = 0;
      })
  );
}
function renderInsights() {
  const sec = $("insights"),
    rows = own()
      .map(it => ({ it, c: calc(it) }))
      .filter(x => x.c.value > 0);
  sec.hidden = !rows.length || mode === "wish";
  if (sec.hidden) return;
  for (const b of $("brkSeg").children) b.setAttribute("aria-pressed", b.dataset.b === brk);
  const g = new Map();
  for (const { it, c } of rows) {
    let key,
      name,
      col = null;
    if (brk === "colour") {
      const cs = it.card.colors || [];
      key = cs.length > 1 ? "M" : cs.length ? cs[0] : "C";
      [name, col] = COLS[key] || COLS.C;
    } else {
      key = it.card.code;
      name = it.card.set;
    }
    const e = g.get(key) || { name, col, v: 0 };
    e.v += c.value;
    g.set(key, e);
  }
  let list = [...g.values()].sort((a, b) => b.v - a.v);
  if (brk === "set" && list.length > 6) {
    const rest = list.slice(5).reduce((s, x) => s + x.v, 0);
    list = [...list.slice(0, 5), { name: "Other sets", col: null, v: rest, other: true }];
  }
  const pal = ["#8f7bff", "#4fd69c", "#ffb86b", "#5ab0ff", "#ff7a85", "#c9a0ff"];
  list.forEach((x, i) => {
    x.col = x.col || (x.other ? "#6b6f8a" : pal[i % pal.length]);
  });
  const tot = list.reduce((s, x) => s + x.v, 0),
    R = 52,
    C = 2 * Math.PI * R;
  let off = 0;
  const arcs = list
    .map(x => {
      const len = (x.v / tot) * C,
        a = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${x.col}" stroke-width="22" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 70 70)"/>`;
      off += len;
      return a;
    })
    .join("");
  $("ring").innerHTML =
    `<svg viewBox="0 0 140 140" role="img" aria-label="Collection value by ${brk}">${arcs}<text x="70" y="75" text-anchor="middle" style="fill:var(--fg);font:700 15px var(--disp)">${esc(gbp(tot))}</text></svg><div class="legend">${list.map(x => `<div><span class="sw" style="background:${x.col}"></span><span class="nm" title="${esc(x.name)}">${esc(x.name)}</span><span>${esc(gbp(x.v))}</span><span class="pc">${Math.round((x.v / tot) * 100)}%</span></div>`).join("")}</div>`;
  const mv = rows.filter(x => x.c.gain != null && Math.abs(x.c.gain) >= 0.005).sort((a, b) => b.c.gain - a.c.gain);
  const ups = mv.filter(x => x.c.gain > 0).slice(0, 3),
    downs = mv
      .filter(x => x.c.gain < 0)
      .slice(-3)
      .reverse();
  const row = ({ it, c }) =>
    `<button type="button" class="mov" data-id="${esc(it.id)}">${(it.card.img || "").startsWith("https://") ? `<img src="${esc(it.card.img)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<span class="t"><b>${esc(it.card.name)}</b><span class="meta">${esc(it.card.set)}</span></span><span class="r ${c.gain > 0 ? "up" : "down"}">${signed(c.gain)}<br><span class="meta">${c.base ? ((c.gain / c.base) * 100).toFixed(1) + "%" : ""}</span><br><span class="meta now">${nowVal(it, c)}</span></span></button>`;
  $("movList").innerHTML = mv.length
    ? [
        ["Up", ups],
        ["Down", downs],
      ]
        .filter(([, l]) => l.length)
        .map(([t, l]) => `<div class="mvc"><div class="mvh">${t}</div>${l.map(row).join("")}</div>`)
        .join("")
    : '<div class="meta">No price movement yet. Press Refresh prices on another day and your biggest risers and fallers show up here.</div>';
}
function renderBinder() {
  const on = view === "binder" && mode === "own",
    wrap = $("binder");
  $("grid").hidden = on || (view === "sets" && mode === "own");
  wrap.hidden = !on || !lastList.length;
  if (!on || !lastList.length) return;
  const size = matchMedia("(min-width:900px)").matches ? 2 : 1,
    per = 9 * size,
    count = Math.max(1, Math.ceil(lastList.length / per));
  bIdx = Math.min(Math.max(bIdx, 0), count - 1);
  const pages = [];
  for (let p = 0; p < size; p++) {
    const start = bIdx * per + p * 9,
      slots = [];
    for (let k = 0; k < 9; k++) {
      const it = lastList[start + k];
      slots.push(
        it
          ? `<button type="button" class="card${it.finish !== "nonfoil" ? " foil" : ""}" data-id="${esc(it.id)}" title="${esc(it.card.name)}"><div class="art">${cardImg(it.card)}${it.qty > 1 ? `<span class="qty">×${+it.qty}</span>` : ""}</div></button>`
          : '<div class="slot"></div>'
      );
    }
    pages.push(`<div class="page">${slots.join("")}</div>`);
  }
  const sp = $("spread");
  sp.className = "spread" + (size === 2 ? " two" : "");
  sp.style.setProperty("--pages", size);
  sp.innerHTML = pages.join("");
  const a = bIdx * size + 1,
    b = Math.min(a + size - 1, count * size);
  $("bPage").textContent = size === 2 ? `Pages ${a}–${b} of ${count * size}` : `Page ${a} of ${count}`;
  $("bPrev").disabled = bIdx === 0;
  $("bNext").disabled = bIdx >= count - 1;
  if (bAnim && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    void sp.offsetWidth;
    sp.classList.add("turn");
  }
  bAnim = false;
}
function snapshot() {
  if (!S.fx) return;
  const d = new Date().toLocaleDateString("en-CA"),
    t = totals();
  S.history = S.history.filter(h => h.d !== d);
  if (own().length) S.history.push({ d, v: +t.value.toFixed(2) });
  S.history = S.history.slice(-730);
}
function changed() {
  ensureBase();
  snapshot();
  persist();
  render();
  syncOwned();
  sync();
  queueBadges();
}
function queue(id, op) {
  if (user) S.pending[id] = { op, n: uid() };
}

function drawChart() {
  const el = $("chart"),
    span = { 7: 7, 30: 30, 90: 90, all: 1e5 }[range] || 1e5,
    cut = Date.now() - span * 864e5;
  const all = S.history,
    h = all.filter(p => Date.parse(p.d) >= cut);
  const seg = `<div class="seg" role="group" aria-label="Chart range">${[
    ["7", "1W"],
    ["30", "1M"],
    ["90", "3M"],
    ["all", "All"],
  ]
    .map(([k, l]) => `<button type="button" data-r="${k}" aria-pressed="${range === k}">${l}</button>`)
    .join("")}</div>`;
  if (h.length < 2) {
    el.innerHTML =
      seg +
      `<div class="chartmsg">${all.length < 2 ? "Your value history starts here. A point is saved for each day you open Spellbinder, and the line appears from the second day." : "Not enough history in this range yet. Try a longer one."}</div>`;
    return;
  }
  const xs = h.map(p => Date.parse(p.d)),
    vs = h.map(p => p.v),
    lo = Math.min(...vs),
    hi = Math.max(...vs),
    W = 600,
    H = 150;
  const pts = h.map((p, i) => [
    ((xs[i] - xs[0]) / (xs.at(-1) - xs[0])) * W,
    hi === lo ? H / 2 : H - 8 - ((p.v - lo) / (hi - lo)) * (H - 16),
  ]);
  const line = pts.map(p => p.map(n => n.toFixed(1)).join(",")).join(" ");
  const day = d =>
    new Date(d).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: span > 300 ? "2-digit" : undefined,
    });
  el.innerHTML =
    seg +
    `<div class="axis"><span>High ${gbp(hi)}</span><span>Low ${gbp(lo)}</span></div><div class="plot" id="plot"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Collection value over time"><polygon points="0,${H} ${line} ${W},${H}" fill="#8f7bff" opacity=".18"/><polyline points="${line}" fill="none" stroke="#8f7bff" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg><div class="guide" id="guide" hidden></div><div class="dot" id="dot" hidden></div><div class="tip" id="tip" hidden></div></div><div class="axis"><span>${day(h[0].d)}</span><span>${day(h.at(-1).d)}</span></div><div class="meta cap">Includes cards you add along the way. ${matchMedia("(hover:none)").matches ? "Touch and drag" : "Hover or drag"} to read a day.</div>`;
  const plot = $("plot");
  const show = e => {
    const r = plot.getBoundingClientRect(),
      f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    let k = 0,
      best = 1e9;
    pts.forEach((p, i) => {
      const d = Math.abs(p[0] / W - f);
      if (d < best) {
        best = d;
        k = i;
      }
    });
    const x = (pts[k][0] / W) * 100,
      y = (pts[k][1] / H) * 100;
    for (const id of ["guide", "dot", "tip"]) $(id).hidden = false;
    $("guide").style.left = x + "%";
    $("dot").style.left = x + "%";
    $("dot").style.top = y + "%";
    $("tip").style.left = `clamp(70px,${x}%,calc(100% - 70px))`;
    $("tip").textContent = `${day(h[k].d)}: ${gbp(h[k].v)}`;
  };
  plot.addEventListener("pointermove", show);
  plot.addEventListener("pointerdown", show);
  plot.addEventListener("pointerleave", () => {
    for (const id of ["guide", "dot", "tip"]) $(id).hidden = true;
  });
}
const cardImg = c =>
  c.img.startsWith("https://")
    ? `<img src="${esc(c.img)}" alt="${esc(c.name)}" loading="lazy">`
    : `<div style="padding:14px">${esc(c.name)}</div>`;
/* targets are per copy, however many you want */
const hit = (it, c) => it.target > 0 && c.value != null && eachOf(it, c) <= it.target;
const wishLine = (it, c) =>
  `<div class="price"><span>${gbp(eachOf(it, c))}${it.qty > 1 ? " each" : ""}</span><span class="${hit(it, c) ? "up" : "meta"}">${it.target > 0 ? (hit(it, c) ? "Below target " : "Target ") + gbp(it.target) : "No target"}</span></div>`;
/* update a list of tiles in place: unchanged tiles are kept, and a changed tile keeps its loaded image, so nothing blinks */
function keyed(box, pairs) {
  const old = new Map();
  for (const el of [...box.children]) {
    if (el.dataset && el.dataset.key) old.set(el.dataset.key, el);
    else el.remove();
  }
  const out = [];
  for (const [k, h] of pairs) {
    let el = old.get(k);
    if (el && el._h === h) old.delete(k);
    else {
      const t = document.createElement("template");
      t.innerHTML = h;
      const n = t.content.firstElementChild;
      n.dataset.key = k;
      n._h = h;
      if (el) {
        const oi = el.querySelector("img"),
          ni = n.querySelector("img");
        if (oi && ni && oi.getAttribute("src") === ni.getAttribute("src")) ni.replaceWith(oi);
        old.delete(k);
        el.replaceWith(n);
      }
      el = n;
    }
    out.push(el);
  }
  for (const el of old.values()) el.remove();
  out.forEach((el, i) => {
    if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null);
  });
}
function render() {
  const t = totals();
  $("total").textContent = S.fx || !own().length ? gbp(t.value) : "–";
  $("note").textContent =
    t.missing && S.fx
      ? `${t.missing} card${t.missing > 1 ? "s have" : " has"} no market price and ${t.missing > 1 ? "aren't" : "isn't"} counted.`
      : S.updated
        ? "Prices fetched " + new Date(S.updated).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })
        : "";
  $("count").textContent = t.n;
  const g = $("gain");
  g.textContent = t.base ? signed(t.gain) + (t.base ? ` (${((t.gain / t.base) * 100).toFixed(1)}%)` : "") : "–";
  g.className = t.gain > 0 ? "up" : t.gain < 0 ? "down" : "";
  drawChart();
  const f = $("filter").value.toLowerCase(),
    col = $("colour").value,
    sort = $("sort").value;
  const pool = mode === "wish" ? wishes() : own(),
    tg = $("tagSel").value,
    tags = [...new Set(pool.flatMap(i => i.tags || []))].sort();
  $("tagSel").innerHTML = '<option value="">All tags</option>' + tags.map(x => `<option>${esc(x)}</option>`).join("");
  $("tagSel").value = tags.includes(tg) ? tg : "";
  $("tagSel").hidden = !tags.length;
  const list = pool
    .filter(it => !setFilter || it.card.code === setFilter)
    .filter(it => !$("tagSel").value || (it.tags || []).includes($("tagSel").value))
    .filter(
      ({ card: c }) =>
        (c.name + " " + c.set + " " + c.type).toLowerCase().includes(f) &&
        (!col || (col === "M" ? c.colors.length > 1 : col === "C" ? !c.colors.length : c.colors.includes(col)))
    )
    .sort((a, b) =>
      sort === "name"
        ? a.card.name.localeCompare(b.card.name)
        : sort === "new"
          ? b.added - a.added
          : (calc(b)[sort] ?? -1e12) - (calc(a)[sort] ?? -1e12)
    );
  order = list.map(i => i.id);
  lastList = list;
  renderInsights();
  renderSays();
  renderSets();
  drawSetBar();
  renderBinder();
  keyed(
    $("grid"),
    list.map(it => {
      const c = calc(it);
      return [
        it.id,
        `<button class="card ${it.finish !== "nonfoil" ? "foil" : ""}" data-id="${esc(it.id)}"><div class="art">${cardImg(it.card)}${it.qty > 1 ? `<span class="qty">×${+it.qty}</span>` : ""}</div><div class="nm">${esc(it.card.name)}</div><div class="meta">${esc(it.card.code.toUpperCase())} #${esc(it.card.num)} ${it.finish !== "nonfoil" ? `<span class="tag">${esc(it.finish)}</span>` : ""}${(it.tags || []).map(x => ` <span class="chip">${esc(x)}</span>`).join("")}</div>${it.wish ? wishLine(it, c) : `<div class="price"><span>${gbp(c.value)}</span>${c.gain != null && Math.abs(c.gain) >= 0.005 ? `<span class="${c.gain > 0 ? "up" : "down"}" title="Change since you added it">${c.gain > 0 ? "▲" : "▼"} ${signed(c.gain)}</span>` : ""}</div>`}</button>`,
      ];
    })
  );
  drawPhone();
  sizeCards();
  const e = $("empty");
  e.hidden = !!list.length || (view === "sets" && mode === "own" && own().length > 0);
  e.innerHTML = pool.length
    ? "No cards match those filters."
    : mode === "wish"
      ? "<h2>Your wishlist is empty</h2><p>Tap Add card, search, then tap the ☆ on anything you want. Open a card to set a target price.</p>"
      : `<h2>Your binder is empty</h2><p>Add your first card, or load a few examples to see how it looks.</p><div class="row center"><button class="primary" data-act="add">Add card</button><button data-act="sample">Load example cards</button></div>`;
}
