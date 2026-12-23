/* Pre-made decks: add a whole boxed deck, and take it back out again.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* ---------- Pre-made decks: add a whole boxed deck, and take it back out again ---------- */
let PRE = { idx: null, idxErr: "", added: [], loaded: false },
  PV = null;
const PREKEY = "spellbinder.precons";
function cleanBatch(b) {
  if (!b || b.kind !== "precon" || !Array.isArray(b.cards)) return null;
  return {
    id: String(b.id || "").slice(0, 64),
    kind: "precon",
    name: String(b.name || "Pre-made deck").slice(0, 60),
    src: String(b.src || "").slice(0, 90),
    date: /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : today(),
    deck: String(b.deck || "").slice(0, 64),
    cards: b.cards
      .slice(0, 400)
      .map(c => ({
        cid: String(c.cid || "").slice(0, 64),
        name: String(c.name || "").slice(0, 80),
        finish: ["foil", "etched"].includes(c.finish) ? c.finish : "nonfoil",
        n: Math.max(1, Math.min(99, parseInt(c.n) || 1)),
      }))
      .filter(c => c.cid),
  };
}
async function loadPre() {
  if (PRE.idxErr === "off" && !offline()) {
    PRE.idx = null; // signal's back: try again
    PRE.idxErr = "";
  }
  if (PRE.idx === null && !PRE.idxErr) {
    try {
      const r = await fetch("precons/index.json", { cache: "no-cache" });
      if (!r.ok) throw 0;
      const j = await r.json();
      PRE.idx = Array.isArray(j) ? j.filter(x => x && typeof x.id === "string" && /^[a-z0-9-]{1,90}$/.test(x.id)) : [];
    } catch (e) {
      PRE.idx = [];
      PRE.idxErr = offline() ? "off" : "none";
    }
  }
  if (!PRE.loaded) {
    try {
      PRE.added = await loadBatches();
    } catch (e) {
      PRE.added = [];
    }
    PRE.loaded = true;
  }
}
/* Big decks (a 387-card Starter Collection) don't fit in one database row, so the card list is split across
   a main row ("precon:ID") and part rows ("precon:ID~2", "~3"…), each well under the 16 KB row limit. */
const PART = 100;
async function loadBatches() {
  if (!db || !user) {
    try {
      return (JSON.parse(lsGet(PREKEY) || "[]") || []).map(cleanBatch).filter(Boolean);
    } catch (e) {
      return [];
    }
  }
  const rows = (await all("games", "id,data", user.id, "id")).filter(r => r.id.startsWith("precon:")),
    parts = {};
  for (const r of rows)
    if (r.data && r.data.kind === "precon-part" && Array.isArray(r.data.cards))
      (parts[r.data.of] = parts[r.data.of] || []).push(r.data);
  return rows
    .filter(r => r.data && r.data.kind === "precon")
    .map(r => {
      const d = { ...r.data, cards: [...(r.data.cards || [])] };
      for (const p of (parts[d.id] || []).sort((a, b) => a.k - b.k)) d.cards.push(...p.cards);
      return cleanBatch(d);
    })
    .filter(Boolean);
}
async function savePreBatch(b) {
  if (!db || !user) {
    PRE.added = PRE.added.filter(x => x.id !== b.id).concat(b);
    lsSet(PREKEY, JSON.stringify(PRE.added));
    return;
  }
  const slimC = c => ({ cid: c.cid, finish: c.finish, n: c.n }),
    chunks = [];
  for (let i = 0; i < b.cards.length; i += PART) chunks.push(b.cards.slice(i, i + PART).map(slimC));
  const rows = [{ user_id: user.id, id: b.id, data: { ...b, cards: chunks[0] || [], parts: chunks.length } }].concat(
    chunks.slice(1).map((c, k) => ({
      user_id: user.id,
      id: `${b.id}~${k + 2}`,
      data: { kind: "precon-part", of: b.id, k: k + 2, cards: c },
    }))
  );
  ok(await db.from("games").upsert(rows));
  PRE.added = PRE.added.filter(x => x.id !== b.id).concat(b);
}
async function delPreBatch(id) {
  if (!db || !user) {
    PRE.added = PRE.added.filter(x => x.id !== id);
    lsSet(PREKEY, JSON.stringify(PRE.added));
    return;
  }
  ok(await db.from("games").delete().eq("user_id", user.id).eq("id", id));
  ok(
    await db
      .from("games")
      .delete()
      .eq("user_id", user.id)
      .like("id", id.replace(/[%_\\]/g, "\\$&") + "~%")
  );
  PRE.added = PRE.added.filter(x => x.id !== id);
}
async function drawPre() {
  const v = $("preView");
  $("prTitle").textContent = PV ? "Add a pre-made deck" : "Pre-made decks";
  $("pvBack").hidden = !PV;
  if (PV) return drawPreview();
  if (!PRE.loaded || PRE.idx === null) {
    v.innerHTML = '<p class="meta">Loading…</p>';
    await loadPre();
  }
  const q = (PV === null && $("prQ") ? $("prQ").value : PRE.q || "").trim().toLowerCase(),
    words = q.split(/\s+/).filter(Boolean);
  const hay = x =>
      (
        x.name +
        " " +
        x.type +
        " " +
        x.code +
        " " +
        (x.face || "") +
        " " +
        (((SETS && SETS.find(z => z.code === x.code)) || {}).name || "")
      ).toLowerCase(),
    hits = PRE.idx.filter(x => words.every(w => hay(x).includes(w))).slice(0, 60);
  v.innerHTML = `${
    PRE.added.length
      ? `<h3 style="font:700 16px var(--disp);margin:0 0 6px">Added to your collection</h3><div class="prlist">${PRE.added
          .slice()
          .sort((a, b) => b.date.localeCompare(a.date))
          .map(
            b =>
              `<div class="prrow"><span><span><b>${esc(b.name)}</b><span class="meta">${b.cards.reduce((a, c) => a + c.n, 0)} cards · added ${esc(b.date)}</span></span></span><button type="button" data-prdel="${esc(b.id)}">Remove deck</button></div>`
          )
          .join(
            ""
          )}</div><p class="meta">Removing a deck takes back out exactly the cards it added, never below zero. Its tag and saved deck go too.</p>`
      : ""
  }
    <h3 style="font:700 16px var(--disp);margin:18px 0 6px">Find an official deck</h3>
    ${
      PRE.idx.length
        ? `<input id="prQ" type="search" placeholder="e.g. Warhammer, Final Fantasy, starter kit" value="${esc(PRE.q || "")}" autocomplete="off"><div class="prlist">${
            words.length
              ? hits.length
                ? hits
                    .map(x => {
                      const st = SETS && SETS.find(z => z.code === x.code);
                      return `<button type="button" class="prrow" data-pr="${esc(x.id)}"><span><span class="sym">${st && safeIcon(st.icon) ? `<img src="${esc(st.icon)}" alt="">` : "🎁"}</span><span><b>${esc(x.name)}</b><span class="meta">${x.face ? esc(String(x.face)) + " · " : ""}${esc(x.type || "Deck")} · ${esc((x.date || "").slice(0, 4))} · ${+x.n || 0} cards</span></span></span><span class="meta">Preview ›</span></button>`;
                    })
                    .join("")
                : '<p class="meta">No decks match that. Try fewer words, or paste the list below.</p>'
              : '<p class="meta">Type part of the deck or product name.</p>'
          }</div>`
        : `<p class="meta">${PRE.idxErr === "off" ? needNet("Browsing official decks") : "The official deck list isn't available on this site yet. You can still paste a decklist below."}</p>`
    }
    <h3 style="font:700 16px var(--disp);margin:22px 0 6px">Or paste a decklist</h3><p class="meta" style="margin-top:0">One card per line, like "1 Abaddon the Despoiler (40K) 2" or "4 Lightning Bolt". Lists copied from Moxfield, Archidekt, Arena or the Wizards site work.</p>
    <label>Deck name<input id="prName" maxlength="60" placeholder="e.g. The Ruinous Powers"></label><textarea id="prPaste" spellcheck="false" placeholder="1 Abaddon the Despoiler (40K) 2&#10;1 Sol Ring&#10;10 Mountain"></textarea><div class="row" style="margin-top:8px"><button type="button" class="primary" id="prGoPaste">Preview</button></div>`;
  const qi = $("prQ");
  if (qi)
    qi.oninput = () => {
      const p = qi.selectionStart;
      PRE.q = qi.value;
      drawPre().then(() => {
        const z = $("prQ");
        if (z) {
          z.focus();
          z.setSelectionRange(p, p);
        }
      });
    };
  $("prGoPaste").onclick = () => {
    const t = $("prPaste").value,
      nm = $("prName").value.trim();
    if (!t.trim()) return toast("Paste a decklist first.");
    previewPaste(t, nm || "Pasted deck");
  };
}
function parseList(t) {
  const out = [];
  let board = "m";
  for (let line of t.split(/\r?\n/)) {
    line = line.trim();
    if (!line || line.startsWith("//") || line.startsWith("#")) continue;
    if (/^(sideboard|maybeboard|tokens?)\b:?$/i.test(line)) {
      board = "s";
      continue;
    }
    if (/^(commander|deck|main ?deck|mainboard|companion|about|name .*)\b:?$/i.test(line)) {
      board = /^commander/i.test(line) ? "c" : "m";
      continue;
    }
    const m = line.match(/^(\d+)\s*x?\s+(.+?)\s*$/i) || [null, "1", line];
    let n = Math.min(99, parseInt(m[1]) || 1),
      rest = m[2],
      foil = /\*F\*|\*E\*|\(F\)/i.test(rest);
    rest = rest.replace(/\*[FE]\*|\(F\)|\*[^*]*\*/gi, "").trim();
    /* Archidekt: "1x Sol Ring (cmm) 400 [Ramp]" and "1x Rocco, Street Chef (mat) 44 [Commander{top}] ^Have,#37d67a^".
       Categories come in [square brackets] after a (set); the first one can say Commander / Sideboard / Maybeboard. */
    rest = rest.replace(/\s*\^[^^]*\^/g, "").trim();
    let cat = "";
    const brs = [...rest.matchAll(/\[([^\]]*)\]/g)];
    if (brs.length && (/\([A-Za-z0-9]{2,8}\)/.test(rest) || brs.some(b => !/^[A-Za-z0-9]{2,8}$/.test(b[1])))) {
      cat = brs[0][1];
      rest = rest.replace(/\s*\[[^\]]*\]/g, "").trim();
    }
    let cardBoard = board;
    if (/^commander/i.test(cat)) cardBoard = "c";
    else if (/^(sideboard|maybeboard|considering)/i.test(cat)) cardBoard = "s";
    let set = "",
      num = "";
    const sm = rest.match(/^(.*?)\s*[\(\[]([A-Za-z0-9]{2,8})[\)\]]\s*([A-Za-z0-9★†-]+)?\s*$/);
    if (sm) {
      rest = sm[1].trim();
      set = sm[2].toLowerCase();
      num = sm[3] || "";
    }
    if (rest.length < 2 || rest.length > 150) continue;
    out.push({ name: rest, set, num, n, foil, board: cardBoard });
  }
  return out;
}
async function lookupIdents(rows) {
  const key = r =>
    r.sid
      ? { id: r.sid }
      : r.set && r.num
        ? { set: r.set, collector_number: r.num }
        : r.set
          ? { name: r.name.split(" // ")[0], set: r.set }
          : { name: r.name.split(" // ")[0] };
  const uniq = [...new Map(rows.map(r => [JSON.stringify(key(r)), key(r)])).values()],
    found = new Map();
  for (let i = 0; i < uniq.length; i += 75) {
    const part = uniq.slice(i, i + 75);
    if (PV) (PV.status = `Looking up cards ${Math.min(i + 75, uniq.length)}/${uniq.length}…`), drawPreview();
    const j = await api("/cards/collection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifiers: part }),
      }),
      cs = (j.data || []).map(slim);
    for (const id of part) {
      const c = cs.find(c =>
        id.id
          ? c.id === id.id
          : id.collector_number
            ? c.code === id.set && c.num === id.collector_number
            : fname(c.name) === fname(id.name) && (!id.set || c.code === id.set)
      );
      if (c) found.set(JSON.stringify(id), c);
    }
  }
  return rows.map(r => ({ ...r, card: found.get(JSON.stringify(key(r))) || null }));
}
async function previewOfficial(id) {
  PV = { name: "", src: id, rows: [], status: "Loading the decklist…", side: false };
  drawPre();
  try {
    const r = await fetch("precons/" + id + ".json").catch(() => {
      throw new Error(offline() ? needNet("Loading a deck you haven't opened before") : "Couldn't load that deck.");
    });
    if (!r.ok) throw new Error("Couldn't load that deck.");
    const d = await r.json();
    PV.name = String(d.name || "Pre-made deck").slice(0, 60);
    const rows = (d.cards || [])
      .filter(x => Array.isArray(x) && /^[0-9a-f-]{36}$/i.test(x[0]))
      .map(x => ({
        sid: x[0],
        n: Math.max(1, Math.min(99, +x[1] || 1)),
        foil: !!x[2],
        board: ["c", "m", "s"].includes(x[3]) ? x[3] : "m",
        name: String(x[4] || ""),
      }));
    PV.rows = await lookupIdents(rows);
    PV.status = "";
    drawPreview();
  } catch (e) {
    if (PV) {
      PV.status = e.message || "Couldn't load that deck.";
      drawPreview();
    }
  }
}
async function previewPaste(t, name) {
  const rows = parseList(t);
  if (!rows.length) return toast("Couldn't read any cards from that list.");
  PV = { name, src: "paste", rows: [], status: "Looking up cards…", side: false };
  drawPre();
  try {
    PV.rows = await lookupIdents(rows);
    PV.status = "";
    drawPreview();
  } catch (e) {
    if (PV) {
      PV.status = e.message || "Couldn't reach Scryfall.";
      drawPreview();
    }
  }
}
const finFor = (c, foil) =>
  foil
    ? c.finishes.includes("foil")
      ? "foil"
      : c.finishes.includes("etched")
        ? "etched"
        : c.finishes[0]
    : c.finishes.includes("nonfoil")
      ? "nonfoil"
      : c.finishes[0];
function drawPreview() {
  const v = $("preView"),
    p = PV;
  if (!p) return;
  const use = p.rows.filter(r => r.card && (p.side || r.board !== "s")),
    miss = p.rows.filter(r => !r.card),
    side = p.rows.filter(r => r.board === "s" && r.card);
  const n = use.reduce((a, r) => a + r.n, 0),
    val = use.reduce((a, r) => a + (unit(r.card, finFor(r.card, r.foil))?.v || 0) * r.n, 0);
  const grp = (t, l) =>
    l.length
      ? `<div class="dsec"><h3>${t} <span class="meta">(${l.reduce((a, r) => a + r.n, 0)})</span></h3>${l.map(r => `<div class="drow"><img src="${esc(r.card.img || "")}" alt="" loading="lazy"><button type="button" class="t" data-pv="${esc(r.card.id)}"><b>${esc(r.card.name)}</b><span class="why">${dots(`${esc(r.card.set)} #${esc(r.card.num)}${r.foil ? " · foil" : ""} · ${gbp(unit(r.card, finFor(r.card, r.foil))?.v)}`)}</span></button><span class="qc"><span>×${r.n}</span></span></div>`).join("")}</div>`
      : "";
  v.innerHTML = `<div class="dhead"><input id="pvName" maxlength="60" value="${esc(p.name)}" aria-label="Deck name"></div>
    ${
      p.status
        ? `<p class="meta">${esc(p.status)}</p>`
        : `<p class="meta">${n} cards · worth ${gbp(val)} · added as Near Mint, tagged "${esc(p.name)}"${n <= 120 ? " and saved in Decks" : ""}.</p>
    ${side.length ? `<label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="pvSide" style="width:auto"${p.side ? " checked" : ""}> Also add the ${side.reduce((a, r) => a + r.n, 0)} sideboard / extra cards</label>` : ""}
    ${
      miss.length
        ? `<p class="meta">Couldn't find ${miss.length} card${miss.length === 1 ? "" : "s"} on Scryfall: ${esc(
            miss
              .slice(0, 5)
              .map(r => r.name)
              .join(", ")
          )}${miss.length > 5 ? "…" : ""}. They'll be skipped.</p>`
        : ""
    }
    <div class="row"><button type="button" class="primary" id="pvAdd"${n ? "" : " disabled"}>Add ${n} cards to my collection</button></div>
    ${grp(
      "Commander",
      use.filter(r => r.board === "c")
    )}${grp(
      "Creatures",
      use.filter(r => r.board !== "c" && /\bCreature\b/.test(r.card.type) && !/\bLand\b/.test(r.card.type))
    )}${grp(
      "Spells",
      use.filter(r => r.board !== "c" && !/\b(Creature|Land)\b/.test(r.card.type))
    )}${grp(
      "Lands",
      use.filter(r => r.board !== "c" && /\bLand\b/.test(r.card.type))
    )}`
    }`;
  $("pvBack").onclick = () => {
    PV = null;
    drawPre();
  };
  $("pvName").oninput = e => (p.name = e.target.value.trim().slice(0, 60) || "Pre-made deck");
  if ($("pvSide"))
    $("pvSide").onchange = e => {
      p.side = e.target.checked;
      drawPreview();
    };
  if ($("pvAdd")) $("pvAdd").onclick = () => addPrecon(use);
}
async function addPrecon(use) {
  const p = PV,
    b = $("pvAdd");
  if (!p || !use.length) return;
  b.disabled = true;
  const name = p.name || "Pre-made deck",
    tag = name.slice(0, 24);
  const agg = new Map();
  for (const r of use) {
    const fin = finFor(r.card, r.foil),
      k = r.card.id + "|" + fin,
      x = agg.get(k);
    if (x) x.n += r.n;
    else agg.set(k, { card: r.card, fin, n: r.n });
  }
  const batch = cleanBatch({
    id: "precon:" + uid(),
    kind: "precon",
    name,
    src: p.src,
    date: today(),
    cards: [...agg.values()].map(x => ({ cid: x.card.id, name: x.card.name, finish: x.fin, n: x.n })),
  });
  /* also save it as a deck: basics go in the land counts, everything else as cards */
  const BAS = { Plains: "W", Island: "U", Swamp: "B", Mountain: "R", Forest: "G" },
    lands = { W: 0, U: 0, B: 0, R: 0, G: 0 },
    dc = new Map(),
    cols = new Set();
  for (const x of agg.values()) {
    const bn = x.card.name;
    if (BAS[bn] && /\bBasic\b/.test(x.card.type)) {
      lands[BAS[bn]] += x.n;
      continue;
    }
    x.card.colors.forEach(c => cols.add(c));
    const e = dc.get(fname(bn));
    if (e) e.n += x.n;
    else dc.set(fname(bn), { name: bn, cid: x.card.id, n: x.n, why: "From the box" });
  }
  const total = [...agg.values()].reduce((a, x) => a + x.n, 0),
    deck = cleanDeck({
      box: true,
      id: "deck:" + uid(),
      kind: "deck",
      name,
      cols: "WUBRG".split("").filter(c => cols.has(c)),
      theme: "",
      size: total >= 90 ? 100 : total <= 45 ? 40 : 60,
      lands,
      cards: [...dc.values()],
    });
  batch.deck = deck.id;
  if (total > 120) batch.deck = "";
  try {
    await savePreBatch(batch);
    if (total <= 120)
      try {
        await saveDeck(deck);
      } catch (e) {}
  } catch (x) {
    b.disabled = false;
    toast(x.message || "Couldn't save. Check your connection.");
    return;
  }
  for (const x of agg.values()) {
    const ex = own().find(i => i.card.id === x.card.id && i.finish === x.fin && i.cond === "Near Mint");
    if (ex) {
      ex.qty += x.n;
      ex.tags = clean([...(ex.tags || []), tag].join(","));
      queue(ex.id, "put");
    } else {
      const it = {
        id: uid(),
        added: Date.now(),
        card: x.card,
        finish: x.fin,
        cond: "Near Mint",
        qty: x.n,
        tags: [tag],
        base: { ...x.card.prices },
      };
      S.items.push(it);
      queue(it.id, "put");
    }
  }
  changed();
  PV = null;
  toast(`Added ${total} cards from ${name}`);
  pop("Deck added");
  drawPre();
}
async function removePrecon(id) {
  const b = PRE.added.find(x => x.id === id);
  if (!b) return;
  const tag = b.name.slice(0, 24);
  let removed = 0;
  for (const c of b.cards) {
    let left = c.n;
    const its = own()
      .filter(i => i.card.id === c.cid && i.finish === c.finish)
      .sort((a, b) => (b.cond === "Near Mint") - (a.cond === "Near Mint"));
    for (const it of its) {
      if (left <= 0) break;
      const take = Math.min(it.qty, left);
      it.qty -= take;
      left -= take;
      removed += take;
      if (it.qty <= 0) {
        S.items = S.items.filter(i => i !== it);
        queue(it.id, "del");
      } else {
        it.tags = (it.tags || []).filter(t => t !== tag);
        queue(it.id, "put");
      }
    }
  }
  for (const it of own())
    if ((it.tags || []).includes(tag) && !PRE.added.some(x => x.id !== id && x.name.slice(0, 24) === tag)) {
      it.tags = it.tags.filter(t => t !== tag);
      queue(it.id, "put");
    }
  try {
    if (b.deck) {
      await delDeck(b.deck).catch(() => {});
    }
    await delPreBatch(id);
  } catch (x) {
    toast(x.message || "Couldn't remove the deck record.");
  }
  changed();
  toast(`Removed ${removed} card${removed === 1 ? "" : "s"} from ${b.name}`);
  drawPre();
}
$("preView").addEventListener("click", e => {
  const btn = e.target.closest("button");
  if (!btn) return;
  const d = btn.dataset;
  if (d.pr) previewOfficial(d.pr);
  else if (d.prdel) {
    if (btn.dataset.arm !== "1") {
      btn.dataset.arm = "1";
      btn.textContent = "Tap again to remove";
      setTimeout(() => {
        btn.dataset.arm = "";
        btn.textContent = "Remove deck";
      }, 3000);
      return;
    }
    btn.disabled = true;
    removePrecon(d.prdel);
  } else if (d.pv) {
    const r = PV && PV.rows.find(x => x.card && x.card.id === d.pv);
    if (r) {
      zf = [{ card: r.card, finish: finFor(r.card, r.foil) }];
      zi = 0;
      zWho = "";
      eBack = false;
      drawZoom();
      $("zoomDlg").showModal();
      fitZoom();
    }
  }
});
$("preBtn").onclick = () => {
  if ($("addDlg").open) $("addDlg").close();
  PV = null;
  $("preDlg").showModal();
  if (!SETS) loadSets();
  drawPre();
};
$("preDlg").addEventListener("close", () => {
  PV = null;
});
