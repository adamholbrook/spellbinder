/* Set browser.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* Set browser: every card in a set, showing which you own */
const SETC = new Map();
let SD = null;
async function openSet(code, name) {
  if (!/^[a-z0-9]{1,8}$/i.test(code || "")) return;
  code = code.toLowerCase();
  flag("sets", code);
  if ($("editDlg").open) $("editDlg").close();
  const fm =
    $("cmpDlg").open && CMP
      ? { who: CMP.who, m: CMP.tOwn.reduce((m, i) => m.set(i.card.id, (m.get(i.card.id) || 0) + i.qty), new Map()) }
      : null;
  SD = {
    fr: fm,
    code,
    name: name || code.toUpperCase(),
    show: "all",
    sort: lsGet("spellbinder.setSort") || "num",
    q: "",
    loading: true,
    cards: SETC.get(code) || [],
  };
  const x = SETS && SETS.find(z => z.code === code);
  $("sdSym").innerHTML = x && safeIcon(x.icon) ? `<img src="${esc(x.icon)}" alt="">` : "";
  $("sdName").textContent = x ? x.name : SD.name;
  if (!$("setDlg").open) $("setDlg").showModal();
  $("setView").scrollTop = 0;
  drawSet();
  if (SETC.has(code) && SETC.get(code).done) {
    SD.loading = false;
    drawSet();
    return;
  }
  const sd = SD;
  try {
    await fetchSet(code, acc => {
      if (SD === sd) {
        sd.cards = acc;
        drawSet();
      }
    });
  } catch (e) {
    if (SD === sd) sd.err = e.message || "Couldn't load the set.";
  }
  if (SD === sd) {
    sd.loading = false;
    drawSet();
  }
}
/* A long grid of cards that only holds the ones near the screen. A set can run to 900 cards, and an iPhone sets memory aside
   for every picture and effect on a page, seen or not, then stops the page when it's had enough. So the list is cut into
   blocks of a few rows; a block well out of sight is emptied and keeps its place with its height, and is filled again
   before you reach it. `keep` remembers the heights, so redrawing the same list doesn't move it. Returns the function that
   brings it up to date with where you've scrolled to. */
const GRIDGAP = 14;
function longGrid(v, box, list, row, keep) {
  if (list.length <= 60) {
    box.innerHTML = `<div class="sgrid">${list.map(row).join("")}</div>`;
    return () => {};
  }
  const cols = Math.max(1, Math.floor((box.clientWidth + GRIDGAP) / (150 + GRIDGAP))),
    per = cols * 6,
    sig = cols + ":" + box.clientWidth + ":" + list.map(c => c.id).join(),
    w = (box.clientWidth - GRIDGAP * (cols - 1)) / cols;
  if (keep.gridSig !== sig) Object.assign(keep, { gridSig: sig, hs: [], est: 0, sum: 0, rows: 0 });
  const parts = [];
  for (let i = 0; i < list.length; i += per) parts.push({ l: list.slice(i, i + per), on: false });
  const guess = p => Math.ceil(p.l.length / cols) * ((keep.est || (w * 680) / 488 + 44) + GRIDGAP) - GRIDGAP;
  box.innerHTML = parts
    .map((p, i) => `<div class="sgrid sgpart" style="height:${keep.hs[i] || guess(p)}px"></div>`)
    .join("");
  const els = [...box.children];
  return () => {
    const h = v.clientHeight,
      top = v.getBoundingClientRect().top;
    if (!h) return;
    let shift = 0,
      learnt = false;
    const at = els.map(e => e.getBoundingClientRect()); // measure first, then change
    parts.forEach((p, i) => {
      const off = Math.max(top - at[i].bottom, at[i].top - top - h); // how far out of sight, above or below
      if (!p.on && off < h * 1.2) {
        els[i].innerHTML = p.l.map(row).join("");
        els[i].style.height = "";
        p.on = true;
        const real = els[i].getBoundingClientRect().height;
        if (!keep.hs[i]) {
          /* rows vary with how long the names are, so the guess for the rest is the average so far */
          keep.sum += real + GRIDGAP;
          keep.rows += Math.ceil(p.l.length / cols);
          keep.est = keep.sum / keep.rows - GRIDGAP;
          learnt = true;
        }
        keep.hs[i] = real;
        if (at[i].bottom <= top) shift += real - at[i].height; // it grew above you: stay where you are
      } else if (p.on && off > h * 2) {
        keep.hs[i] = at[i].height;
        els[i].style.height = at[i].height + "px";
        els[i].textContent = "";
        p.on = false;
      }
    });
    /* only blocks further down: changing one above would move what you're looking at */
    if (learnt)
      parts.forEach((p, i) => !p.on && !keep.hs[i] && at[i].top > top + h && (els[i].style.height = guess(p) + "px"));
    if (Math.abs(shift) > 1) v.scrollTop += shift;
  };
}
{
  let due = 0;
  $("setView").addEventListener(
    "scroll",
    () => {
      due ||= requestAnimationFrame(() => {
        due = 0;
        SD?.fill?.();
      });
    },
    { passive: true }
  );
  let w = innerWidth;
  addEventListener("resize", () => {
    if (w === innerWidth) return; // only the keyboard or a toolbar
    w = innerWidth;
    if (SD) drawSet();
  });
}
function drawSet() {
  const v = $("setView"),
    sd = SD;
  if (!sd) return;
  const mine = new Map();
  for (const it of own())
    if (it.card.code === sd.code) {
      mine.set(it.card.id, (mine.get(it.card.id) || 0) + it.qty);
    }
  const n = c => mine.get(c.id) || 0,
    haveN = sd.cards.filter(c => n(c) > 0).length,
    q = sd.q.toLowerCase();
  const pv = c => unit(c, c.finishes.includes("nonfoil") ? "nonfoil" : c.finishes[0])?.v,
    RK = { mythic: 0, rare: 1, uncommon: 2, common: 3 },
    num = c => parseInt(c.num) || 99999;
  const SORTS = {
    num: (a, b) => num(a) - num(b) || a.num.localeCompare(b.num),
    name: (a, b) => a.name.localeCompare(b.name),
    hi: (a, b) => (pv(b) ?? -1) - (pv(a) ?? -1),
    lo: (a, b) => (pv(a) ?? 1e9) - (pv(b) ?? 1e9),
    rar: (a, b) => (RK[a.rarity] ?? 4) - (RK[b.rarity] ?? 4) || num(a) - num(b),
  };
  const list = sd.cards
    .filter(
      c =>
        (sd.show === "all" ||
          (sd.show === "fr" ? !!(sd.fr && sd.fr.m.get(c.id)) : sd.show === "have" ? n(c) > 0 : n(c) === 0)) &&
        (!q || (c.name + " " + c.type).toLowerCase().includes(q))
    )
    .sort(SORTS[sd.sort] || SORTS.num);
  $("sdCount").textContent = sd.cards.length
    ? `You have ${haveN} of ${sd.cards.length} printings${sd.fr ? ` · ${sd.fr.who} has ${sd.cards.filter(c => sd.fr.m.get(c.id)).length}` : ""}${sd.loading ? " (loading more…)" : ""}`
    : sd.loading
      ? "Loading…"
      : "";
  const y = v.scrollTop;
  v.innerHTML = `<div class="sdprog"><i style="width:${sd.cards.length ? ((haveN / sd.cards.length) * 100).toFixed(1) : 0}%"></i></div>
    <div class="sdbar"><input type="search" id="sdQ" placeholder="Find a card in this set" value="${esc(sd.q)}" aria-label="Find a card"><select id="sdSort" aria-label="Sort" style="width:auto">${[
      ["num", "Set order"],
      ["name", "Name A–Z"],
      ["hi", "Value: high to low"],
      ["lo", "Value: low to high"],
      ["rar", "Rarity"],
    ]
      .map(([k, l]) => `<option value="${k}"${sd.sort === k ? " selected" : ""}>${l}</option>`)
      .join(
        ""
      )}</select><div class="seg" id="sdShow">${[["all", "All"], ["have", "Have"], ["miss", "Missing"], ...(sd.fr ? [["fr", sd.fr.who + " has"]] : [])].map(([k, l]) => `<button type="button" data-sh="${k}" aria-pressed="${sd.show === k}">${l}</button>`).join("")}</div></div>
    ${sd.err ? `<p class="meta">${esc(sd.err)}</p>` : ""}
    <div id="sdList"></div>
    ${!list.length && !sd.loading && !sd.err ? `<p class="meta">${sd.show === "miss" ? "You've got every card in this set!" : sd.show === "have" ? "You don't own any cards from this set yet." : "Nothing matches."}</p>` : ""}`;
  const row = c => {
    const k = n(c);
    return `<button type="button" class="${k ? "have" : "miss"}" data-sid="${esc(c.id)}"><div class="art">${c.img ? `<img src="${esc(c.img)}" alt="${esc(c.name)}" decoding="async">` : `<div style="padding:10px">${esc(c.name)}</div>`}<span class="own">×${k}</span>${sd.fr && sd.fr.m.get(c.id) ? `<span class="frc">${esc(sd.fr.who)} ×${sd.fr.m.get(c.id)}</span>` : ""}</div><div class="nm">${esc(c.name)}</div><div class="meta">${dots(`#${esc(c.num)} · ${esc(c.rarity || "")} · <b style="color:var(--fg)">${gbp(pv(c))}</b>${c.kind && c.kind !== "Regular" ? " · " + esc(c.kind) : ""}`)}</div></button>`;
  };
  sd.fill = longGrid(v, $("sdList"), list, row, sd);
  v.scrollTop = y;
  sd.fill();
  $("sdSort").onchange = e => {
    sd.sort = e.target.value;
    lsSet("spellbinder.setSort", sd.sort);
    v.scrollTop = 0;
    drawSet();
  };
  const inp = $("sdQ");
  inp.oninput = () => {
    const p = inp.selectionStart;
    sd.q = inp.value;
    drawSet();
    const z = $("sdQ");
    z.focus();
    z.setSelectionRange(p, p);
  };
}
$("setView").addEventListener("click", e => {
  const b = e.target.closest("button");
  if (!b || !SD) return;
  if (b.dataset.sh) {
    SD.show = b.dataset.sh;
    $("setView").scrollTop = 0;
    drawSet();
    return;
  }
  if (b.dataset.sid) {
    const c = SD.cards.find(x => x.id === b.dataset.sid);
    if (!c) return;
    const mine = own().filter(i => i.card.id === c.id);
    order = [];
    openEdit(mine.length ? mine[0] : { card: c });
  }
});
$("editDlg").addEventListener("close", () => {
  if ($("setDlg").open) drawSet();
});
$("setDlg").addEventListener("close", () => {
  SD = null;
  render();
});
$("zSet").onclick = () => {
  const b = $("zSet");
  $("zoomDlg").close();
  openSet(b.dataset.code, b.dataset.sn);
};
$("eSet").onclick = () => {
  const c = cur && cur.card;
  if (c) openSet(c.code, c.set);
};
$("setAll").onclick = () => {
  if (setFilter) {
    const x = SETS && SETS.find(z => z.code === setFilter);
    openSet(setFilter, x ? x.name : "");
  }
};

/* Extra records (packs, badges) share the games table with decks: rows keyed "pack:…" and "meta:badges" */
async function xLoad(prefix, lsk, clean) {
  if (!db || !user) {
    try {
      return (JSON.parse(lsGet(lsk) || "[]") || []).map(clean).filter(Boolean);
    } catch (e) {
      return [];
    }
  }
  return (await all("games", "id,data", user.id, "id"))
    .filter(r => r.id.startsWith(prefix))
    .map(r => clean(r.data))
    .filter(Boolean);
}
/* a whole set's cards from Scryfall, cached for the session */
async function fetchSet(code, onPart) {
  const c = SETC.get(code);
  if (c && c.done) return c;
  let path = `/cards/search?order=set&unique=prints&include_extras=true&q=${encodeURIComponent("e:" + code)}`,
    acc = [];
  for (let k = 0; path && k < 12; k++) {
    const j = await api(path);
    acc = acc.concat((j.data || []).map(slim));
    if (onPart) onPart(acc);
    path =
      j.has_more && typeof j.next_page === "string" && j.next_page.startsWith(API)
        ? j.next_page.slice(API.length)
        : null;
  }
  acc.done = true;
  SETC.set(code, acc);
  return acc;
}
