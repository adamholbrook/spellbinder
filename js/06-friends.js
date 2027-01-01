/* Accounts, friends (requests, accepting), and comparing collections.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* Accounts and sync */
const CFG = window.SPELLBINDER_CONFIG || {};
const db =
  CFG.url && CFG.key && window.supabase
    ? window.supabase.createClient(CFG.url, CFG.key, { global: { fetch: supaFetch } })
    : null;
let syncing = Promise.resolve(),
  syncState = "";
function status(m) {
  syncState = m;
  $("syncMsg").textContent = m;
}
const ok = r => {
  if (r.error) throw r.error;
  return r.data;
};
async function all(table, cols, id, order) {
  const out = [];
  for (let i = 0; ; i += 1000) {
    const d = ok(
      await db
        .from(table)
        .select(cols)
        .eq("user_id", id)
        .order(order)
        .range(i, i + 999)
    );
    out.push(...d);
    if (d.length < 1000) return out;
  }
}
/* Friends: read-only sharing and comparing collections */
const fname = t => t.toLowerCase().split(" // ")[0].trim();
let FR = { me: "", in: [], out: [], names: {} };
function fmsg(m) {
  $("fMsg").textContent = m;
}
async function loadFriends() {
  const me = user.id;
  const sh = ok(await db.from("shares").select("owner,viewer"));
  const ids = [...new Set([me, ...sh.flatMap(x => [x.owner, x.viewer])])];
  const pr = ok(await db.from("profiles").select("user_id,name").in("user_id", ids));
  FR.names = Object.fromEntries(pr.map(p => [p.user_id, p.name]));
  FR.me = FR.names[me] || "";
  FR.in = sh.filter(x => x.viewer === me).map(x => x.owner);
  FR.out = sh.filter(x => x.owner === me).map(x => x.viewer);
  drawFriendDot();
}
/* A friendship is simply a share in both directions: someone shares with you (a request), you share back (accept) */
const friendIds = () => FR.out.filter(id => FR.in.includes(id)),
  requestIds = () => FR.in.filter(id => !FR.out.includes(id));
function drawFriendDot() {
  const n = user ? requestIds().length : 0;
  $("friendsBtn").textContent = n ? `Friends · ${n}` : "Friends";
  $("friendsBtn").classList.toggle("ping", !!n);
}
const nameOf = id => FR.names[id] || "Your friend";
function drawFriends() {
  $("myName").value = FR.me;
  const fr = friendIds(),
    req = requestIds(),
    sent = FR.out.filter(id => !FR.in.includes(id));
  const row = (id, btns) => `<div><span class="nm">${esc(nameOf(id))}</span><span class="row">${btns}</span></div>`;
  $("reqWrap").hidden = !req.length;
  $("reqList").innerHTML = req
    .map(id =>
      row(
        id,
        `<button class="primary" data-acc="${esc(id)}">Accept</button><button data-cmp="${esc(id)}">Compare</button><button data-drop="${esc(id)}">Decline</button>`
      )
    )
    .join("");
  $("frList").innerHTML = fr.length
    ? fr
        .map(id =>
          row(
            id,
            `<button data-newc="${esc(id)}">New cards</button><button data-col="${esc(id)}">Collection</button><button data-decks="${esc(id)}">Decks</button><button class="quiet" data-unf="${esc(id)}">Unfriend</button>`
          )
        )
        .join("")
    : `<p class="meta">No friends yet. Send a request to their Spellbinder name, or ask them to add "${esc(FR.me || "your name")}".</p>`;
  $("sentWrap").hidden = !sent.length;
  $("sentList").innerHTML = sent.map(id => row(id, `<button data-stop="${esc(id)}">Cancel request</button>`)).join("");
  drawFriendDot();
}
async function openFriends() {
  if (!db || !user) return;
  $("fBody").hidden = true;
  fmsg("Loading…");
  $("friendDlg").showModal();
  try {
    await loadFriends();
    drawFriends();
    $("fBody").hidden = false;
    drawFriendPacks();
    fmsg(FR.me ? "" : "Start by saving a name so your friend can find you.");
  } catch (e) {
    fmsg(
      /profiles|shares|schema cache|42P01|PGRST20/.test(e.message + e.code)
        ? "Friends isn't set up yet. Run friends.sql in the Supabase SQL Editor (see the README), then try again."
        : e.message || "Couldn't load friends."
    );
  }
}
$("friendsBtn").onclick = openFriends;
$("nameForm").onsubmit = async e => {
  e.preventDefault();
  const n = $("myName").value.trim();
  if (!/^[A-Za-z0-9 _.'-]{2,24}$/.test(n)) return fmsg("Use 2 to 24 letters, numbers, spaces, or . _ ' -");
  try {
    ok(await db.from("profiles").upsert({ user_id: user.id, name: n }));
    FR.me = n;
    FR.names[user.id] = n;
    fmsg("Name saved.");
  } catch (x) {
    fmsg(x.code === "23505" ? "Someone already has that name. Try another." : x.message || "Couldn't save your name.");
  }
};
$("shareForm").onsubmit = async e => {
  e.preventDefault();
  const n = $("shareName").value.trim();
  try {
    const hit = ok(
      await db
        .from("profiles")
        .select("user_id,name")
        .ilike("name", n.replace(/[\\%_]/g, "\\$&"))
        .limit(1)
    )[0];
    if (!hit) return fmsg(`No one is called "${n}". Check they've saved a name in Friends.`);
    if (hit.user_id === user.id) return fmsg("That's you.");
    if (FR.out.includes(hit.user_id))
      return fmsg(
        FR.in.includes(hit.user_id)
          ? `You and ${hit.name} are already friends.`
          : `You've already sent ${hit.name} a request.`
      );
    ok(await db.from("shares").insert({ owner: user.id, viewer: hit.user_id }));
    FR.names[hit.user_id] = hit.name;
    FR.out.push(hit.user_id);
    queueBadges();
    $("shareName").value = "";
    G.loaded = false;
    drawFriends();
    fmsg(
      FR.in.includes(hit.user_id)
        ? `You and ${hit.name} are friends now.`
        : `Request sent. ${hit.name} can see your collection now, and you'll be friends when they accept.`
    );
  } catch (x) {
    fmsg(x.message || "Couldn't send the request.");
  }
};
$("unfNo").onclick = () => $("unfDlg").close();
$("unfYes").onclick = async () => {
  const id = $("unfDlg").dataset.id,
    b = $("unfYes");
  b.disabled = true;
  try {
    ok(await db.from("shares").delete().eq("owner", user.id).eq("viewer", id));
    ok(await db.from("shares").delete().eq("owner", id).eq("viewer", user.id));
    FR.out = FR.out.filter(x => x !== id);
    FR.in = FR.in.filter(x => x !== id);
    G.loaded = false;
    drawFriends();
    fmsg("Unfriended. Games you logged together stay in your own log.");
  } catch (x) {
    fmsg(x.message || "Something went wrong.");
  }
  b.disabled = false;
  $("unfDlg").close();
};
$("friendDlg").onclick = async e => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  try {
    if (d.stop) {
      ok(await db.from("shares").delete().eq("owner", user.id).eq("viewer", d.stop));
      FR.out = FR.out.filter(x => x !== d.stop);
      drawFriends();
      fmsg("Stopped sharing.");
    }
    if (d.drop) {
      ok(await db.from("shares").delete().eq("owner", d.drop).eq("viewer", user.id));
      FR.in = FR.in.filter(x => x !== d.drop);
      drawFriends();
      fmsg("Declined. They can send another request later.");
    }
    if (d.acc) {
      ok(await db.from("shares").insert({ owner: user.id, viewer: d.acc }));
      FR.out.push(d.acc);
      G.loaded = false;
      queueBadges();
      drawFriends();
      fmsg(`You and ${nameOf(d.acc)} are friends now. Games you log together show up for both of you.`);
    }
    if (d.unf) {
      const who = nameOf(d.unf);
      $("unfDlg").dataset.id = d.unf;
      $("unfTitle").textContent = `Unfriend ${who}?`;
      $("unfText").textContent =
        `You and ${who} won't be able to see each other's collections, wishlists or decks any more. Games you each logged stay in your own logs. To undo it, one of you has to send a new request.`;
      $("unfDlg").showModal();
      $("unfNo").focus();
    }
    if (d.col) compare(d.col, "all");
    if (d.decks) openFriendDecks(d.decks);
    if (d.cmp) compare(d.cmp);
    if (d.newc) openNewCards(d.newc);
  } catch (x) {
    fmsg(x.message || "Something went wrong.");
  }
};
/* friend data is someone else's JSON: keep only the shape we use */
function cleanItem(it) {
  const c = it && it.card;
  if (!c || typeof c.name !== "string") return null;
  return {
    id: String(it.id || ""),
    wish: !!it.wish,
    added: +it.added || 0,
    target: +it.target || 0,
    finish: typeof it.finish === "string" ? it.finish : "nonfoil",
    cond: COND[it.cond] != null ? it.cond : "Near Mint",
    qty: Math.max(1, Math.min(9999, parseInt(it.qty) || 1)),
    base: it.base && typeof it.base === "object" ? it.base : {},
    card: {
      id: String(c.id || ""),
      name: c.name,
      set: String(c.set || ""),
      code: String(c.code || ""),
      num: String(c.num || ""),
      colors: Array.isArray(c.colors) ? c.colors : [],
      img: safeImg(c.img) ? c.img : "",
      back: safeImg(c.back) ? c.back : "",
      finishes: Array.isArray(c.finishes) ? c.finishes : ["nonfoil"],
      prices: c.prices && typeof c.prices === "object" ? c.prices : {},
    },
  };
}
/* What a friend has added lately: cards in their collection (not their wishlist) first added after `since` */
async function friendAdds(fid, since) {
  let rows;
  try {
    rows = ok(await db.from("cards").select("id,data").eq("user_id", fid).gt("data->added", since).limit(1000));
  } catch (e) {
    rows = await all("cards", "id,data", fid, "id");
  }
  return rows
    .map(r => cleanItem(r.data))
    .filter(i => i && !i.wish && i.added > since)
    .sort((a, b) => b.added - a.added);
}
const copies = l => l.reduce((a, i) => a + i.qty, 0),
  worth = l => l.reduce((a, i) => a + (calc(i).value || 0), 0);
let NEWC = [];
async function openNewCards(fid) {
  const who = nameOf(fid),
    from = sinceFrom(),
    month = Date.now() - 30 * 864e5,
    box = $("nwBody");
  $("nwTitle").textContent = `${who}'s new cards`;
  $("nwBack").textContent = $("friendDlg").open ? "‹ Friends" : "‹ Collection";
  box.innerHTML = '<p class="meta">Loading…</p>';
  $("newDlg").showModal();
  let l;
  try {
    l = await friendAdds(fid, from ? Math.min(from, month) : month);
  } catch (e) {
    box.innerHTML = `<p class="meta">${esc(e.message || "Couldn't load their cards.")}</p>`;
    return;
  }
  NEWC = l;
  zWhoNew = who;
  const fresh = from ? l.filter(i => i.added > from) : [],
    mine = new Set(own().map(i => fname(i.card.name))),
    days = new Map();
  l.forEach((it, k) => {
    const d = new Date(it.added).toLocaleDateString("en-CA");
    if (!days.has(d)) days.set(d, []);
    days.get(d).push([it, k]);
  });
  const yday = new Date(Date.now() - 864e5).toLocaleDateString("en-CA"),
    dayName = d => (d === today() ? "Today" : d === yday ? "Yesterday" : longDate(d));
  const pk = recentPacks([fid]).slice(0, 3);
  box.innerHTML = `${pk.length ? `<div class="pklines">${pk.map(packLine).join("")}</div>` : ""}${
    l.length
      ? `<p class="nwsum">${fresh.length ? `<b>${plural(copies(fresh), "card")}</b> since you were last here · ${gbp(worth(fresh))}` : from ? "Nothing new since you were last here." : `<b>${plural(copies(l), "card")}</b> · ${gbp(worth(l))}`}</p><p class="meta">${from >= month ? `${plural(copies(l), "card")} worth ${gbp(worth(l))} in the last 30 days. ` : ""}Tap a card to see it large, or ☆ to put it on your wishlist.</p>` +
        [...days]
          .map(
            ([d, xs]) =>
              `<h3>${esc(dayName(d))} <span class="meta">${plural(copies(xs.map(x => x[0])), "card")}</span></h3><div class="mini nwgrid">${xs
                .map(([it, k]) =>
                  tile(
                    it,
                    "nw:" + k,
                    `${gbp(calc(it).value)}${from && it.added > from ? ' <span class="nwnew">New</span>' : ""}${mine.has(fname(it.card.name)) ? ' <span class="up">✓ you own it</span>' : ""}`
                  )
                )
                .join("")}</div>`
          )
          .join("")
      : `<p class="meta">${esc(who)} hasn't added any cards in the last 30 days.</p>`
  }`;
}
let zWhoNew = "";
$("nwBack").onclick = () => $("newDlg").close();
$("nwBody").onclick = e => {
  const b = e.target.closest("[data-z]");
  if (!b) return;
  zf = NEWC;
  zi = +b.dataset.z.split(":")[1];
  zWho = zWhoNew;
  eBack = false;
  drawZoom();
  $("zoomDlg").showModal();
  fitZoom();
};
let CMP = null;
const tile = (it, k, extra, star = !k.startsWith("om:") && !k.startsWith("bo:") && !k.startsWith("tw:")) => {
  const c = calc(it);
  return `<div class="tw"><button type="button" class="card" data-z="${k}"><div class="art">${it.card.img ? `<img src="${esc(it.card.img)}" alt="${esc(it.card.name)}" loading="lazy">` : `<div style="padding:10px">${esc(it.card.name)}</div>`}${it.qty > 1 ? `<span class="qty">×${+it.qty}</span>` : ""}</div><div class="nm">${esc(it.card.name)}</div><div class="meta">${esc(it.card.code.toUpperCase())} #${esc(it.card.num)}${it.finish !== "nonfoil" ? " · " + esc(it.finish) : ""}</div><div class="meta">${extra || gbp(c.value)}</div></button>${star ? starBtn(it.card, "name") : ""}</div>`;
};
function byName(list) {
  const m = new Map();
  for (const it of list) {
    const k = fname(it.card.name),
      c = calc(it).value || 0;
    const cur = m.get(k);
    if (!cur || c > (calc(cur).value || 0)) m.set(k, it);
  }
  return m;
}
const setGot = (items, x) => {
  const nums = new Set(items.filter(i => i.card.code === x.code).map(i => i.card.num));
  return new Set(
    [...nums].filter(n => {
      const v = parseInt(n);
      return String(v) === n && v >= 1 && v <= x.size;
    })
  );
};
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
async function compare(fid, tab = "overview") {
  flag("compare");
  const who = nameOf(fid);
  $("cmpTitle").textContent = `You and ${who}`;
  $("cmpBody").innerHTML = `<p class="meta">Loading ${esc(who)}'s collection…</p>`;
  $("cmpDlg").showModal();
  try {
    const theirs = (await all("cards", "id,data", fid, "id")).map(r => cleanItem(r.data)).filter(Boolean);
    CMP = {
      who,
      named: !!FR.names[fid],
      tab,
      tOwn: theirs.filter(i => !i.wish),
      tWish: theirs.filter(i => i.wish),
      open: {},
      q: "",
      sort: "value",
      col: "",
      set: "",
      shown: 60,
      lists: {},
      fresh: false,
    };
    drawCmp();
    const C = CMP,
      ids = [...new Set(theirs.map(i => i.card.id).filter(x => /^[0-9a-f-]{36}$/i.test(x)))],
      pr = new Map();
    try {
      for (let i = 0; i < ids.length; i += 75) {
        const j = await api("/cards/collection", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ identifiers: ids.slice(i, i + 75).map(id => ({ id })) }),
        });
        for (const d of j.data || []) if (d && d.prices) pr.set(d.id, d.prices);
      }
      for (const it of theirs) {
        const p = pr.get(it.card.id);
        if (p) it.card.prices = p;
      }
      if (CMP === C) {
        C.fresh = true;
        drawCmp();
      }
    } catch (e) {}
    if (!SETS)
      loadSets()?.then(() => {
        if (CMP === C && $("cmpDlg").open) drawCmp();
      });
  } catch (x) {
    $("cmpBody").innerHTML = `<p class="meta">${esc(x.message || "Couldn't load their collection.")}</p>`;
  }
}
function drawCmp() {
  const C = CMP,
    who = esc(C.who),
    val = i => calc(i).value || 0,
    byVal = l => l.sort((a, b) => val(b) - val(a));
  C.lists = {};
  const mOwn = own(),
    mWish = wishes(),
    T = byName(C.tOwn),
    M = byName(mOwn),
    sum = l => l.reduce((a, i) => a + val(i), 0),
    cnt = l => l.reduce((a, i) => a + i.qty, 0);
  const tabs = `<div class="seg cmptabs"><button type="button" data-tab="overview" aria-pressed="${C.tab === "overview"}">Compare</button><button type="button" data-tab="all" aria-pressed="${C.tab === "all"}">${who}'s collection (${C.tOwn.length})</button><button type="button" data-tab="wish" aria-pressed="${C.tab === "wish"}">${who}'s wishlist (${C.tWish.length})</button><button type="button" data-tab="sets" aria-pressed="${C.tab === "sets"}">Sets</button></div>`;
  const grid = (key, items, make) => {
    C.lists[key] = items.map(x => x.it || x);
    return `<div class="mini">${items.map((x, k) => make(x, `${key}:${k}`)).join("")}</div>`;
  };
  let body = "";
  if (C.tab === "overview") {
    const theyWant = tWishM(C.tWish, M);
    if (theyWant.length && !flags().wishmaker) flag("wishmaker");
    const _yw = 0,
      youWant = mWish
        .map(w => ({ w, it: T.get(fname(w.card.name)) }))
        .filter(x => x.it)
        .sort((a, b) => val(b.it) - val(a.it));
    const onlyThem = byVal([...T].filter(([k]) => !M.has(k)).map(([, i]) => i)),
      both = byVal([...M].filter(([k]) => T.has(k)).map(([, i]) => i)),
      onlyMe = byVal([...M].filter(([k]) => !T.has(k)).map(([, i]) => i));
    const sec = (key, title, items, make, empty) => {
      const open = C.open[key],
        show = open ? items : items.slice(0, 14);
      return (
        `<h3>${title}${items.length ? ` <span class="meta">(${items.length})</span>` : ""}</h3>` +
        (items.length
          ? grid(key, show, make) +
            (items.length > 14
              ? `<button type="button" class="more" data-open="${key}">${open ? "Show fewer" : `Show all ${items.length}`}</button>`
              : "")
          : `<p class="meta">${empty}</p>`)
      );
    };
    const tgt = w => (w.target > 0 ? ` · their target ${gbp(w.target)}` : "");
    body =
      `<div class="vs"><div><div class="meta">You</div><div class="big">${gbp(sum(mOwn))}</div><div class="meta">${plural(cnt(mOwn), "card")} · ${M.size} different</div></div><div><div class="meta">${who}</div><div class="big">${gbp(sum(C.tOwn))}</div><div class="meta">${plural(cnt(C.tOwn), "card")} · ${T.size} different</div></div></div>
      <p class="meta">Cards are matched by name, so different printings count as the same card. Tap any card to see it large. ${C.fresh ? "Prices are live." : "Updating their prices…"}</p>` +
      movers() +
      sec(
        "tw",
        `On ${who}'s wishlist, and you have it`,
        theyWant,
        (x, k) => tile(x.it, k, gbp(val(x.it)) + tgt(x.w)),
        "Nothing on their wishlist that you own."
      ) +
      sec(
        "yw",
        `On your wishlist, and ${who} has it`,
        youWant,
        (x, k) => tile(x.it, k),
        "None of your wishlist cards are in their collection."
      ) +
      sec("ot", `${who} has, you don't`, onlyThem, (i, k) => tile(i, k), "Nothing you're missing.") +
      sec("bo", "You both have", both, (i, k) => tile(i, k), "No cards in common yet.") +
      sec("om", `You have, ${who} doesn't`, onlyMe, (i, k) => tile(i, k), "They have everything you have.");
  } else if (C.tab === "sets") {
    if (!SETS) body = '<p class="meta">Loading sets…</p>';
    else {
      const codes = new Set([...mOwn, ...C.tOwn].map(i => i.card.code)),
        rows = SETS.filter(x => codes.has(x.code) && x.size).sort((a, b) => b.rel.localeCompare(a.rel));
      const bar = (n, x) =>
        `<span class="track"><span class="fill" style="width:${Math.min(100, (n / x.size) * 100).toFixed(1)}%"></span></span><span class="ct">${n} / ${x.size} · ${Math.floor(Math.min(100, (n / x.size) * 100))}%</span>`;
      body =
        `<p class="meta">Sets either of you has cards from, newest first. Tap one to see ${who}'s cards from it.</p><div class="cset">` +
        rows
          .map(x => {
            const me = setGot(mOwn, x),
              th = setGot(C.tOwn, x),
              need = [...th].filter(n => !me.has(n)).length;
            return `<button type="button" class="csrow" data-cs="${esc(x.code)}"><span class="sym">${safeIcon(x.icon) ? `<img src="${esc(x.icon)}" alt="" loading="lazy">` : ""}</span><span class="sn">${esc(x.name)}</span><span class="who">You</span><span class="bar">${bar(me.size, x)}</span><span class="who">${who}</span><span class="bar">${bar(th.size, x)}</span>${need ? `<span class="need">${who} has ${plural(need, "card")} you're missing</span>` : ""}</button>`;
          })
          .join("") +
        `</div>`;
    }
  } else {
    const src = C.tab === "all" ? C.tOwn : C.tWish,
      q = C.q.toLowerCase();
    let l = src.filter(
      i =>
        (!C.set || i.card.code === C.set) &&
        (!q || (i.card.name + " " + i.card.set + " " + i.card.code).toLowerCase().includes(q)) &&
        (!C.col ||
          (C.col === "C"
            ? !i.card.colors.length
            : C.col === "M"
              ? i.card.colors.length > 1
              : i.card.colors.length === 1 && i.card.colors[0] === C.col))
    );
    const srt = {
      value: (a, b) => val(b) - val(a),
      name: (a, b) => a.card.name.localeCompare(b.card.name),
      set: (a, b) =>
        a.card.code.localeCompare(b.card.code) || (parseInt(a.card.num) || 0) - (parseInt(b.card.num) || 0),
    }[C.sort];
    l = l.slice().sort(srt);
    const mine = new Set(mOwn.map(i => fname(i.card.name))),
      shown = l.slice(0, C.shown);
    body =
      `<div class="cmpbar"><input type="search" id="cmpQ" placeholder="Filter ${who}'s cards" value="${esc(C.q)}" aria-label="Filter"><select id="cmpCol" aria-label="Colour"><option value="">All colours</option>${[
        ["W", "White"],
        ["U", "Blue"],
        ["B", "Black"],
        ["R", "Red"],
        ["G", "Green"],
        ["M", "Multicolour"],
        ["C", "Colourless"],
      ]
        .map(([v, n]) => `<option value="${v}"${C.col === v ? " selected" : ""}>${n}</option>`)
        .join("")}</select><select id="cmpSort" aria-label="Sort">${[
        ["value", "Highest value"],
        ["name", "Name"],
        ["set", "Set"],
      ]
        .map(([v, n]) => `<option value="${v}"${C.sort === v ? " selected" : ""}>${n}</option>`)
        .join("")}</select></div>
      ${C.set ? `<p><button type="button" data-clearset>Set: ${esc(((SETS && SETS.find(x => x.code === C.set)) || {}).name || C.set.toUpperCase())} ✕</button></p>` : ""}<p class="meta">${plural(l.length, "card")}${l.length ? ` · ${gbp(sum(l))}` : ""}${C.tab === "all" ? " · ✓ marks cards you own too" : ""}</p>` +
      (l.length
        ? grid("ls", shown, (i, k) =>
            tile(
              i,
              k,
              C.tab === "wish"
                ? i.target > 0
                  ? `Target ${gbp(i.target)}`
                  : gbp(val(i))
                : `${gbp(val(i))}${mine.has(fname(i.card.name)) ? ' <span class="up">✓</span>' : ""}`
            )
          ) +
          (l.length > C.shown
            ? `<button type="button" class="more" data-more>Show more (${l.length - C.shown} left)</button>`
            : "")
        : `<p class="meta">Nothing matches.</p>`);
  }
  $("cmpBody").innerHTML =
    (C.named ? "" : `<p class="meta">They haven't saved a name yet. Ask them to add one in Friends.</p>`) + tabs + body;
  const q = $("cmpQ");
  if (q) {
    q.oninput = () => {
      const p = q.selectionStart;
      C.q = q.value;
      C.shown = 60;
      drawCmp();
      const n = $("cmpQ");
      n.focus();
      n.setSelectionRange(p, p);
    };
    $("cmpCol").onchange = e => {
      C.col = e.target.value;
      C.shown = 60;
      drawCmp();
    };
    $("cmpSort").onchange = e => {
      C.sort = e.target.value;
      drawCmp();
    };
  }
}
/* "worth £0.18 now" under a mover's change; with several copies, the per-copy price too */
function nowVal(it, c) {
  if (it.qty < 2) return `Now ${esc(gbp(c.value))}`;
  const each = Math.round((c.value / it.qty) * 100) / 100;
  return `${it.qty} × ${esc(gbp(each))} = ${esc(gbp(each * it.qty))}`;
}
function movers() {
  const C = CMP,
    who = esc(C.who),
    l = C.tOwn.map(it => ({ it, c: calc(it) })).filter(x => x.c.gain != null && x.c.base > 0);
  const up = l
      .filter(x => x.c.gain >= 0.01)
      .sort((a, b) => b.c.gain - a.c.gain)
      .slice(0, 5),
    dn = l
      .filter(x => x.c.gain <= -0.01)
      .sort((a, b) => a.c.gain - b.c.gain)
      .slice(0, 3);
  C.lists.mv = [...up, ...dn].map(x => x.it);
  const row = (x, k) =>
    `<button type="button" class="mov" data-z="mv:${k}">${x.it.card.img ? `<img src="${esc(x.it.card.img)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<span class="t"><b>${esc(x.it.card.name)}</b><span class="meta">${esc(x.it.card.set)}</span></span><span class="r ${x.c.gain > 0 ? "up" : "down"}">${x.c.gain > 0 ? "▲" : "▼"} ${signed(x.c.gain)}<br><span class="meta">${((x.c.gain / x.c.base) * 100).toFixed(1)}%</span><br><span class="meta now">${nowVal(x.it, x.c)}</span></span></button>`;
  return (
    `<h3>Biggest movers in ${who}'s collection</h3>` +
    (up.length || dn.length
      ? `<div class="cmov"><div><div class="meta">Rising</div>${up.length ? up.map(row).join("") : '<p class="meta">Nothing up yet.</p>'}</div><div><div class="meta">Falling</div>${dn.length ? dn.map((x, k) => row(x, k + up.length)).join("") : '<p class="meta">Nothing down.</p>'}</div></div><p class="meta">Change since they added each card.</p>`
      : `<p class="meta">No price changes yet since they added their cards.</p>`)
  );
}
const tWishM = (tw, M) =>
  tw
    .map(w => ({ w, it: M.get(fname(w.card.name)) }))
    .filter(x => x.it)
    .sort((a, b) => (calc(b.it).value || 0) - (calc(a.it).value || 0));
$("cmpBody").onclick = e => {
  const C = CMP;
  if (!C) return;
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.cs) {
    C.tab = "all";
    C.set = d.cs;
    C.q = "";
    C.col = "";
    C.sort = "set";
    C.shown = 60;
    drawCmp();
    $("cmpDlg").scrollTop = 0;
  } else if (d.clearset != null) {
    C.set = "";
    drawCmp();
  } else if (d.tab) {
    C.tab = d.tab;
    C.q = "";
    C.col = "";
    C.set = "";
    C.shown = 60;
    drawCmp();
    $("cmpDlg").scrollTop = 0;
  } else if (d.open) {
    C.open[d.open] = !C.open[d.open];
    drawCmp();
  } else if (d.more != null) {
    C.shown += 60;
    drawCmp();
  } else if (d.z) {
    const [key, k] = d.z.split(":");
    zf = C.lists[key];
    zi = +k;
    zWho = C.who;
    eBack = false;
    drawZoom();
    $("zoomDlg").showModal();
    fitZoom();
  }
};
/* Friends' decks, read-only. Decks sit in the games table, which friends can already read (and only read), so there is
   nothing extra to share. They open from the game log, by the deck name noted on a game, and from the Decks page. */
let FDK = [], // every deck your friends have saved, each with whose it is in `by`
  FDV = null, // the one that's open
  FDL = ""; // whose list of decks it was opened from, if any
const friendDecks = () => FDK.filter(d => FR.in.includes(d.by));
function keepFriendDecks(fid, rows) {
  const l = [];
  for (const r of rows) {
    if (!String(r.id).startsWith("deck:")) continue;
    try {
      const d = cleanDeck(r.data);
      if (d) l.push({ ...d, id: r.id, by: fid });
    } catch (e) {} // someone else's data: skip anything that isn't a proper deck
  }
  FDK = FDK.filter(d => d.by !== fid).concat(l);
}
async function loadFriendDecks() {
  if (!db || !user) return;
  if (!FR.names[user.id]) await loadFriends();
  for (const f of FR.in)
    try {
      keepFriendDecks(
        f,
        ok(await db.from("games").select("id,data").eq("user_id", f).like("id", "deck:%").order("id").limit(500))
      );
    } catch (e) {}
}
/* The saved deck behind a name typed on a game: the player's own first, then the logger's (they lent it), then anyone
   else's who was in the game. Capitals, punctuation and a trailing "deck" don't matter. */
const deckKey = n =>
  String(n || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/ deck$/, "");
/* when a game was played: the moment it was logged if that fits its date, otherwise the end of the day it's dated */
function gameWhen(g) {
  const at = parseInt(String(g.id).slice(0, 8), 36),
    day = x => new Date(x).toLocaleDateString("en-CA"),
    /* logged that day, or in the small hours after: trust the time. Otherwise the game was dated by hand. */
    live = at > 1.5e12 && at < 4e12 && (day(at) === g.date || day(at - 6 * 36e5) === g.date);
  return live ? at : +new Date(g.date + "T23:59:00");
}
/* One person's decks that share a name, newest first. Retire "Zombies" and build a new "Zombies", and the games from before
   still belong to the old one: the first to be retired after the game was played, then whichever is in play now. */
function deckThen(l, g) {
  if (l.length < 2 || !l.some(d => d.retired)) return l[0];
  const at = gameWhen(g);
  return (
    l.filter(d => d.retired && at < d.retired).sort((a, b) => a.retired - b.retired)[0] ||
    l.find(d => !d.retired) ||
    l.sort((a, b) => b.retired - a.retired)[0]
  );
}
function deckFor(p, g) {
  const k = deckKey(p.deck),
    me = user ? user.id : "";
  if (!k) return null;
  const l = [...D.list.map(d => ({ ...d, by: me })), ...friendDecks()]
    .filter(d => deckKey(d.name) === k)
    .sort((a, b) => b.updated - a.updated);
  for (const by of [p.uid || me, g.by || me, me, ...g.players.map(x => x.uid).filter(Boolean)]) {
    const d = deckThen(
      l.filter(x => x.by === by),
      g
    );
    if (d) return d;
  }
  return null;
}
function deckLink(p, g) {
  if (!p.deck) return '<span class="meta">No deck noted</span>';
  const d = deckFor(p, g),
    t = pips(p.deck) + esc(p.deck);
  return d
    ? `<button type="button" class="vdk" data-fd="${esc(d.id)}" data-fby="${esc(d.by)}" title="Open this deck">${t}&nbsp;<span aria-hidden="true">›</span></button>`
    : t + '<small class="vdno">No deck entry yet</small>';
}
/* the exact cards in these decks, from Scryfall; `then` runs after each batch so pictures fill in as they arrive */
async function needCards(decks, then) {
  const ids = [
    ...new Set(
      decks
        .flatMap(d => [...d.cards, ...(d.side || [])])
        .map(o => o.cid)
        .filter(x => /^[0-9a-f-]{36}$/i.test(x) && !DCARD.has(x))
    ),
  ];
  for (let i = 0; i < ids.length; i += 75) {
    const j = await api("/cards/collection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifiers: ids.slice(i, i + 75).map(id => ({ id })) }),
    });
    for (const c of (j.data || []).map(slim)) DCARD.set(c.id, c);
    then();
  }
}
function friendTile(d) {
  const I = deckInfo(d, new Map()),
    c = deckCover(d, I),
    art = c ? artOf(c.img) : "",
    fr = d.cols.length ? d.cols.map(k => DCOL[k]) : ["#8d8ca0"],
    worth = I.rows.map(r => [regular(r.c), r.n]).filter(([v]) => v != null);
  return `<button type="button" class="dcard${d.retired ? " dret" : ""}" data-fd="${esc(d.id)}" data-fby="${esc(d.by)}" style="--f1:${fr[0]};--f2:${fr[fr.length - 1]}"><span class="dart">${art ? `<span class="dimg"><img src="${esc(art)}" alt="" loading="lazy"></span>` : ""}<span class="dpips">${d.cols.map(k => msym(k)).join("") || '<span class="dcless">Colourless</span>'}</span></span><span class="nm">${esc(d.name)}</span><span class="meta">${d.retired ? `Retired ${retiredOn(d)}` : `${esc(nameOf(d.by))} · ${I.total} cards`}</span>${worth.length ? `<span class="dprice">${gbp(worth.reduce((a, [v, n]) => a + v * n, 0))}</span>` : ""}</button>`;
}
let fdkAsked = false;
function drawFriendDecks() {
  const box = $("dkFriends");
  if (!box) return;
  const ids = friendIds(),
    l = friendDecks()
      .filter(d => ids.includes(d.by) && !d.retired)
      .sort((a, b) => nameOf(a.by).localeCompare(nameOf(b.by)) || b.updated - a.updated);
  box.innerHTML = l.length
    ? `<h3 style="font-family:var(--disp);margin:24px 0 0">Friends' decks</h3><p class="meta" style="margin:4px 0 0">To look through, not to change.</p><div class="dlist">${l.map(friendTile).join("")}</div>`
    : "";
  if (!l.length || fdkAsked) return;
  fdkAsked = true;
  needCards(l, drawFriendDecks)
    .catch(() => {})
    .finally(() => (fdkAsked = false));
}
async function openFriendDeck(by, id) {
  /* your own deck, noted on a game: open the real thing */
  if (by === (user ? user.id : "")) {
    const d = D.list.find(x => x.id === id);
    if (!d) return;
    DK = JSON.parse(JSON.stringify(d));
    if (!$("deckDlg").open) $("deckDlg").showModal();
    drawDeck();
    $("deckView").scrollTop = 0;
    return;
  }
  const d = friendDecks().find(x => x.by === by && x.id === id);
  if (!d) return;
  FDV = d;
  $("fdBack").textContent = FDL ? `‹ ${nameOf(by)}'s decks` : $("playDlg").open ? "‹ Game log" : "‹ Decks";
  if (!$("fdDlg").open) $("fdDlg").showModal();
  drawFriendDeck();
  $("fdView").scrollTop = 0;
  /* they may have changed it since the page loaded */
  try {
    const rows = ok(await db.from("games").select("id,data").eq("user_id", by).eq("id", id).limit(1));
    if (FDV !== d) return;
    if (rows.length) {
      const l = FDK;
      keepFriendDecks(by, rows);
      const now = FDK.find(x => x.by === by && x.id === id);
      FDK = l.map(x => (x === d && now ? now : x));
      if (now) FDV = now;
      drawFriendDeck();
    }
  } catch (e) {}
  const cur = FDV;
  needCards([cur], () => FDV === cur && drawFriendDeck()).catch(() => {});
}
/* Everything one friend has saved, from the Friends screen. The same popup then shows a deck, with a way back to the list. */
async function openFriendDecks(fid) {
  FDL = fid;
  FDV = null;
  $("fdDlg").showModal();
  drawFriendList(true);
  await loadFriendDecks().catch(() => {});
  drawFriendList();
  if (FDL !== fid) return;
  needCards(
    friendDecks().filter(d => d.by === fid),
    () => drawFriendList()
  ).catch(() => {});
}
function drawFriendList(loading) {
  if (!FDL || FDV || !$("fdDlg").open) return;
  const all_ = friendDecks()
      .filter(d => d.by === FDL)
      .sort((a, b) => b.updated - a.updated),
    l = all_.filter(d => !d.retired),
    old = all_.filter(d => d.retired),
    who = nameOf(FDL);
  $("fdBack").textContent = "‹ Friends";
  $("fdTitle").textContent = `${who}'s decks`;
  $("fdView").innerHTML = all_.length
    ? `<p class="meta" style="margin:0">${plural(all_.length, "deck")} to look through, not to change.</p>${l.length ? `<div class="dlist">${l.map(friendTile).join("")}</div>` : ""}${old.length ? `<h3 class="dretsec">Retired decks <span class="meta">(${old.length})</span></h3><div class="dlist">${old.map(friendTile).join("")}</div>` : ""}`
    : `<p class="meta">${loading ? "Loading…" : `${esc(who)} hasn't saved any decks yet.`}</p>`;
}
const regular = c => (c ? (unit(c, c.finishes?.includes("nonfoil") ? "nonfoil" : c.finishes?.[0])?.v ?? null) : null);
function drawFriendDeck() {
  const d = FDV,
    v = $("fdView");
  if (!d || !$("fdDlg").open) return;
  const y = v.scrollTop,
    who = nameOf(d.by),
    P = pool(),
    I = deckInfo(d, new Map()),
    mx = Math.max(1, ...I.curve),
    basics = "WUBRG".split("").filter(c => d.lands[c]),
    nBasic = basics.reduce((a, c) => a + d.lands[c], 0);
  $("fdTitle").textContent = d.name;
  d.cards.forEach((o, k) => {
    const e = regular(I.rows[k].c);
    Object.assign(I.rows[k], { k: "d:" + k, val: { n: o.n, best: e, sum: e == null ? null : e * o.n } });
  });
  const row = r => {
      const c = r.c,
        mine = P.get(fname(r.name))?.owned || 0,
        why = [c ? (isLand(c) ? landWhy(c) : c.job || c.type) : "", c && !isLand(c) ? `${+c.cmc || 0} mana` : ""];
      if (c && isLand(c) && !(c.pm || []).some(x => x !== "C")) why[0] = "Land";
      return `<div class="drow hasval">${c && c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<button type="button" class="t" data-fz="${r.k}"><b>${esc(r.name)}</b><span class="why">${dots(`${esc(why.filter(Boolean).join(" · "))}${mine ? ` <span class="up">✓ you own ${mine}</span>` : ""}`)}</span></button><span class="dval">${valTxt(r.val)}</span><span class="fdn">×${r.n}</span></div>`;
    },
    sec = (t, l) =>
      l.length
        ? `<div class="dsec"><h3>${t} <span class="meta">(${l.reduce((a, r) => a + r.n, 0)})</span></h3>${l.map(row).join("")}</div>`
        : "",
    byVal = I.rows.slice().sort((a, b) => (b.val.best ?? -1) - (a.val.best ?? -1) || a.name.localeCompare(b.name)),
    dear = byVal.filter(r => r.val.best != null),
    cre = I.rows.filter(r => r.c && /\bCreature\b/.test(r.c.type) && !isLand(r.c)),
    sp = I.rows.filter(r => !(r.c && (/\bCreature\b/.test(r.c.type) || isLand(r.c)))),
    side = (d.side || []).map((o, k) => {
      const c = DCARD.get(o.cid) || null,
        e = regular(c);
      return { ...o, c, k: "s:" + k, val: { n: o.n, best: e, sum: e == null ? null : e * o.n } };
    }),
    basicRows = basics
      .map(
        c =>
          `<div class="drow"><span class="lsym">${msym(c)}</span><span class="t"><b>${BASIC[c]}</b><span class="why">${dots(`Basic land for ${CNAME[c].toLowerCase()} mana`)}</span></span><span class="fdn">×${d.lands[c]}</span></div>`
      )
      .join("");
  v.innerHTML = `<p class="meta" style="margin:0"><b class="fdwho">${esc(who)}'s deck</b>${d.retired ? ` · retired ${retiredOn(d)}` : ""} · read only · ${I.total} cards: ${I.spells} spells + ${I.lands} lands</p>
    <div class="dstats"><div><div class="meta">Mana curve</div><div class="curve">${I.curve.map((k, i) => `<div><span>${k || ""}</span><i style="height:${(k / mx) * 70}px"></i>${i === 6 ? "6+" : i}</div>`).join("")}</div></div>
      <div><div class="meta">Makeup</div><table style="width:100%;font-size:14px">${[
        ...Object.entries(I.types).filter(([, k]) => k),
        ["Removal", I.rem],
        ["Card draw", I.draw],
        ["Ramp", I.ramp],
        ["Average mana value", I.avg.toFixed(1)],
      ]
        .map(([t, k]) => `<tr><td>${t}</td><td style="text-align:right">${k}</td></tr>`)
        .join("")}</table></div></div>
    ${strengthHtml(d, I)}
    ${dear.length ? `<div class="dworthbar"><p>Deck value <b>${gbp(dear.reduce((a, r) => a + r.val.sum, 0))}</b> · most valuable: <b>${esc(dear[0].name.split(" // ")[0])}</b> <span class="meta">(regular prices, basic lands not counted)</span></p><div class="seg" role="group" aria-label="Sort the list"><button type="button" data-fsort="type" aria-pressed="${DKSORT === "type"}">By type</button><button type="button" data-fsort="value" aria-pressed="${DKSORT === "value"}">By value</button></div></div>` : ""}
    ${DKSORT === "value" ? sec("Cards by value", byVal) : sec("Creatures", cre) + sec("Spells", sp)}
    ${
      DKSORT === "value"
        ? nBasic
          ? `<div class="dsec"><h3>Basic lands <span class="meta">(${nBasic})</span></h3>${basicRows}</div>`
          : ""
        : I.lands
          ? `<div class="dsec"><h3>Lands <span class="meta">(${I.lands})</span></h3>${I.lrows.map(row).join("")}${basicRows}</div>`
          : ""
    }
    ${sec("Sideboard", side)}`;
  v.scrollTop = y;
}
$("fdBack").onclick = () => {
  if (!FDV || !FDL) return $("fdDlg").close();
  FDV = null;
  drawFriendList();
  $("fdView").scrollTop = 0;
};
$("fdDlg").addEventListener("close", () => {
  FDV = null;
  FDL = "";
});
document.addEventListener("click", e => {
  const b = e.target.closest?.("[data-fd]");
  if (b) openFriendDeck(b.dataset.fby, b.dataset.fd);
});
$("fdView").onclick = e => {
  const b = e.target.closest("button"),
    d = FDV;
  if (!b || !d) return;
  if (b.dataset.fsort) {
    DKSORT = b.dataset.fsort;
    lsSet("spellbinder.deckSort", DKSORT);
    drawFriendDeck();
    $("fdView").querySelector(`[data-fsort="${DKSORT}"]`)?.focus();
    return;
  }
  if (!b.dataset.fz) return;
  const [kind, k] = b.dataset.fz.split(":"),
    items = (kind === "s" ? d.side : d.cards).map(o => {
      const c = DCARD.get(o.cid);
      return c ? { card: c, finish: "nonfoil", qty: 0 } : null;
    });
  if (!items[+k]) return;
  zf = items.filter(Boolean);
  zi = zf.indexOf(items[+k]);
  zWho = nameOf(d.by);
  eBack = false;
  drawZoom();
  $("zoomDlg").showModal();
  fitZoom();
};
