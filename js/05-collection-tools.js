/* Duplicates, popup behaviour, and importing / exporting (CSV, backups).
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* Keep a, fold b into it. Each side's starting price counts in proportion to its quantity */
function mergeInto(a, b) {
  const t = a.qty + b.qty,
    mix = {};
  for (const k of new Set([...Object.keys(a.base || {}), ...Object.keys(b.base || {})])) {
    const x = parseFloat(a.base?.[k]),
      y = parseFloat(b.base?.[k]);
    const v =
      !isNaN(x) && !isNaN(y)
        ? ((x * a.qty + y * b.qty) / t).toFixed(4)
        : !isNaN(x)
          ? a.base[k]
          : !isNaN(y)
            ? b.base[k]
            : null;
    if (v != null) mix[k] = v;
  }
  a.base = mix;
  a.qty = t;
  a.example = !!(a.example && b.example);
  S.items = S.items.filter(i => i !== b);
  a.tags = clean([...(a.tags || []), ...(b.tags || [])].join(","));
  queue(a.id, "put");
  queue(b.id, "del");
}
function dedupe() {
  let n = 0;
  for (let again = true; again; ) {
    again = false;
    for (const a of own()) {
      const b = own().find(i => i !== a && i.card.id === a.card.id && i.finish === a.finish && i.cond === a.cond);
      if (b) {
        mergeInto(a, b);
        n++;
        again = true;
        break;
      }
    }
  }
  return n;
}
$("form").onsubmit = e => {
  e.preventDefault();
  const ex = cur.id && S.items.find(i => i.id === cur.id),
    w = !!ex?.wish,
    tg = parseFloat($("target").value),
    data = {
      finish: $("finish").value,
      cond: $("cond").value,
      qty: Math.max(1, parseInt($("n").value) || 1),
      tags: clean($("tags").value),
    };
  if (w) data.target = tg > 0 ? tg : null;
  /* look the entry up again: a sync may have replaced the list while the dialog was open */
  let it = cur.id && S.items.find(i => i.id === cur.id),
    msg = it ? "Saved" : `Added ${cur.card.name}`;
  if (it) Object.assign(it, data, { example: false });
  else {
    it = { added: Date.now(), card: cur.card, base: { ...cur.card.prices }, ...data, id: cur.id || uid() };
    S.items.push(it);
  }
  queue(it.id, "put");
  /* Same printing, finish and condition as an entry you already have: combine them */
  const other =
    !it.wish && own().find(i => i !== it && i.card.id === it.card.id && i.finish === it.finish && i.cond === it.cond);
  if (other) {
    mergeInto(other, it);
    msg = `Already in your portfolio, now ×${other.qty}`;
  }
  if (!S.updated) S.updated = Date.now();
  $("editDlg").close();
  if (!ex) {
    qHadFocus = false; // the form had the keyboard, not the search box
    nextCard();
  }
  toast(msg);
  if (!ex) pop("Added");
  changed();
};
/* ---------- Wishlist stars ---------- */
/* One tap adds a card to the wishlist, another takes it off. "id" stars mean that exact printing; "name" stars mean the
   card in any printing. A single listener handles every star on the page, and they all stay in step. */
const STARC = new Map(),
  eachOf = (it, c) => (c.value == null ? null : c.value / Math.max(1, +it.qty || 1));
const wishFor = (mode, key) => wishes().filter(i => (mode === "id" ? i.card.id === key : fname(i.card.name) === key));
function starBtn(c, mode = "id", cls = "star") {
  const key = mode === "id" ? c.id : fname(c.name),
    on = wishFor(mode, key).length > 0;
  STARC.set(mode + key, c);
  return `<button type="button" class="${cls}" data-star="${esc(key)}" data-sm="${mode}" data-nm="${esc(c.name)}" aria-pressed="${on}" aria-label="Wishlist: ${esc(c.name)}">${starText(cls, on)}</button>`;
}
const starText = (cls, on) => (cls === "star" ? (on ? "★" : "☆") : on ? "★ On your wishlist" : "☆ Wishlist");
function syncStars(root = document) {
  root.querySelectorAll("[data-star]").forEach(b => {
    const on = wishFor(b.dataset.sm, b.dataset.star).length > 0;
    b.setAttribute("aria-pressed", on);
    b.textContent = starText(b.classList.contains("star") ? "star" : "", on);
  });
}
function addWish(card, { finish, qty = 1, target = null, cond = "Near Mint", tags = [] } = {}) {
  const fin = finish || (card.finishes.includes("nonfoil") ? "nonfoil" : card.finishes[0]),
    ex = wishes().find(i => i.card.id === card.id && i.finish === fin);
  if (ex) {
    ex.qty = Math.min(99, (+ex.qty || 1) + qty);
    queue(ex.id, "put");
    return ex;
  }
  const it = {
    id: uid(),
    added: Date.now(),
    wish: true,
    card,
    finish: fin,
    cond,
    qty,
    tags,
    target,
    base: { ...card.prices },
  };
  S.items.push(it);
  queue(it.id, "put");
  if (!S.updated) S.updated = Date.now();
  return it;
}
/* A name on its own has no printing yet: take the cheapest paper one. A friend's card carries only part of its details. */
async function fullCard(c) {
  if (c.rv) return c;
  if (c.id) {
    const [f] = await fetchCards([{ id: c.id }]);
    if (f) return f;
  }
  const j = await api(
      "/cards/search?unique=prints&order=eur&dir=asc&q=" + encodeURIComponent(`!"${c.name}" game:paper`)
    ),
    l = (j.data || []).map(slim),
    price = x => (x.finishes.includes("nonfoil") ? unit(x, "nonfoil")?.v : null) ?? 1e9;
  if (!l.length) throw new Error(`Couldn't find a paper printing of ${c.name}.`);
  return l.sort((a, b) => price(a) - price(b))[0];
}
let starArm = "";
document.addEventListener("click", async e => {
  const b = e.target.closest?.("[data-star]");
  if (!b || b.disabled) return;
  const { star: key, sm: mode, nm } = b.dataset,
    had = wishFor(mode, key);
  if (had.length) {
    /* something was set up on it (a target price, tags, several copies): don't throw that away on a stray tap */
    if (had.some(i => i.target > 0 || i.tags?.length || i.qty > 1) && starArm !== mode + key) {
      starArm = mode + key;
      setTimeout(() => (starArm = ""), 4000);
      return toast(`You've set a target, tags or a number for ${nm}. Tap again to take it off your wishlist.`);
    }
    starArm = "";
    for (const i of had) queue(i.id, "del");
    S.items = S.items.filter(i => !had.includes(i));
    toast(`Took ${nm} off your wishlist`);
  } else {
    b.disabled = true;
    b.setAttribute("aria-pressed", "true"); // fill it straight away; it empties again if the card can't be added
    b.textContent = starText(b.classList.contains("star") ? "star" : "", true);
    try {
      const c = await fullCard(STARC.get(mode + key) || { name: nm });
      if (!wishFor(mode, key).length) addWish(c);
      const v = unit(c, c.finishes.includes("nonfoil") ? "nonfoil" : c.finishes[0])?.v;
      toast(`${nm} is on your wishlist${v != null ? ` · ${gbp(v)}` : ""}`);
    } catch (x) {
      syncStars();
      toast(x.message || "Couldn't add that card.");
      return;
    } finally {
      b.disabled = false;
    }
  }
  syncStars();
  changed();
});
$("wishBtn").onclick = () => {
  const tg = parseFloat($("target").value),
    dupe = wishes().find(i => i.card.id === cur.card.id && i.finish === $("finish").value);
  if (dupe) {
    $("editDlg").close();
    mode = "wish";
    $("mode").value = mode;
    toast("Already on your wishlist");
    render();
    return;
  }
  addWish(cur.card, {
    finish: $("finish").value,
    cond: $("cond").value,
    qty: Math.max(1, Math.min(99, parseInt($("n").value) || 1)),
    tags: clean($("tags").value),
    target: tg > 0 ? tg : null,
  });
  syncStars();
  $("editDlg").close();
  toast(`Added ${cur.card.name} to your wishlist`);
  pop("Wishlist");
  changed();
};
$("qLab").onclick = e => {
  const b = e.target.closest("[data-qs]");
  if (b) $("n").value = Math.max(1, (parseInt($("n").value) || 1) + +b.dataset.qs);
};
$("moveBtn").onclick = () => {
  const it = S.items.find(i => i.id === cur.id);
  if (!it) return;
  /* bought some but not all of them: the rest stay on the wishlist */
  const got = Math.max(1, parseInt($("n").value) || 1),
    left = Math.max(0, (+it.qty || 1) - got);
  if (left) {
    const rest = { ...it, id: uid(), qty: left };
    S.items.push(rest);
    queue(rest.id, "put");
  }
  delete it.wish;
  it.wasWish = true;
  delete it.target;
  it.qty = got;
  it.added = Date.now();
  it.base = { ...it.card.prices };
  it.finish = $("finish").value;
  it.cond = $("cond").value;
  it.tags = clean($("tags").value);
  queue(it.id, "put");
  const other = own().find(i => i !== it && i.card.id === it.card.id && i.finish === it.finish && i.cond === it.cond);
  if (other) mergeInto(other, it);
  $("editDlg").close();
  toast(left ? `Moved ${got} to your collection, ${left} still on your wishlist` : "Moved to your collection");
  pop("Added");
  changed();
};
$("remove").onclick = () => {
  if ($("remove").textContent === "Remove") {
    $("remove").textContent = "Confirm remove";
    return;
  }
  S.items = S.items.filter(i => i.id !== cur.id);
  queue(cur.id, "del");
  syncStars();
  $("editDlg").close();
  toast("Removed");
  changed();
};

async function fetchCards(identifiers, each) {
  const out = [];
  for (let i = 0; i < identifiers.length; i += 75) {
    const j = await api("/cards/collection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifiers: identifiers.slice(i, i + 75) }),
    });
    out.push(...j.data.map(slim));
    each?.(out.slice(-j.data.length), Math.min(identifiers.length, i + 75));
  }
  return out;
}
/* When the app learns to read something new from a card, everyone's saved cards are out of date until they've been fetched
   again. READ is how far that's got ({n, of} while it's happening), so a page that depends on it can say so and wait. */
let READ = null,
  READFAIL = false;
const unread = () =>
    new Set(S.items.filter(i => i.card.rv !== ROLE_V && !READSKIP.has(i.card.id)).map(i => i.card.id)).size,
  READSKIP = new Set(); // ones Scryfall doesn't have any more: nothing to wait for
function readTick() {
  if (typeof drawReading === "function") drawReading();
}
let refreshing = null, // the refresh under way, if there is one
  refreshOf = null; // whose cards it's for: signing in partway through means yours still need doing
function refresh(manual) {
  if (refreshing && refreshOf === S) return refreshing;
  refreshOf = S;
  const p = Promise.resolve(refreshing)
    .then(() => doRefresh(manual))
    .finally(() => refreshing === p && (refreshing = null));
  return (refreshing = p);
}
async function doRefresh(manual) {
  if (!S.items.length) return;
  const b = $("refresh");
  b.disabled = true;
  b.textContent = "Refreshing…";
  try {
    await loadFx();
    const ids = [...new Set(S.items.map(i => i.card.id))];
    /* out-of-date ones first, and each batch is kept as it lands, so losing signal halfway doesn't lose the lot */
    const old = new Set(S.items.filter(i => i.card.rv !== ROLE_V).map(i => i.card.id));
    ids.sort((a, b) => old.has(b) - old.has(a));
    READ = { n: 0, of: old.size };
    READFAIL = false;
    readTick();
    const keep = (got, n) => {
      const m = new Map(got.map(c => [c.id, c]));
      for (const it of S.items) if (m.has(it.card.id)) it.card = m.get(it.card.id);
      for (const id of ids.slice(0, n))
        if (old.has(id)) m.has(id) || S.items.some(i => i.card.id === id && i.card.rv === ROLE_V) || READSKIP.add(id);
      if (READ) READ.n = Math.min(old.size, n);
      readTick();
    };
    await fetchCards(
      ids.map(id => ({ id })),
      keep
    );
    S.updated = Date.now();
    changed();
    const hits = wishes().filter(i => hit(i, calc(i))).length;
    if (hits) toast(`${hits} wishlist card${hits > 1 ? "s are" : " is"} at or below your target price`);
    else if (manual) toast("Prices refreshed");
  } catch (e) {
    READFAIL = true;
    persist();
    toast(e.message || "Couldn't refresh prices. Check your connection.");
  } finally {
    READ = null;
    readTick();
    b.disabled = false;
    b.textContent = "Refresh prices";
  }
}
async function sample(btn) {
  btn.disabled = true;
  btn.textContent = "Loading…";
  try {
    await loadFx();
    const cards = await fetchCards(
      [
        "Serra Angel",
        "Lyra Dawnbringer",
        "Giada, Font of Hope",
        "Youthful Valkyrie",
        "Swords to Plowshares",
        "Sol Ring",
      ].map(name => ({ name }))
    );
    if (!cards.length) throw new Error("No example cards came back.");
    cards.forEach((card, i) => {
      if (S.items.some(x => x.card.id === card.id)) return;
      const id = uid();
      S.items.push({
        id,
        added: Date.now() - i,
        card,
        finish: card.finishes[0],
        cond: "Near Mint",
        qty: 1,
        base: { ...card.prices },
        example: true,
      });
      queue(id, "put");
    });
    S.updated = Date.now();
    changed();
    toast("Examples added. Tap a card to remove it.");
  } catch (e) {
    toast(e.message || "Couldn't reach Scryfall.");
    render();
  }
}

function openAdd() {
  QADD.clear();
  document.querySelectorAll("#prints .qadd").forEach(x => (x.innerHTML = adder(results[x.dataset.qi])));
  /* from the wishlist, ☆ is what you want; otherwise whichever you used last */
  setQuick(mode === "wish" ? "wish" : lsGet("spellbinder.quickTap") === "wish" ? "wish" : "own");
  if (!BQ.length) bDest = mode === "wish" ? "wish" : "own"; // opened from the wishlist, lists go to the wishlist
  $("addDlg").showModal();
  $("q").focus();
}
$("addBtn").onclick = openAdd;
$("empty").onclick = e => {
  const a = e.target.dataset.act;
  if (a === "add") openAdd();
  if (a === "sample") sample(e.target);
};
$("grid").onclick = e => {
  const b = e.target.closest("[data-id]");
  if (b) openEdit(S.items.find(i => i.id === b.dataset.id));
};
document.querySelectorAll("[data-close]").forEach(b => (b.onclick = () => b.closest("dialog").close()));
/* Escape steps back a level when the header shows a back link (an open deck, a pre-made preview, the pack form),
   so it never throws you out to the main page from two screens deep. Close always closes. */
document.querySelectorAll("dialog").forEach(d =>
  d.addEventListener("cancel", e => {
    const b = d.querySelector(".hback:not([hidden])");
    if (!b) return;
    e.preventDefault();
    b.click();
  })
);
/* Tap the dimmed backdrop to close any popup. Full-screen views (Play, Decks, Set, Packs, Pre-made) have no backdrop,
   and the enlarged card closes on its own tap, so they're left out. New popups get this automatically. */
document
  .querySelectorAll("dialog")
  .forEach(d => d.addEventListener("scroll", () => d.classList.toggle("scrolled", d.scrollTop > 4), { passive: true }));
const FULL = new Set(["fishDlg", "playDlg", "deckDlg", "setDlg", "packDlg", "preDlg", "fdDlg", "zoomDlg"]);
for (const d of document.querySelectorAll("dialog")) {
  if (FULL.has(d.id)) continue;
  let downOut = false;
  const out = e => {
    if (e.target !== d) return false;
    const r = d.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  d.addEventListener("pointerdown", e => (downOut = out(e)));
  d.addEventListener("click", e => {
    if (downOut && out(e)) d.close();
    downOut = false;
  });
}
["filter", "colour", "sort", "tagSel"].forEach(i => ($(i).oninput = render));
$("source").value = S.source;
$("source").onchange = () => {
  S.source = $("source").value;
  changed();
};
$("refresh").onclick = () => refresh(true);

function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* CSV import: Spellbinder template, Manabox, Moxfield, Archidekt, Deckbox, or any sheet with these column names */
function parseCSV(t) {
  t = t.replace(/^﻿/, "");
  const rows = [];
  let r = [],
    f = "",
    q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          f += '"';
          i++;
        } else q = false;
      } else f += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      r.push(f);
      f = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      r.push(f);
      f = "";
      rows.push(r);
      r = [];
    } else f += c;
  }
  if (f !== "" || r.length) {
    r.push(f);
    rows.push(r);
  }
  return rows.filter(r => r.some(x => x.trim() !== ""));
}
const HEAD = {
  name: ["name", "card", "card name"],
  code: ["set code", "set", "edition code", "setcode", "code"],
  setname: ["edition", "set name", "edition name"],
  num: ["collector number", "number", "card number", "collector no", "no"],
  fin: ["finish", "foil", "printing"],
  cond: ["condition"],
  qty: ["quantity", "count", "qty", "amount"],
  sid: ["scryfall id", "scryfall_id"],
  tag: ["tag", "tags"],
};
const CONDMAP = {
  nm: "Near Mint",
  m: "Near Mint",
  mint: "Near Mint",
  "near mint": "Near Mint",
  lp: "Lightly Played",
  sp: "Lightly Played",
  "lightly played": "Lightly Played",
  "slightly played": "Lightly Played",
  "good (lightly played)": "Lightly Played",
  mp: "Moderately Played",
  "moderately played": "Moderately Played",
  played: "Moderately Played",
  hp: "Heavily Played",
  "heavily played": "Heavily Played",
  poor: "Heavily Played",
  dmg: "Damaged",
  d: "Damaged",
  damaged: "Damaged",
};
function rowsToWants(rows) {
  const h = rows[0].map(x => x.trim().toLowerCase()),
    col = {};
  for (const k in HEAD) {
    const i = h.findIndex(x => HEAD[k].includes(x));
    if (i >= 0) col[k] = i;
  }
  if (col.name == null && col.sid == null)
    throw new Error(
      "Couldn't find a Name column. Use the template (CSV template button) or a Manabox, Moxfield, Archidekt or Deckbox export."
    );
  if (
    col.code != null &&
    col.setname == null &&
    h[col.code] === "set" &&
    rows.slice(1, 6).some(r => (r[col.code] || "").trim().length > 5)
  ) {
    col.setname = col.code;
    delete col.code;
  }
  return rows
    .slice(1)
    .map(r => {
      const g = k => (col[k] == null ? "" : (r[col[k]] || "").trim()),
        f = g("fin").toLowerCase();
      const code = g("code").toLowerCase();
      return {
        name: g("name"),
        code: /^[a-z0-9]{2,6}$/.test(code) ? code : "",
        num: g("num"),
        sid: /^[0-9a-f-]{36}$/i.test(g("sid")) ? g("sid").toLowerCase() : "",
        fin: /etched/.test(f) ? "etched" : /^(foil|true|yes|y|1|f)$/.test(f) ? "foil" : "nonfoil",
        tags: clean(g("tag")),
        cond: CONDMAP[g("cond").toLowerCase()] || "Near Mint",
        qty: Math.max(1, parseInt(g("qty")) || 1),
      };
    })
    .filter(w => w.name || w.sid);
}
async function importCSV(file) {
  const b = $("impCsv");
  b.disabled = true;
  try {
    if (file.size > 2e6) throw new Error("That file is too big for an import (2 MB max).");
    const wants = rowsToWants(parseCSV(await file.text()));
    if (!wants.length) throw new Error("No cards found in that file.");
    if (wants.length > 1500) throw new Error("That's over 1,500 rows. Split it into smaller files.");
    await loadFx();
    const ident = w =>
      w.sid
        ? { id: w.sid }
        : w.code && w.num
          ? { set: w.code, collector_number: w.num }
          : w.code
            ? { name: w.name.split(" // ")[0], set: w.code }
            : { name: w.name.split(" // ")[0] };
    const keyOf = i => JSON.stringify(i),
      uniq = [...new Map(wants.map(w => [keyOf(ident(w)), ident(w)])).values()];
    b.textContent = "Importing…";
    const found = new Map(),
      miss = new Set();
    for (let i = 0; i < uniq.length; i += 75) {
      const part = uniq.slice(i, i + 75);
      b.textContent = `Importing ${Math.min(i + 75, uniq.length)}/${uniq.length}…`;
      const j = await api("/cards/collection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifiers: part }),
      });
      const cards = j.data.map(slim);
      for (const id of part) {
        const k = keyOf(id);
        const c = cards.find(c =>
          id.id
            ? c.id === id.id
            : id.collector_number
              ? c.code === id.set && c.num === id.collector_number
              : c.name.toLowerCase().split(" // ")[0] === id.name.toLowerCase() && (!id.set || c.code === id.set)
        );
        if (c) found.set(k, c);
        else miss.add(k);
      }
    }
    let added = 0,
      cards = 0;
    const bad = [];
    for (const w of wants) {
      const c = found.get(keyOf(ident(w)));
      if (!c) {
        bad.push(w.name || w.sid);
        continue;
      }
      const fin = c.finishes.includes(w.fin) ? w.fin : c.finishes.includes("nonfoil") ? "nonfoil" : c.finishes[0];
      const id = uid();
      S.items.push({
        id,
        added: Date.now() - added,
        card: c,
        finish: fin,
        cond: w.cond,
        qty: w.qty,
        tags: w.tags,
        base: { ...c.prices },
      });
      queue(id, "put");
      added++;
      cards += w.qty;
    }
    dedupe();
    S.updated = Date.now();
    changed();
    flag("csv");
    toast(
      `Imported ${cards} card${cards === 1 ? "" : "s"}${bad.length ? `. Couldn't find ${bad.length}: ${[...new Set(bad)].slice(0, 3).join(", ")}${bad.length > 3 ? "…" : ""}` : ""}`
    );
  } catch (e) {
    toast(e.message || "Import failed. Check your connection and try again.");
  } finally {
    b.disabled = false;
    b.textContent = "Import CSV";
  }
}
$("impCsv").onclick = () => $("csvFile").click();
$("csvFile").onchange = e => {
  const f = e.target.files[0];
  e.target.value = "";
  if (f) importCSV(f);
};
$("tmpl").onclick = () =>
  download(
    "spellbinder-template.csv",
    [
      "Name,Set,Number,Quantity,Finish,Condition",
      "Serra Angel,fdn,147,2,Nonfoil,Near Mint",
      "Lightning Bolt,2xm,,1,Foil,Lightly Played",
      "Sol Ring,,,1,,",
    ].join("\r\n"),
    "text/csv"
  );
$("export").onclick = () =>
  download("spellbinder-backup.json", JSON.stringify({ ...S, pending: {} }), "application/json");
$("csv").onclick = () => {
  const q = v => {
    let s = String(v ?? "");
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  };
  download(
    "spellbinder.csv",
    [
      ["Name", "Set", "Number", "Finish", "Condition", "Quantity", "Value GBP", "Gain GBP"],
      ...own().map(i => [
        i.card.name,
        i.card.set,
        i.card.num,
        i.finish,
        i.cond,
        i.qty,
        calc(i).value?.toFixed(2),
        calc(i).gain?.toFixed(2),
      ]),
    ]
      .map(r => r.map(q).join(","))
      .join("\r\n"),
    "text/csv"
  );
};
$("importBtn").onclick = () => $("file").click();
$("file").onchange = async e => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (
      !Array.isArray(d.items) ||
      !d.items.every(
        i =>
          i.id &&
          i.card?.id &&
          typeof i.card.name === "string" &&
          i.card.prices &&
          Array.isArray(i.card.colors) &&
          Array.isArray(i.card.finishes) &&
          i.finish in SUF &&
          i.qty > 0
      )
    )
      throw 0;
    const have = new Set(S.items.map(i => i.id)),
      add = d.items.filter(i => !have.has(i.id));
    S.items.push(...add);
    add.forEach(i => queue(i.id, "put"));
    const days = new Set(S.history.map(h => h.d));
    S.history = [...S.history, ...(d.history || []).filter(h => !days.has(h.d))].sort((a, b) => a.d.localeCompare(b.d));
    changed();
    toast(`Restored ${add.length} entries`);
  } catch (x) {
    toast("That file isn't a Spellbinder backup.");
  }
};
