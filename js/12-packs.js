/* Pack log.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* ---------- Pack log ---------- */
let PK = { list: [], friends: [], loaded: false },
  PN = null, // the pack being logged
  PKV = null, // the id of the pack being looked at
  pkY = 0; // how far down the list you were when you opened it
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
const pkCard = c => own().find(i => i.card.id === c.id && i.finish === c.finish) || own().find(i => i.card.id === c.id);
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
  if (db && user) ok(await db.from("games").upsert({ user_id: user.id, id: row.id, data: row }));
  PK.list = PK.list.filter(x => x.id !== row.id).concat(row);
  if (!db || !user) lsSet(PKEY, JSON.stringify(PK.list));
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
  const seen = PKV && PK.list.find(p => p.id === PKV);
  $("pkTitle").textContent = PN ? "Log a pack" : seen ? seen.setName || seen.code.toUpperCase() || "Pack" : "Packs";
  $("pkBack").hidden = !PN && !seen;
  $("pkBack").onclick = async () => {
    const y = PKV ? pkY : 0;
    PN = PKV = null;
    await drawPacks();
    v.scrollTop = y;
  };
  if (PN) return drawPackForm();
  if (seen) return drawPackCards(seen);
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
              return `<div class="pkrow" data-pk="${esc(p.id)}"><span class="sym">${x && safeIcon(x.icon) ? `<img src="${esc(x.icon)}" alt="">` : "📦"}</span><div><button type="button" class="pkopen" data-pko="${esc(p.id)}">${esc(p.setName || p.code.toUpperCase() || "Pack")}</button> <span class="meta">${esc(p.type)} · ${esc(p.date)} · ${p.cards.reduce((a, c) => a + c.n, 0)} cards</span><div class="meta">Paid ${gbp(p.paid)} · worth ${gbp(val)} now · <b class="${val - p.paid >= 0 ? "up" : "down"}">${signedG(val - p.paid)}</b></div></div>
        <button type="button" data-pkdel="${esc(p.id)}">Delete</button><div class="thumbs">${top
          .slice(0, 8)
          .map(c =>
            c.img
              ? `<img src="${esc(c.img)}" alt="${esc(c.name)}" title="${esc(c.name)} · ${gbp(pcVal(c) / c.n)}" loading="lazy">`
              : ""
          )
          .join(
            ""
          )}<span class="pkmore">${top.length > 8 ? `+${top.length - 8} more · ` : ""}See the cards ›</span></div></div>`;
            })
            .join("")
        : '<p class="meta">No packs logged yet.</p>'
    }</div>
    ${sorted.length ? '<p class="meta">Deleting a pack only removes it from this log. The cards stay in your collection.</p>' : ""}`;
  $("pkNew").onclick = () => {
    PN = {
      code: "",
      setName: "",
      type: "Play booster",
      paid: "",
      cards: [],
      q: "",
      list: [],
      loading: false,
      foil: false,
    };
    drawPacks();
  };
}
/* One pack, laid out like the cards on the table: best first, each with today's price for the finish you pulled */
function drawPackCards(p) {
  const v = $("packView"),
    val = packVal(p, true),
    then = packVal(p, false),
    n = p.cards.reduce((a, c) => a + c.n, 0),
    foils = p.cards.reduce((a, c) => a + (c.finish === "nonfoil" ? 0 : c.n), 0),
    rows = p.cards
      .map((c, i) => ({ c, i, each: pcVal(c) / c.n, it: pkCard(c) }))
      .sort((a, b) => b.each - a.each || a.c.name.localeCompare(b.c.name));
  const tile = ({ c, i, each, it }) => {
    const pic = c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy">` : '<span class="ph"></span>',
      foil = c.finish !== "nonfoil",
      nm = esc(c.name.split(" // ")[0]);
    return `<div class="pkc${foil ? " foil" : ""}" data-key="${esc(c.id + c.finish)}">${it ? `<button type="button" class="pkcb" data-pkc="${i}">${pic}<b>${nm}</b></button>` : `<div class="pkcb">${pic}<b>${nm}</b></div>`}
      <div class="pkcv">${gbp(each)}${c.n > 1 ? ` <span class="meta">each, ×${c.n}</span>` : ""}</div>${Math.abs(each - c.v) >= 0.01 ? `<div class="meta">${gbp(c.v)} when logged</div>` : ""}${it ? "" : '<div class="meta">Not in your collection now</div>'}
      ${it && !foil && !otherFin(it.card.finishes, c.finish) ? "" : it && foil && !otherFin(it.card.finishes, c.finish) ? `<div class="meta">${FINNAME[c.finish]}</div>` : `<button type="button" class="pkfin" data-pkf="${i}" aria-pressed="${foil}" aria-label="Foil: ${nm}">${foil ? FINNAME[c.finish] : "Foil?"}</button>`}</div>`;
  };
  patch(
    v,
    `<div class="pksum"><p class="meta">${dots(`${esc(p.type)} · ${esc(longDate(p.date))} · ${n} card${n === 1 ? "" : "s"}${foils ? ` · ${foils} foil` : ""}`)}</p><div class="pknet ${val - p.paid >= 0 ? "up" : "down"}">${gbp(val)}</div><p class="meta">${dots(`${p.paid ? `You paid ${gbp(p.paid)} · <b class="${val - p.paid >= 0 ? "up" : "down"}">${signedG(val - p.paid)}</b>` : "Worth now"}${Math.abs(val - then) >= 0.01 ? ` · ${gbp(then)} when logged` : ""}`)}</p></div>
    <div class="pkcards">${rows.map(tile).join("")}</div>
    <p class="meta">Logged one as the wrong kind? Tap its Foil button to switch it, here and in your collection.</p>`
  );
}
/* Putting a logged card's finish right: the pack first, then the same copy in the collection (unless you've already changed it there) */
async function packFoil(p, i) {
  const row = structuredClone(p),
    c = row.cards[i],
    from = c.finish,
    card = pkCard(c)?.card || (await fetchCards([{ id: c.id }]))[0];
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
    dedupe();
    changed();
  }
  toast(`${c.name.split(" // ")[0]} is now ${to === "nonfoil" ? "regular" : to}`);
  if (PKV === row.id) drawPacks();
}
function packSets() {
  return (SETS || [])
    .filter(x => MAIN_SETS.has(x.type) && x.rel && x.rel <= today())
    .slice()
    .sort((a, b) => b.rel.localeCompare(a.rel))
    .slice(0, 250);
}
/* what tapping a card in the grid adds: the kind you've picked, or the only kind it comes in */
const tapFin = c =>
  PN.foil
    ? c.finishes.find(f => f === "foil") || c.finishes.find(f => f !== "nonfoil") || c.finishes[0]
    : c.finishes.includes("nonfoil")
      ? "nonfoil"
      : c.finishes[0];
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
      <div class="pkkind"><span class="meta" id="pkKindLab">Adding</span><div class="seg" role="group" aria-labelledby="pkKindLab"><button type="button" data-pkind="" aria-pressed="${!p.foil}">Regular</button><button type="button" data-pkind="1" aria-pressed="${p.foil}">✨ Foil</button></div></div>
      ${p.loading && !p.list.length ? '<p class="meta">Loading the set…</p>' : `<div class="pkres">${res.map(c => `<button type="button" data-pa="${esc(c.id)}" title="${esc(c.name)}">${c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<span>${esc(c.name)}</span><span class="meta">${p.foil && tapFin(c) === "nonfoil" ? "No foil · " : ""}${gbp(unit(c, tapFin(c))?.v)}</span></button>`).join("")}</div>`}`
        : '<p class="meta">Pick the set first, then add what you pulled.</p>'
    }
    ${p.cards.length ? `<div><h3 style="font:700 16px var(--disp);margin:6px 0">Pulled (${p.cards.reduce((a, c) => a + c.n, 0)})</h3>${p.cards.map((c, i) => `<div class="drow">${c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<span class="t"><b>${esc(c.name)}</b><span class="why">${dots(`${gbp(c.v)} each`)}</span></span><span class="qc">${c.fins.length > 1 ? `<button type="button" class="pkfin" data-pf="${i}" aria-pressed="${c.finish !== "nonfoil"}" aria-label="Foil: ${esc(c.name)}">${c.finish === "nonfoil" ? "Foil" : "✨ Foil"}</button>` : ""}<button type="button" data-pq="${i}" data-d="-1" aria-label="One fewer">−</button><span>${c.n}</span><button type="button" data-pq="${i}" data-d="1" aria-label="One more">+</button></span></div>`).join("")}</div>` : ""}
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
  v.querySelectorAll("[data-pkind]").forEach(
    b =>
      (b.onclick = () => {
        p.foil = !!b.dataset.pkind;
        const y = v.scrollTop;
        drawPackForm();
        v.scrollTop = y;
        v.querySelector(`[data-pkind="${p.foil ? 1 : ""}"]`).focus({ preventScroll: true });
      })
  );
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
    d = b.dataset,
    seen = PKV && PK.list.find(x => x.id === PKV);
  if (d.pko) {
    pkY = $("packView").scrollTop;
    PKV = d.pko;
    drawPacks();
    $("packView").scrollTop = 0;
    $("pkBack").focus({ preventScroll: true });
    return;
  }
  if (d.pkc && seen) {
    const its = seen.cards
      .slice()
      .sort((a, z) => pcVal(z) / z.n - pcVal(a) / a.n || a.name.localeCompare(z.name))
      .map(pkCard)
      .filter((x, i, l) => x && l.indexOf(x) === i);
    return openEdit(pkCard(seen.cards[+d.pkc]), its);
  }
  if (d.pkf && seen) {
    b.disabled = true;
    try {
      await packFoil(seen, +d.pkf);
    } catch (x) {
      toast(offline() ? needNet("Switching this card") : x.message || "Couldn't save that.");
    }
    b.disabled = false;
    return;
  }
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
    const fin = tapFin(c),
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
    const to = otherFin(c.fins, c.finish);
    if (to) refinish(p.cards, +d.pf, to, unit(c.card, to)?.v || 0);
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
    await storePack(row);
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
$("editDlg").addEventListener("close", () => {
  if ($("packDlg").open && PKV) drawPacks();
});
$("packDlg").addEventListener("close", () => {
  PN = PKV = null;
  queueBadges();
});
$("packBtn").onclick = () => {
  if ($("addDlg").open) $("addDlg").close();
  PN = PKV = null;
  $("packDlg").showModal();
  if (!SETS) loadSets();
  drawPacks();
};
