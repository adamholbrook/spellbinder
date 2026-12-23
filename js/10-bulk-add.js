/* Adding lots of cards by voice or from a typed / dictated list.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* Bulk add: say card names out loud (browser speech recognition) or type / dictate / paste a list, one per line.
   Each name is matched with Scryfall's fuzzy search; you check the list, fix anything it misheard, then add the lot. */
/* Brave exposes the speech API but switches off the service behind it (it fails with a "network" error), so treat it
   as unsupported. Any browser whose speech service fails gets switched to the list box with a note saying why. */
const isBrave = !!navigator.brave,
  SR = isBrave ? null : window.SpeechRecognition || window.webkitSpeechRecognition;
let BQ = [],
  bRec = null,
  bOn = false,
  bHeard = "",
  bFail = "",
  bRestarts = 0,
  bDest = "own"; /* where the list goes: your collection or your wishlist */
const NUMW = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};
function parseSpoken(t) {
  let s =
      " " +
      t
        .toLowerCase()
        .replace(/[.,!?]/g, " ")
        .replace(/\s+/g, " ") +
      " ",
    n = 1,
    fin = "nonfoil";
  if (/\b(foil|foiled)\b/.test(s)) {
    fin = "foil";
    s = s.replace(/\b(foil|foiled)\b/g, " ");
  }
  if (/\betched\b/.test(s)) {
    fin = "etched";
    s = s.replace(/\betched\b/g, " ");
  }
  s = s.replace(/\b(um+|uh+|erm|next|okay|ok|then|and then)\b/g, " ");
  let m = s.match(
    /^\s*(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:x\s+|copies of\s+|copy of\s+|of\s+)?(.+)$/
  );
  if (m && m[2].trim().split(" ").length >= 1 && !(/^(a|an)$/.test(m[1]) && m[2].trim().split(" ").length < 2)) {
    n = +m[1] || NUMW[m[1]];
    s = m[2];
  }
  m = s.match(/^(.+?)\s+(?:x|times)\s*(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s*$/);
  if (m) {
    s = m[1];
    n = +m[2] || NUMW[m[2]];
  }
  return { name: s.trim(), n: Math.max(1, Math.min(99, n || 1)), fin };
}
async function bMatch(q) {
  q.status = "looking";
  drawBulk();
  try {
    const j = await api("/cards/named?fuzzy=" + encodeURIComponent(q.name));
    if (!j || !j.id || !j.name) throw new Error("no match");
    /* api() turns a 404 into an empty result */ q.card = slim(j);
    q.status = "ok";
    q.alts = [];
  } catch (e) {
    try {
      const j = await api("/cards/autocomplete?q=" + encodeURIComponent(q.name));
      q.alts = (j.data || []).slice(0, 4);
      q.status = q.alts.length ? "pick" : "none";
    } catch (_) {
      q.status = offline() ? "off" : "none";
      q.alts = [];
    }
  }
  if (q.card && !q.card.finishes.includes(q.fin)) q.fin = q.card.finishes[0];
  drawBulk();
}
window.addEventListener("online", () => {
  for (const q of BQ) if (q.status === "off") bMatch(q);
});
/* Add copies of one printing to the collection, merging into a matching entry (same printing, finish, Near Mint) */
function addCopies(card, fin, n, k = 0) {
  const ex = S.items.find(
    i => !i.wish && !i.example && i.card.id === card.id && i.finish === fin && i.cond === "Near Mint"
  );
  if (ex) {
    ex.qty += n;
    queue(ex.id, "put");
    return;
  }
  const it = {
    id: uid(),
    added: Date.now() - k,
    card,
    finish: fin,
    cond: "Near Mint",
    qty: n,
    tags: [],
    base: { ...card.prices },
  };
  S.items.push(it);
  queue(it.id, "put");
}
function bAdd(text, fromSpeech) {
  for (const line of text.split(/\r?\n/)) {
    let p;
    if (fromSpeech) p = parseSpoken(line);
    else {
      const r = parseList(line)[0];
      if (!r) {
        continue;
      }
      const sp = parseSpoken(r.name);
      p = { name: sp.name, n: r.n > 1 ? r.n : sp.n, fin: r.foil ? "foil" : sp.fin };
    }
    if (p.name.length < 2) continue;
    const q = {
      id: uid(),
      said: line.trim(),
      name: p.name,
      n: p.n,
      fin: p.fin,
      card: null,
      alts: [],
      status: "looking",
    };
    BQ.unshift(q);
    bMatch(q);
  }
  drawBulk();
}
function drawBulk() {
  const v = $("bulk");
  if (v.hidden) return;
  const ok = BQ.filter(q => q.card),
    cards = ok.reduce((a, q) => a + q.n, 0);
  v.innerHTML = `<div class="bulk"><div class="seg bdest" id="bDest" role="group" aria-label="Where these cards go"><button type="button" data-bd="own" aria-pressed="${bDest === "own"}">My collection</button><button type="button" data-bd="wish" aria-pressed="${bDest === "wish"}">My wishlist</button></div>${bFail ? `<p class="bfail">${esc(bFail)}</p>` : ""}${SR && !bFail ? `<div class="bmic"><button type="button" id="bMic" class="${bOn ? "on" : ""}" aria-pressed="${bOn}">${bOn ? "⏹ Stop listening" : "🎙 Start listening"}</button><span class="meta" id="bHeard">${bOn ? esc(bHeard) || 'Say a card name, then pause. "Three Lightning Bolt", "Sol Ring foil"…' : "Read names off your cards, pausing between each. Your browser asks to use the microphone."}</span></div>` : bFail ? "" : `<p class="meta" style="margin:0 0 8px">${isBrave ? "Brave turns off the speech recognition this needs, so it can't listen directly. Open Spellbinder in Chrome, Edge or Safari for that, or" : "This browser can't listen directly, but you can"} dictate into the box below with your keyboard's mic (on a phone, it's the mic on the keyboard), or type or paste a list.</p>`}
    <label class="meta" for="bText">Or type, dictate or paste a list, one card per line</label><textarea id="bText" rows="4" placeholder="3 Lightning Bolt&#10;Sol Ring foil&#10;1x Arcane Signet (clb) 297"></textarea><div class="row"><button type="button" id="bFind">Find these cards</button></div>
    ${
      BQ.length
        ? `<div class="blist">${BQ.map(
            q => `<div class="bq ${q.status}" data-bq="${q.id}">${q.card && q.card.img ? `<img src="${esc(q.card.img)}" alt="" loading="lazy">` : '<span class="ph"></span>'}
      <div class="t">${q.card ? `<b>${esc(q.card.name)}</b><span class="meta">${esc(q.card.set)} · ${gbp(unit(q.card, q.fin)?.v)}${q.said && fname(q.said).indexOf(fname(q.card.name)) < 0 ? ` · heard “${esc(q.said)}”` : ""}</span>` : q.status === "looking" ? `<b>${esc(q.name)}</b><span class="meta">Looking…</span>` : q.status === "pick" ? `<b>“${esc(q.said || q.name)}”</b><span class="meta">Did you mean:</span><span class="balts">${q.alts.map(a => `<button type="button" data-bpick="${esc(a)}">${esc(a)}</button>`).join("")}</span>` : `<b>“${esc(q.said || q.name)}”</b><span class="meta">${q.status === "off" ? "You're offline. It'll be looked up as soon as you have signal." : "No card found. Try again or type it."}</span>`}</div>
      ${q.card ? `<span class="qc"><button type="button" data-bn="-1" aria-label="One fewer">−</button><span>${q.n}</span><button type="button" data-bn="1" aria-label="One more">+</button></span><button type="button" class="bfoil${q.fin !== "nonfoil" ? " on" : ""}" data-bfoil="1"${q.card.finishes.length < 2 ? " disabled" : ""}>${q.fin === "etched" ? "Etched" : "Foil"}</button>` : ""}<button type="button" data-brm="1" aria-label="Remove">✕</button></div>`
          ).join("")}</div>
    <div class="row"><button type="button" class="primary" id="bGo"${cards ? "" : " disabled"}>Add ${plural(cards, "card")} to your ${bDest === "wish" ? "wishlist" : "collection"}</button><button type="button" id="bClear">Clear list</button><span class="meta">Picks Scryfall's default printing; ${bDest === "wish" ? "set target prices on the cards afterwards." : "change it on the card afterwards if yours differs."}</span></div>`
        : ""
    }</div>`;
  const mic = $("bMic");
  if (mic) mic.onclick = () => (bOn ? bStop() : bStart());
  $("bFind").onclick = () => {
    const t = $("bText").value;
    if (t.trim()) {
      bAdd(t, false);
      $("bText").value = "";
    }
  };
  if ($("bGo"))
    $("bGo").onclick = () => {
      let n = 0;
      for (const q of BQ.filter(q => q.card)) {
        if (bDest === "wish") addWish(q.card, { finish: q.fin, qty: q.n });
        else addCopies(q.card, q.fin, q.n, n);
        n += q.n;
      }
      BQ = BQ.filter(q => !q.card);
      if (!S.updated) S.updated = Date.now();
      flag("bulk");
      changed();
      toast(`Added ${plural(n, "card")} to your ${bDest === "wish" ? "wishlist" : "collection"}`);
      pop(bDest === "wish" ? "Wishlist" : "Added");
      syncStars();
      drawBulk();
    };
  if ($("bClear"))
    $("bClear").onclick = () => {
      BQ = [];
      drawBulk();
    };
}
function bStart() {
  if (!SR) return;
  bRec = new SR();
  bRec.lang = "en-GB";
  bRec.continuous = true;
  bRec.interimResults = true;
  bOn = true;
  bHeard = "";
  bRestarts = 0;
  bRec.onresult = e => {
    bRestarts = 0;
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) bAdd(r[0].transcript, true);
      else interim += r[0].transcript;
    }
    bHeard = interim;
    const h = $("bHeard");
    if (h) h.textContent = interim || "Listening…";
  };
  bRec.onerror = e => {
    const why = {
      "not-allowed":
        "The microphone is blocked for this site. Allow it in your browser's site settings, or use the box below.",
      "service-not-allowed":
        "This browser's speech recognition is switched off. Use the box below instead: type, paste, or dictate with your keyboard's mic.",
      network:
        "This browser couldn't reach its speech recognition service (some browsers, like Brave, switch it off). Use the box below instead: type, paste, or dictate with your keyboard's mic.",
      "audio-capture": "No microphone was found. Use the box below instead.",
    }[e.error];
    if (why) {
      bFail = why;
      bOn = false;
      try {
        bRec.abort();
      } catch (_) {}
      drawBulk();
      $("bText")?.focus();
    }
  };
  /* browsers stop listening after a pause, so restart until Stop, but give up if it keeps ending straight away */
  bRec.onend = () => {
    if (!bOn) return;
    if (++bRestarts > 8) {
      bFail =
        "Listening keeps stopping in this browser. Use the box below instead: type, paste, or dictate with your keyboard's mic.";
      bOn = false;
      drawBulk();
      return;
    }
    setTimeout(() => {
      if (bOn)
        try {
          bRec.start();
        } catch (_) {}
    }, 250);
  };
  try {
    bRec.start();
  } catch (_) {}
  drawBulk();
}
function bStop() {
  bOn = false;
  try {
    bRec && bRec.stop();
  } catch (_) {}
  drawBulk();
}
$("bulk").addEventListener("click", async e => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.bd) {
    const typed = $("bText").value;
    bDest = b.dataset.bd;
    drawBulk();
    $("bText").value = typed;
    $("bulk").querySelector(`[data-bd="${bDest}"]`).focus();
    return;
  }
  const row = b.closest("[data-bq]"),
    q = row && BQ.find(x => x.id === row.dataset.bq);
  if (!q) return;
  if (b.dataset.bn) {
    q.n = Math.max(1, Math.min(99, q.n + +b.dataset.bn));
    drawBulk();
  } else if (b.dataset.bfoil) {
    const f = q.card.finishes,
      i = f.indexOf(q.fin);
    q.fin = f[(i + 1) % f.length];
    drawBulk();
  } else if (b.dataset.brm) {
    BQ = BQ.filter(x => x !== q);
    drawBulk();
  } else if (b.dataset.bpick) {
    q.name = b.dataset.bpick;
    q.status = "looking";
    drawBulk();
    try {
      const j = await api("/cards/named?exact=" + encodeURIComponent(q.name));
      if (!j || !j.id) throw new Error("no match");
      q.card = slim(j);
      q.status = "ok";
      if (!q.card.finishes.includes(q.fin)) q.fin = q.card.finishes[0];
    } catch (_) {
      q.status = offline() ? "off" : "none";
    }
    drawBulk();
  }
});
$("bulkBtn").onclick = () => {
  const v = $("bulk"),
    open = v.hidden;
  v.hidden = !open;
  $("bulkBtn").setAttribute("aria-expanded", open);
  if (open) drawBulk();
  else if (bOn) bStop();
};
$("addDlg").addEventListener("close", () => {
  if (bOn) bStop();
});
