/* Adding cards (search, printings) and the card popup with its full-size view.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* Add flow: name suggestions, then pick the exact printing */
/* Collector numbers, the way Collectr does it: "swamp 269" lists Swamps numbered 269, "269" alone every card with
   that number, and a set code narrows it to one ("dom 269"). A word counts as a number only if it's all digits
   (plus an optional letter or star, as in 12a or 269★), so card names never trip it. */
const CN = /^#?\d+[a-z★]?$/i;
async function numQuery(q) {
  const w = q.split(/\s+/),
    i = w.findIndex(t => CN.test(t));
  if (i < 0) return null;
  const cn = w[i].replace(/^#/, "").toLowerCase(),
    rest = w
      .filter((_, k) => k !== i)
      .map(t => t.replace(/["():!]/g, ""))
      .filter(Boolean);
  await loadSets();
  const codes = new Set((SETS || []).map(x => x.code.toLowerCase()));
  const set = rest.find(t => t.length >= 2 && t.length <= 5 && codes.has(t.toLowerCase())),
    name = rest.filter(t => t !== set);
  const parts = [`cn:"${cn}"`, "game:paper", set ? `e:${set.toLowerCase()}` : "", ...name].filter(Boolean);
  const said = [name.join(" "), set ? set.toUpperCase() : ""].filter(Boolean).join(" in ");
  return {
    path: "/cards/search?unique=prints&order=released&include_extras=true&q=" + encodeURIComponent(parts.join(" ")),
    empty: `No cards numbered ${cn}${said ? ` match "${said}"` : ""}. Check the number, or try just the name.`,
  };
}
/* Quick tap on search results: ☆ puts a printing on the wishlist, + adds a copy to the collection. Both buttons are on
   every tile and the mode decides which one shows. Opening the card still gives every option (foil, condition, tags). */
let qMode = lsGet("spellbinder.quickTap") === "wish" ? "wish" : "own";
const QADD = new Map(); /* copies quick-added since Add a card was opened, by printing: what − can take back */
const quickFin = c => (c.finishes.includes("nonfoil") ? "nonfoil" : c.finishes[0]);
const adder = c => {
  const n = QADD.get(c.id) || 0,
    nm = esc(`${c.name}, ${c.set} #${c.num}`);
  return `${n ? `<button type="button" data-qa="-1" aria-label="Take one back: ${nm}">−</button><b>${n}</b>` : ""}<button type="button" data-qa="1" aria-label="Add one to your collection: ${nm}">+</button>`;
};
/* What you already own, so you can tell before adding: this exact printing (with its finishes), and the card overall */
function ownedOfCard(c) {
  const all_ = own().filter(i => fname(i.card.name) === fname(c.name)),
    here = all_.filter(i => i.card.id === c.id),
    sum = l => l.reduce((a, i) => a + (+i.qty || 1), 0),
    sp = here.filter(i => i.finish !== "nonfoil");
  return {
    here: sum(here),
    foil: sum(sp),
    other: sum(all_) - sum(here),
    prints: new Set(all_.map(i => i.card.id)).size,
  };
}
const foilTxt = o =>
  !o.foil ? "" : o.foil === o.here ? (o.here > 1 ? " (all foil)" : " (foil)") : ` (${o.foil} foil)`;
const ownTile = c => {
  const o = ownedOfCard(c);
  return o.here ? `✓ You own ${o.here}${foilTxt(o)}` : "";
};
/* in the popup it follows the chosen finish: owning the nonfoil isn't owning the foil */
function drawOwn(c, fin) {
  const o = ownedOfCard(c),
    qty = f =>
      own()
        .filter(i => i.card.id === c.id && i.finish === f)
        .reduce((a, i) => a + (+i.qty || 1), 0),
    mine = qty(fin),
    rest = Object.keys(SUF)
      .filter(f => f !== fin && qty(f))
      .map(f => `${qty(f)} in ${f}`),
    w = wishes()
      .filter(i => fname(i.card.name) === fname(c.name))
      .reduce((a, i) => a + (+i.qty || 1), 0);
  if (o.other) rest.push(`${o.other} in ${o.prints - (o.here ? 1 : 0) > 1 ? "other printings" : "another printing"}`);
  const also = rest.join(" and "),
    t = mine
      ? `✓ You own ${mine} of this printing${c.finishes.length > 1 ? ` in ${fin}` : ""}${also ? `, plus ${also}` : ""}`
      : also
        ? `You don't own this ${o.here ? `in ${fin}` : "printing"}, but you have ${also}`
        : "You don't own this card yet";
  $("eOwn").textContent = t + (w ? ` · ★ ${w} on your wishlist` : "");
  $("eOwn").classList.toggle("has", mine > 0);
}
function syncOwned() {
  document.querySelectorAll("#prints [data-own]").forEach(x => (x.textContent = ownTile(results[x.dataset.own])));
  if (hintNow === "prints" && !$("qMode").hidden) hint("prints");
}
const HINT = {
  names: {
    wish: "Pick a name to see its printings, or tap ☆ to wishlist the cheapest one.",
    own: "Pick a name to see its printings, then tap + on the one you have.",
  },
  prints: {
    wish: "Choose your printing, or tap ☆ to add it to your wishlist.",
    own: "Tap + for each copy you have, or open a card for foil, condition and tags.",
  },
};
let hintNow = "";
function hint(k) {
  hintNow = k;
  /* one name's printings: say how many you have in all, as each tile only speaks for itself */
  const one = k === "prints" && results.length && new Set(results.map(c => fname(c.name))).size === 1,
    o = one && ownedOfCard(results[0]),
    n = o ? o.here + o.other : 0;
  $("status").textContent =
    (one
      ? n
        ? `You own ${n}${o.prints > 1 ? ` across ${o.prints} printings` : ""}. `
        : "You don't own this card yet. "
      : "") + HINT[k][qMode];
  $("qMode").hidden = false;
}
function setQuick(m) {
  qMode = m;
  $("addDlg").classList.toggle("qown", m === "own");
  document.querySelectorAll("[data-qm]").forEach(b => b.setAttribute("aria-pressed", b.dataset.qm === m));
  if (hintNow && !$("qMode").hidden) hint(hintNow);
}
$("qMode").onclick = e => {
  const b = e.target.closest("[data-qm]");
  if (!b) return;
  lsSet("spellbinder.quickTap", b.dataset.qm);
  setQuick(b.dataset.qm);
};
function quickAdd(c, d) {
  const fin = quickFin(c),
    same = i => i.card.id === c.id && i.finish === fin && i.cond === "Near Mint" && !i.example;
  if (d > 0) {
    addCopies(c, fin, 1);
    if (!S.updated) S.updated = Date.now();
  } else {
    const it = own().find(same);
    if (it && it.qty > 1) {
      it.qty--;
      queue(it.id, "put");
    } else if (it) {
      S.items = S.items.filter(i => i !== it);
      queue(it.id, "del");
    }
  }
  QADD.set(c.id, Math.max(0, (QADD.get(c.id) || 0) + d));
  const have = own()
    .filter(i => i.card.id === c.id && i.finish === fin)
    .reduce((a, i) => a + i.qty, 0);
  toast(
    `${d > 0 ? "Added" : "Took back"} ${c.name}${fin === "nonfoil" ? "" : ` (${fin})`} · you have ${have} of this printing`
  );
  changed();
}
let timer,
  seq = 0,
  nextPage = null,
  results = [];
$("q").oninput = () => {
  $("backSugg").hidden = true;
  $("prints").innerHTML = "";
  results = [];
  clearTimeout(timer);
  const q = $("q").value.trim(),
    my = ++seq;
  $("prints").innerHTML = "";
  $("more").hidden = true;
  $("qMode").hidden = true;
  results = [];
  if (q.length < 2 && !CN.test(q)) {
    $("sugg").innerHTML = "";
    $("status").textContent = "";
    return;
  }
  $("status").textContent = "Searching…";
  timer = setTimeout(async () => {
    try {
      const nq = await numQuery(q);
      if (my !== seq) return;
      if (nq) {
        $("sugg").innerHTML = "";
        loadPrints(nq.path, nq.empty);
        return;
      }
      const j = await api("/cards/autocomplete?q=" + encodeURIComponent(q));
      if (my !== seq) return;
      $("sugg").innerHTML = j.data
        .slice(0, 10)
        .map(
          n =>
            `<span class="sg"><button data-name="${esc(n)}">${esc(n)}${(o => (o ? ` <span class="meta">own ${o}</span>` : ""))(ownedOfCard({ name: n }).other)}</button>${starBtn({ name: n }, "name")}</span>`
        )
        .join("");
      if (j.data.length) hint("names");
      else $("status").textContent = "No card names match. Check the spelling.";
    } catch (e) {
      $("status").textContent = e.message || "Couldn't reach Scryfall.";
    }
  }, 350);
};
async function loadPrints(path, empty) {
  const my = ++seq;
  $("status").textContent = "Loading printings…";
  $("more").hidden = true;
  try {
    const j = await api(path);
    if (my !== seq) return;
    results.push(...j.data.map(slim));
    nextPage = j.has_more ? j.next_page.replace(API, "") : null;
    $("prints").innerHTML = results
      .map((c, i) => {
        const u = unit(c, c.finishes[0]);
        return `<div class="tw"><button class="card" data-i="${i}"><div class="art">${cardImg(c)}</div><div class="nm">${esc(c.set)}</div><div class="meta">#${esc(c.num)} · ${esc((c.released || "").slice(0, 4))}</div><span class="seeset" role="link" tabindex="0" data-sc="${esc(c.code)}" data-sn="${esc(c.set)}">See whole set ›</span><div class="kind">${esc(c.kind || "")}</div><div class="price">${gbp(u?.v)}</div><div class="owned" data-own="${i}">${ownTile(c)}</div></button>${starBtn(c)}<span class="qadd" data-qi="${i}">${adder(c)}</span></div>`;
      })
      .join("");
    if (results.length) hint("prints");
    else $("status").textContent = empty || "No paper printings found.";
    $("more").hidden = !nextPage;
  } catch (e) {
    $("status").textContent = e.message || "Couldn't reach Scryfall.";
  }
}
let lastSugg = "";
$("backSugg").onclick = () => {
  seq++;
  results = [];
  nextPage = null;
  $("prints").innerHTML = "";
  $("more").hidden = true;
  $("sugg").innerHTML = lastSugg;
  syncStars($("sugg"));
  $("backSugg").hidden = true;
  hint("names");
  $("sugg").querySelector("button")?.focus();
};
$("sugg").onclick = e => {
  const n = e.target.closest("[data-name]")?.dataset.name;
  if (!n) return;
  lastSugg = $("sugg").innerHTML;
  $("backSugg").hidden = false;
  results = [];
  $("sugg").innerHTML = "";
  loadPrints(
    "/cards/search?unique=prints&order=released&include_extras=true&q=" + encodeURIComponent(`!"${n}" game:paper`)
  );
};
$("more").onclick = () => loadPrints(nextPage);
/* Working through a pile, as in a deck: once a card is in, the search box is selected so the next name types straight over
   it, while the card and its + stay put for another copy. On a touch screen only if the keyboard was already up, and not
   when + was pressed from the keyboard, which would lose your place. */
let qHadFocus = false;
$("addDlg").addEventListener("click", () => (qHadFocus = document.activeElement === $("q")), true);
function nextCard() {
  if (!$("addDlg").open || (!qHadFocus && !matchMedia("(hover: hover)").matches)) return false;
  $("q").focus({ preventScroll: true });
  $("q").select();
  return true;
}
$("addDlg").addEventListener("click", e => {
  const b = e.target.closest("[data-star]");
  if (b && e.detail && b.getAttribute("aria-pressed") !== "true") nextCard(); // going on the wishlist, not coming off
});
$("prints").onclick = e => {
  const qa = e.target.closest("[data-qa]");
  if (qa) {
    const box = qa.closest(".qadd"),
      c = results[box.dataset.qi],
      d = +qa.dataset.qa;
    quickAdd(c, d);
    box.innerHTML = adder(c);
    if (d < 0 || !e.detail || !nextCard())
      (box.querySelector(`[data-qa="${d}"]`) || box.querySelector("button")).focus({ preventScroll: true });
    return;
  }
  const ss = e.target.closest("[data-sc]");
  if (ss) {
    e.stopPropagation();
    openSet(ss.dataset.sc, ss.dataset.sn);
    return;
  }
  const b = e.target.closest("[data-i]");
  if (b) openEdit({ card: results[b.dataset.i] });
};

/* Large card view: Scryfall serves the full-resolution PNG at the same path as the normal image */
const safeImg = u => typeof u === "string" && u.startsWith("https://cards.scryfall.io/");
const hiRes = u => u.replace("/normal/", "/png/").replace(/\.jpg(\?.*)?$/, ".png");
let cur = null,
  eBack = false,
  order = [];
function attachTilt(el) {
  if (el._tilt) return;
  el._tilt = true;
  el.classList.add("tilt");
  /* Touch: a small card in a scrolling dialog ignores fingers (they're for scrolling). The enlarged card (touch-action:none)
     follows the finger while it's down and settles back when it lifts, so it never sticks mid-tilt. */
  const drag = el.classList.contains("zwrap");
  let sx = 0,
    sy = 0;
  const settle = () => {
    el.classList.remove("tilting");
    el.style.transform = "";
  };
  el.addEventListener("pointerdown", e => {
    sx = e.clientX;
    sy = e.clientY;
    el._moved = false;
    if (drag && e.pointerType !== "mouse")
      try {
        el.setPointerCapture(e.pointerId);
      } catch (_) {}
  });
  el.addEventListener("pointerup", e => {
    if (e.pointerType === "mouse") return;
    settle();
    /* a still finger is a tap: say so directly, since browsers can skip the click after a drag */
    if (drag && !el._moved) {
      el._tapAt = Date.now();
      el.dispatchEvent(new CustomEvent("cardtap", { bubbles: true }));
    }
  });
  el.addEventListener("pointercancel", settle);
  el.addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse") {
      if (!drag || (!e.buttons && e.pressure === 0)) return;
      if (Math.hypot(e.clientX - sx, e.clientY - sy) > 8) el._moved = true;
    }
    const r = el.getBoundingClientRect(),
      px = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      py = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    el.style.setProperty("--px", px);
    el.style.setProperty("--py", py);
    el.classList.add("tilting");
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      el.style.transform = `perspective(900px) rotateX(${((0.5 - py) * 12).toFixed(2)}deg) rotateY(${((px - 0.5) * 12).toFixed(2)}deg)`;
  });
  el.addEventListener("pointerleave", e => {
    if (e.pointerType === "mouse") settle();
  });
}
function addFx(el, f = $("finish").value) {
  for (const c of ["glare", "rainbow"]) {
    const sp = document.createElement("span");
    sp.className = "fx " + c;
    el.append(sp);
  }
  el.classList.toggle("isfoil", f !== "nonfoil");
}
function drawEditArt() {
  const c = cur.card,
    src = eBack ? c.back : c.img,
    box = $("eArt");
  box.textContent = "";
  $("eFlip").hidden = !safeImg(c.back);
  const can = safeImg(src);
  box.classList.toggle("zoomable", can);
  if (can) {
    box.setAttribute("role", "button");
    box.tabIndex = 0;
    box.setAttribute("aria-label", "Enlarge " + c.name);
  } else {
    box.removeAttribute("role");
    box.removeAttribute("tabindex");
    box.removeAttribute("aria-label");
  }
  if (!can) {
    box.innerHTML = cardImg(c);
    $("eOpen").hidden = true;
    return;
  }
  const hi = hiRes(src),
    img = new Image();
  img.alt = c.name;
  img.src = hi;
  img.onerror = () => {
    img.onerror = null;
    img.src = src;
  };
  box.append(img);
  attachTilt(box);
  addFx(box);
  $("eOpen").hidden = false;
  $("eOpen").dataset.url = hi;
  $("eOpen").textContent = "Download image";
}
let eSeq = null; // opened from a deck: ‹ and › go through these cards instead of the collection
const canStep = () => (eSeq ? eSeq.length > 1 : !!cur?.id && order.length > 1);
function step(d) {
  if (eSeq) {
    const i = eSeq.indexOf(cur);
    if (i < 0 || !canStep()) return;
    openEdit(eSeq[(i + d + eSeq.length) % eSeq.length], eSeq);
    if ($("zoomDlg").open) drawZoom();
    return;
  }
  if (!cur?.id || order.length < 2) return;
  const i = order.indexOf(cur.id);
  if (i < 0) return;
  const it = S.items.find(x => x.id === order[(i + d + order.length) % order.length]);
  if (it) {
    openEdit(it);
    if ($("zoomDlg").open) drawZoom();
  }
}
$("ePrev").onclick = () => step(-1);
$("eNext").onclick = () => step(1);
$("eFlip").onclick = () => {
  eBack = !eBack;
  drawEditArt();
};
/* Fetch the image and save it as a file; if the browser won't allow that, open it in a new tab to save by hand */
$("eOpen").onclick = async () => {
  const btn = $("eOpen"),
    url = btn.dataset.url;
  if (!safeImg(url)) return;
  flag("download");
  const c = cur.card,
    name =
      (c.name + " " + c.code + " " + c.num + (eBack ? " back" : "")).replace(/[^\p{L}\p{N} ._-]/gu, "").trim() + ".png";
  if (offline()) return toast(needNet("Downloading a picture"));
  let msg = "Downloaded";
  try {
    const r = await fetch(url);
    if (!r.ok) throw 0;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await r.blob());
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  } catch (e) {
    window.open(url, "_blank", "noopener");
    msg = "Opened in a new tab: save it from there";
  }
  btn.textContent = msg;
  setTimeout(() => {
    btn.textContent = "Download image";
  }, 2500);
};
/* Click the card to see it as large as the screen allows */
let zf = null,
  zi = 0;
function drawZoom() {
  const it = zf ? zf[zi] : cur,
    c = it.card,
    src = eBack ? c.back : c.img,
    box = $("zImg");
  box.textContent = "";
  $("zTitle").textContent = zf && zWho ? `${c.name} · ${zWho}` : c.name;
  $("zSet").hidden = !c.code;
  $("zSet").textContent = c.code ? `See every card in ${c.set} ›` : "";
  $("zSet").dataset.code = c.code || "";
  $("zSet").dataset.sn = c.set || "";
  $("zWish").innerHTML = zf && zWho ? starBtn(c, "name", "zstar") : "";
  $("zFlip").hidden = !safeImg(c.back);
  $("zPrev").hidden = $("zNext").hidden = zf ? zf.length < 2 : !canStep();
  if (!safeImg(src)) return;
  const img = new Image();
  img.alt = c.name;
  img.src = hiRes(src);
  img.onerror = () => {
    img.onerror = null;
    img.src = src;
  };
  const wrap = document.createElement("div");
  wrap.className = "zwrap";
  wrap.append(img);
  box.append(wrap);
  attachTilt(wrap);
  addFx(wrap, zf ? it.finish : undefined);
  fitZoom();
}
/* the glare layer must match the picture, so size the wrapper to the card's own proportions */
function fitZoom() {
  const w = $("zImg").firstElementChild;
  if (!w) return;
  const r = $("zImg").getBoundingClientRect();
  if (r.height < 10) return;
  const k = 745 / 1040;
  let h = r.height,
    ww = h * k;
  if (ww > r.width) {
    ww = r.width;
    h = ww / k;
  }
  w.style.width = ww + "px";
  w.style.height = h + "px";
}
window.addEventListener("resize", () => {
  if ($("zoomDlg").open) fitZoom();
});
function openZoom() {
  if (!$("eArt").classList.contains("zoomable")) return;
  zf = null;
  drawZoom();
  $("zoomDlg").showModal();
  fitZoom();
}
$("eArt").onclick = openZoom;
$("eArt").onkeydown = e => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    openZoom();
  }
};
$("zImg").onclick = () => {
  const w = $("zImg").firstElementChild;
  if (w && (w._moved || Date.now() - (w._tapAt || 0) < 700)) {
    w._moved = false;
    return;
  }
  $("zoomDlg").close();
};
/* A tap closes on touch-up. The browser's follow-up click then lands on whatever was under the enlarged card (usually
   the card art, which would open it again), so swallow that one click. */
let ghostUntil = 0;
document.addEventListener(
  "click",
  e => {
    if (Date.now() < ghostUntil) {
      ghostUntil = 0;
      e.preventDefault();
      e.stopPropagation();
    }
  },
  true
);
$("zImg").addEventListener("cardtap", () => {
  ghostUntil = Date.now() + 600;
  $("zoomDlg").close();
});
$("zClose").onclick = () => $("zoomDlg").close();
$("zoomDlg").onclick = e => {
  if (e.target === $("zoomDlg")) $("zoomDlg").close();
};
const zStep = d => {
  if (zf) {
    zi = (zi + d + zf.length) % zf.length;
    eBack = false;
    drawZoom();
  } else step(d);
};
$("zPrev").onclick = () => zStep(-1);
$("zNext").onclick = () => zStep(1);
$("zoomDlg").addEventListener("close", () => {
  if (zf) {
    zf = null;
    eBack = false;
  }
});
$("zFlip").onclick = () => {
  eBack = !eBack;
  if (!zf) drawEditArt();
  drawZoom();
};
document.addEventListener("keydown", e => {
  if (!/^Arrow(Left|Right)$/.test(e.key) || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  const d = e.key === "ArrowLeft" ? -1 : 1;
  if (zf && $("zoomDlg").open) zStep(d);
  else if ($("editDlg").open) step(d);
});
function openEdit(it, seq = null) {
  cur = it;
  eSeq = seq;
  const c = it.card,
    isNew = !it.id;
  $("eSet").textContent = c.code ? `See every card in ${c.set} ›` : "";
  $("eSet").hidden = !c.code;
  $("eTitle").textContent = c.name;
  $("eMeta").textContent =
    `${c.set} · #${c.num} · ${c.rarity} · ${c.type}${c.kind && c.kind !== "Regular" ? " · " + c.kind : ""}`;
  eBack = false;
  $("ePrev").hidden = $("eNext").hidden = !canStep();
  $("finish").innerHTML = c.finishes
    .filter(f => f in SUF)
    .map(f => `<option value="${f}">${f[0].toUpperCase() + f.slice(1)}</option>`)
    .join("");
  $("finish").value = it.finish || c.finishes[0];
  drawEditArt();
  drawRules();
  $("cond").value = it.cond || "Near Mint";
  $("n").value = it.qty || 1;
  $("tags").value = (it.tags || []).join(", ");
  $("target").value = it.target > 0 ? it.target : "";
  const w = !!it.wish;
  $("qTxt").textContent = w ? "How many you want" : isNew ? "How many to add" : "How many you own";
  drawOwn(c, $("finish").value);
  $("tLab").hidden = !(w || isNew);
  $("wishBtn").hidden = !isNew;
  $("moveBtn").hidden = !w || isNew;
  $("save").textContent = isNew ? "Add to portfolio" : w ? "Save wishlist card" : "Save changes";
  $("remove").hidden = isNew;
  $("remove").textContent = "Remove";
  showPrice();
  if (!$("editDlg").open) {
    $("editDlg").showModal();
    $("editDlg").scrollTop = 0; // not wherever the last card was left
  }
}
function showPrice() {
  const u = unit(cur.card, $("finish").value),
    cond = $("cond").value,
    m = COND[cond] ?? 1;
  const src = u?.cur === "eur" ? "Cardmarket (€)" : "TCGplayer ($)";
  $("ePrice").textContent = !u
    ? "No market price available for this finish."
    : m < 1
      ? `Worth about ${gbp(u.v * m)} each as ${cond}, ${Math.round((1 - m) * 100)}% below the Near Mint price of ${gbp(u.v)} (${src})`
      : `Market price: ${gbp(u.v)} each, converted from ${src}`;
}
$("finish").onchange = () => {
  showPrice();
  drawOwn(cur.card, $("finish").value);
  for (const id of ["eArt"]) $(id).classList.toggle("isfoil", $("finish").value !== "nonfoil");
};
$("cond").onchange = showPrice;
