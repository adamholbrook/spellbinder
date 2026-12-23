/* Pack log.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* ---------- Pack log ---------- */
let PK = { list: [], friends: [], loaded: false },
  PN = null;
const PKEY = "spellbinder.packs";
const PTYPES = ["Play booster", "Collector booster", "Draft booster", "Set booster", "Jumpstart", "Other"];
function cleanPack(p) {
  if (!p || p.kind !== "pack" || !Array.isArray(p.cards)) return null;
  return {
    id: String(p.id || "").slice(0, 64),
    kind: "pack",
    date: /^\d{4}-\d{2}-\d{2}$/.test(p.date) ? p.date : today(),
    code: /^[a-z0-9]{1,8}$/.test(p.code) ? p.code : "",
    setName: String(p.setName || "").slice(0, 60),
    type: PTYPES.includes(p.type) ? p.type : "Other",
    paid: Math.max(0, Math.min(1000, +p.paid || 0)),
    cards: p.cards
      .slice(0, 60)
      .map(c => ({
        id: String(c.id || "").slice(0, 64),
        name: String(c.name || "").slice(0, 80),
        finish: ["foil", "etched"].includes(c.finish) ? c.finish : "nonfoil",
        n: Math.max(1, Math.min(20, parseInt(c.n) || 1)),
        img: safeImg(c.img) ? c.img : "",
        v: Math.max(0, +c.v || 0),
      }))
      .filter(c => c.name),
  };
}
async function loadPacks() {
  try {
    PK.list = await xLoad("pack:", PKEY, cleanPack);
  } catch (e) {
    PK.list = [];
  }
  PK.friends = [];
  if (db && user) {
    if (!FR.names[user.id]) await loadFriends().catch(() => {});
    for (const f of FR.in) {
      try {
        const rows = await all("games", "id,data", f, "id");
        PK.friends.push({
          id: f,
          packs: rows
            .filter(r => r.id.startsWith("pack:"))
            .map(r => cleanPack(r.data))
            .filter(Boolean),
        });
      } catch (e) {}
    }
  }
  PK.loaded = true;
}
const pcVal = c => {
  const it = own().find(i => i.card.id === c.id && i.finish === c.finish);
  const u = it && unit(it.card, c.finish)?.v;
  return (u != null ? u : c.v) * c.n;
};
const packVal = (p, live) => p.cards.reduce((a, c) => a + (live ? pcVal(c) : c.v * c.n), 0);
const signedG = v => (v >= 0 ? "+" : "−") + gbp(Math.abs(v));
function packStats(list, live) {
  const n = list.length,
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
async function drawPacks() {
  const v = $("packView");
  $("pkTitle").textContent = PN ? "Log a pack" : "Packs";
  $("pkBack").hidden = !PN;
  $("pkBack").onclick = () => {
    PN = null;
    drawPacks();
  };
  if (PN) return drawPackForm();
  if (!PK.loaded) {
    v.innerHTML = '<p class="meta">Loading your packs…</p>';
    await loadPacks();
  }
  const me = packStats(PK.list, true),
    sorted = PK.list.slice().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const stat = (who, st, live) =>
    `<div><div class="meta">${esc(who)}</div><div class="pknet ${st.net >= 0 ? "up" : "down"}">${st.n ? signedG(st.net) : "–"}</div><div class="meta">${st.n} pack${st.n === 1 ? "" : "s"} · paid ${gbp(st.paid)} · pulled ${gbp(st.val)}${live ? "" : " (at opening)"}</div>${st.best ? `<div class="meta">Best pull: ${esc(st.best.name)} (${gbp(st.best.v)})</div>` : ""}</div>`;
  v.innerHTML = `<div class="row" style="justify-content:space-between;flex-wrap:wrap;margin-bottom:8px"><p class="meta" style="margin:0">Log what you paid and pulled. It adds the cards to your collection and keeps score of whether your packs pay for themselves.</p><button type="button" class="primary" id="pkNew">📦 Log a pack</button></div>
    <div class="gstats">${stat("You", me, true)}${PK.friends
      .filter(f => f.packs.length)
      .map(f => stat(FR.names[f.id] || "Your friend", packStats(f.packs, false), false))
      .join("")}</div>
    ${D.err === "setup" || G.err === "setup" ? '<p class="meta">Saving packs to your account needs games.sql.</p>' : ""}
    <div class="pklist">${
      sorted.length
        ? sorted
            .map(p => {
              const val = packVal(p, true),
                x = SETS && SETS.find(z => z.code === p.code),
                top = p.cards.slice().sort((a, b) => pcVal(b) / b.n - pcVal(a) / a.n);
              return `<div class="pkrow"><span class="sym">${x && safeIcon(x.icon) ? `<img src="${esc(x.icon)}" alt="">` : "📦"}</span><div><b>${esc(p.setName || p.code.toUpperCase())}</b> <span class="meta">${esc(p.type)} · ${esc(p.date)} · ${p.cards.reduce((a, c) => a + c.n, 0)} cards</span><div class="meta">Paid ${gbp(p.paid)} · worth ${gbp(val)} now · <b class="${val - p.paid >= 0 ? "up" : "down"}">${signedG(val - p.paid)}</b></div></div>
        <button type="button" data-pkdel="${esc(p.id)}">Delete</button><div class="thumbs">${top
          .slice(0, 8)
          .map(c =>
            c.img
              ? `<img src="${esc(c.img)}" alt="${esc(c.name)}" title="${esc(c.name)} · ${gbp(pcVal(c) / c.n)}" loading="lazy">`
              : ""
          )
          .join("")}</div></div>`;
            })
            .join("")
        : '<p class="meta">No packs logged yet.</p>'
    }</div>
    ${sorted.length ? '<p class="meta">Deleting a pack only removes it from this log. The cards stay in your collection.</p>' : ""}`;
  $("pkNew").onclick = () => {
    PN = { code: "", setName: "", type: "Play booster", paid: "", cards: [], q: "", list: [], loading: false };
    drawPacks();
  };
}
function packSets() {
  return (SETS || [])
    .filter(x => MAIN_SETS.has(x.type) && x.rel && x.rel <= today())
    .slice()
    .sort((a, b) => b.rel.localeCompare(a.rel))
    .slice(0, 250);
}
let pfBusy = false;
function drawPackForm() {
  if (pfBusy) return;
  pfBusy = true;
  try {
    drawPackForm_();
  } finally {
    pfBusy = false;
  }
}
function drawPackForm_() {
  const v = $("packView"),
    p = PN,
    tot = p.cards.reduce((a, c) => a + c.v * c.n, 0),
    paid = +p.paid || 0;
  if (!SETS)
    loadSets()?.then(() => {
      if (PN === p) drawPackForm();
    });
  const q = p.q.toLowerCase(),
    res = p.list.filter(c => !q || c.name.toLowerCase().includes(q)).slice(0, q ? 60 : 36);
  v.innerHTML = `<div class="pkform"><div class="top"><label>Set<input id="pkSet" list="pkSets" placeholder="Start typing the set name" value="${esc(p.setName)}" autocomplete="off"></label>
      <label>Pack type<select id="pkType">${PTYPES.map(t => `<option${t === p.type ? " selected" : ""}>${t}</option>`).join("")}</select></label><label>You paid (£)<input id="pkPaid" type="number" min="0" step="0.01" inputmode="decimal" value="${esc(String(p.paid))}" placeholder="e.g. 4.50"></label></div>
    <datalist id="pkSets">${packSets()
      .map(x => `<option value="${esc(x.name)}">`)
      .join("")}</datalist>
    ${
      p.code
        ? `<label>What did you pull? Tap a card to add it.<input id="pkQ" type="search" placeholder="Filter ${esc(p.setName)} cards" value="${esc(p.q)}" autocomplete="off"></label>
      ${p.loading && !p.list.length ? '<p class="meta">Loading the set…</p>' : `<div class="pkres">${res.map(c => `<button type="button" data-pa="${esc(c.id)}" title="${esc(c.name)}">${c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<span>${esc(c.name)}</span><span class="meta">${gbp(unit(c, c.finishes.includes("nonfoil") ? "nonfoil" : c.finishes[0])?.v)}</span></button>`).join("")}</div>`}`
        : '<p class="meta">Pick the set first, then add what you pulled.</p>'
    }
    ${p.cards.length ? `<div><h3 style="font:700 16px var(--disp);margin:6px 0">Pulled (${p.cards.reduce((a, c) => a + c.n, 0)})</h3>${p.cards.map((c, i) => `<div class="drow">${c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<span class="t"><b>${esc(c.name)}</b><span class="why">${dots(`${gbp(c.v)} each`)}</span></span><span class="qc">${c.fins.length > 1 ? `<button type="button" class="pkfin" data-pf="${i}" aria-pressed="${c.finish !== "nonfoil"}">Foil</button>` : ""}<button type="button" data-pq="${i}" data-d="-1" aria-label="One fewer">−</button><span>${c.n}</span><button type="button" data-pq="${i}" data-d="1" aria-label="One more">+</button></span></div>`).join("")}</div>` : ""}
    <div class="row" style="justify-content:space-between;flex-wrap:wrap;align-items:center"><div><div class="meta">Pulled ${gbp(tot)}${paid ? ` · paid ${gbp(paid)}` : ""}</div>${paid && p.cards.length ? `<div class="pknet ${tot - paid >= 0 ? "up" : "down"}">${signedG(tot - paid)} ${tot - paid >= 0 ? "– it paid for itself!" : ""}</div>` : ""}</div>
      <span class="row"><button type="button" id="pkCancel">Cancel</button><button type="button" class="primary" id="pkSave"${p.code && p.cards.length ? "" : " disabled"}>Save pack &amp; add cards</button></span></div></div>`;
  $("pkSet").onchange = $("pkSet").oninput = e => {
    const x = packSets().find(z => z.name.toLowerCase() === e.target.value.trim().toLowerCase());
    p.setName = e.target.value;
    if (x && x.code !== p.code) {
      p.code = x.code;
      p.setName = x.name;
      p.list = [];
      p.q = "";
      p.loading = true;
      drawPackForm();
      fetchSet(x.code, acc => {
        if (PN === p && p.code === x.code) {
          p.list = acc;
          if (!$("pkQ") || document.activeElement !== $("pkQ")) drawPackForm();
        }
      })
        .then(acc => {
          if (PN === p && p.code === x.code) {
            p.list = acc;
            p.loading = false;
            drawPackForm();
          }
        })
        .catch(() => {
          if (PN === p) {
            p.loading = false;
            toast(offline() ? needNet("Loading a set") : "Couldn't load that set from Scryfall.");
            drawPackForm();
          }
        });
    }
  };
  $("pkType").onchange = e => (p.type = e.target.value);
  $("pkPaid").oninput = e => {
    p.paid = e.target.value;
  };
  $("pkPaid").onchange = () => drawPackForm();
  const qi = $("pkQ");
  if (qi)
    qi.oninput = () => {
      const pos = qi.selectionStart;
      p.q = qi.value;
      drawPackForm();
      const z = $("pkQ");
      z.focus();
      z.setSelectionRange(pos, pos);
    };
  $("pkCancel").onclick = () => {
    PN = null;
    drawPacks();
  };
  $("pkSave").onclick = savePack;
}
$("packView").addEventListener("click", async e => {
  const b = e.target.closest("button");
  if (!b) return;
  const p = PN,
    d = b.dataset;
  if (d.pkdel) {
    if (b.dataset.arm !== "1") {
      b.dataset.arm = "1";
      b.textContent = "Tap again";
      setTimeout(() => {
        b.dataset.arm = "";
        b.textContent = "Delete";
      }, 3000);
      return;
    }
    try {
      if (!db || !user) {
        PK.list = PK.list.filter(x => x.id !== d.pkdel);
        lsSet(PKEY, JSON.stringify(PK.list));
      } else {
        ok(await db.from("games").delete().eq("user_id", user.id).eq("id", d.pkdel));
        PK.list = PK.list.filter(x => x.id !== d.pkdel);
      }
      toast("Pack removed from the log");
      drawPacks();
    } catch (x) {
      toast(x.message || "Couldn't delete.");
    }
    return;
  }
  if (!p) return;
  if (d.pa) {
    const c = p.list.find(x => x.id === d.pa);
    if (!c) return;
    const fin = c.finishes.includes("nonfoil") ? "nonfoil" : c.finishes[0],
      ex = p.cards.find(x => x.id === c.id && x.finish === fin);
    if (ex) ex.n++;
    else
      p.cards.push({
        id: c.id,
        name: c.name,
        img: c.img,
        finish: fin,
        fins: c.finishes,
        n: 1,
        v: unit(c, fin)?.v || 0,
        card: c,
      });
    const y = $("packView").scrollTop;
    drawPackForm();
    $("packView").scrollTop = y;
  } else if (d.pq) {
    const c = p.cards[+d.pq];
    c.n += +d.d;
    if (c.n <= 0) p.cards.splice(+d.pq, 1);
    const y = $("packView").scrollTop;
    drawPackForm();
    $("packView").scrollTop = y;
  } else if (d.pf) {
    const c = p.cards[+d.pf];
    c.finish = c.finish === "nonfoil" ? c.fins.find(f => f !== "nonfoil") || "foil" : "nonfoil";
    c.v = unit(c.card, c.finish)?.v || 0;
    const y = $("packView").scrollTop;
    drawPackForm();
    $("packView").scrollTop = y;
  }
});
async function savePack() {
  const p = PN;
  if (!p || !p.code || !p.cards.length) return;
  const b = $("pkSave");
  b.disabled = true;
  const row = cleanPack({
    id: "pack:" + uid(),
    kind: "pack",
    date: today(),
    code: p.code,
    setName: p.setName,
    type: p.type,
    paid: +p.paid || 0,
    cards: p.cards,
  });
  try {
    if (!db || !user) {
      PK.list = PK.list.concat(row);
      lsSet(PKEY, JSON.stringify(PK.list));
    } else {
      ok(await db.from("games").upsert({ user_id: user.id, id: row.id, data: row }));
      PK.list = PK.list.concat(row);
    }
  } catch (x) {
    b.disabled = false;
    toast(x.message || "Couldn't save the pack.");
    return;
  }
  for (const c of p.cards) {
    const it = {
      id: uid(),
      added: Date.now(),
      card: c.card,
      finish: c.finish,
      cond: "Near Mint",
      qty: c.n,
      tags: [],
      base: { ...c.card.prices },
    };
    S.items.push(it);
    queue(it.id, "put");
  }
  if (row.paid >= 20 && !flags().big) flag("big");
  dedupe();
  changed();
  PN = null;
  const net = packVal(row, false) - row.paid;
  toast(
    `Added ${row.cards.reduce((a, c) => a + c.n, 0)} cards${row.paid ? ` · ${net >= 0 ? "paid for itself" : "down " + gbp(-net)}` : ""}`
  );
  pop("Pack logged");
  drawPacks();
}
$("packDlg").addEventListener("close", () => {
  PN = null;
  queueBadges();
});
$("packBtn").onclick = () => {
  if ($("addDlg").open) $("addDlg").close();
  PN = null;
  $("packDlg").showModal();
  if (!SETS) loadSets();
  drawPacks();
};
