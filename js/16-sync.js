/* Syncing with your account.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
let syncTries = 0,
  syncAgain = 0;
/* Send queued changes, then take the account's copy as the truth */
function sync() {
  if (!db || !user) return syncing;
  return (syncing = syncing.then(async () => {
    if (!user) return;
    const id = user.id,
      mine = S;
    if (navigator.onLine === false) {
      drawNet();
      return status("You're offline. Changes are kept here and will sync when you're back.");
    }
    status("Syncing…");
    try {
      const sent = Object.entries(mine.pending);
      const puts = sent
        .filter(([k, p]) => p.op === "put")
        .map(([k]) => mine.items.find(i => i.id === k))
        .filter(Boolean)
        .map(i => ({ user_id: id, id: i.id, data: i }));
      const dels = sent.filter(([k, p]) => p.op === "del").map(([k]) => k);
      for (let i = 0; i < puts.length; i += 200) ok(await db.from("cards").upsert(puts.slice(i, i + 200)));
      for (let i = 0; i < dels.length; i += 100)
        ok(
          await db
            .from("cards")
            .delete()
            .eq("user_id", id)
            .in("id", dels.slice(i, i + 100))
        );
      if (S !== mine) return;
      for (const [k, p] of sent) if (S.pending[k]?.n === p.n) delete S.pending[k];
      const rows = await all("cards", "id,data", id, "id"),
        hist = await all("history", "d,v", id, "d");
      if (S !== mine) return;
      const local = new Map(S.items.map(i => [i.id, i])),
        next = new Map();
      for (const r of rows) {
        const it = r.data,
          l = local.get(r.id);
        if (l && (l.card.at || 0) > (it.card.at || 0)) it.card = l.card;
        next.set(r.id, it);
      }
      for (const [k, p] of Object.entries(S.pending)) {
        if (p.op === "del") next.delete(k);
        else if (local.has(k)) next.set(k, local.get(k));
      }
      S.items = [...next.values()];
      const days = new Map(S.history.map(h => [h.d, h.v]));
      for (const h of hist) days.set(h.d, +h.v);
      S.history = [...days].map(([d, v]) => ({ d, v })).sort((a, b) => a.d.localeCompare(b.d));
      snapshot();
      persist();
      render();
      if (S.history.length)
        ok(await db.from("history").upsert(S.history.slice(-1).map(h => ({ user_id: id, d: h.d, v: h.v }))));
      syncTries = 0;
      status("Synced at " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }));
    } catch (e) {
      const expired = /jwt/i.test(e.message || "") || /^PGRST30/.test(e.code || "");
      status(
        `Not synced: ${expired ? "your sign-in is still being renewed" : e.message || "connection problem"}. Changes are kept here and will retry.`
      );
      persist();
      /* try again by itself a few times before saying anything: just after waking up, the signal is often seconds away */
      clearTimeout(syncAgain);
      if (navigator.onLine !== false && syncTries++ < 3) syncAgain = setTimeout(sync, syncTries * 5000);
      else if (!$("authDlg").open && !offline()) toast("Couldn't sync. Open your account for details.");
    }
  }));
}
const guestCards = () => read(KEY).items.filter(i => !i.example);
function account() {
  $("accBtn").textContent = user ? "Account" : "Sign in";
  $("accBtn").classList.toggle("in", !!user);
  $("friendsBtn").hidden = !user || !db;
  $("authForm").hidden = !!user;
  $("signedIn").hidden = !user;
  $("who").textContent = user ? "Signed in as " + user.email : "";
  $("syncMsg").textContent = syncState;
  $("where").textContent = user
    ? "Your collection is saved to your account."
    : "Your collection is saved in this browser only, so download a backup now and then.";
  const n = user ? guestCards().length : 0;
  $("banner").hidden = !n;
  $("bannerText").textContent =
    `${n} card ${n === 1 ? "entry is" : "entries are"} saved in this browser but not in your account.`;
}
async function freshen() {
  await loadFx();
  await sync();
  const m = dedupe(),
    b = ensureBase();
  if (m || b) changed();
  if (m) toast(`Merged ${m} duplicate entr${m > 1 ? "ies" : "y"}`);
  render();
  if (
    !offline() &&
    S.items.length &&
    (Date.now() - S.updated > 864e5 || S.items.some(i => !i.card.roles || !i.card.pm || i.card.rv !== ROLE_V))
  )
    await refresh(false);
  else if (S.items.length) {
    snapshot();
    persist();
    render();
  }
  afterFresh();
}
function switchUser(u) {
  if ((u?.id || null) === (user?.id || null)) return;
  document
    .querySelectorAll(
      "#editDlg[open],#friendDlg[open],#cmpDlg[open],#playDlg[open],#deckDlg[open],#fishDlg[open],#setDlg[open],#packDlg[open],#badgeDlg[open],#preDlg[open],#newDlg[open],#unfDlg[open],#fdDlg[open]"
    )
    .forEach(d => d.close());
  D = { list: [], loaded: false };
  DK = null;
  FDK = [];
  FDV = null;
  FDL = "";
  G = { mine: [], friends: [], loaded: false, err: "" };
  GF = null;
  PK = { list: [], friends: [], loaded: false };
  PN = PKV = PKG = null;
  pkFrom = "";
  PRE = { idx: null, idxErr: "", added: [], loaded: false };
  PV = null;
  BG = null;
  badgesReady = false;
  bdgQ = [];
  $("since").hidden = true;
  FR = { me: "", in: [], out: [], names: {} };
  const fx = S.fx;
  user = u;
  S = read(storeKey());
  S.fx = S.fx || fx;
  syncState = "";
  $("source").value = S.source;
  account();
  render();
  drawNet();
  drawInstall();
  freshen();
}
$("accBtn").hidden = !db;
$("accBtn").onclick = () => {
  account();
  $("authDlg").showModal();
};
async function auth(create) {
  if (!$("authForm").reportValidity()) return;
  const cred = { email: $("email").value.trim(), password: $("pass").value };
  $("authMsg").textContent = create ? "Creating account…" : "Signing in…";
  $("signIn").disabled = $("signUp").disabled = true;
  try {
    const d = ok(
      create
        ? await db.auth.signUp({ ...cred, options: { emailRedirectTo: location.origin + location.pathname } })
        : await db.auth.signInWithPassword(cred)
    );
    if (d.session) {
      $("pass").value = "";
      $("authMsg").textContent = "";
      $("authDlg").close();
      switchUser(d.session.user);
    } else $("authMsg").textContent = "Check your email for a confirmation link, then sign in.";
  } catch (e) {
    $("authMsg").textContent = offline()
      ? "You're offline. Signing in needs a connection."
      : e.message || "Couldn't reach the account service.";
  } finally {
    $("signIn").disabled = $("signUp").disabled = false;
  }
}
$("authForm").onsubmit = e => {
  e.preventDefault();
  auth(false);
};
$("signUp").onclick = () => auth(true);
$("syncNow").onclick = () => sync();
let leaving = false;
$("signOut").onclick = async () => {
  await sync();
  const waiting = Object.keys(S.pending).length + (user ? outbox(user.id).length : 0);
  if (waiting && !leaving) {
    leaving = true;
    status("Some changes haven't synced. They'll stay on this device. Press Sign out again to continue.");
    return;
  }
  const key = storeKey(),
    clean = !waiting,
    uid0 = user.id;
  const { error } = await db.auth.signOut({ scope: "local" });
  if (error) {
    status("Couldn't sign out: " + error.message);
    return;
  }
  leaving = false;
  $("authDlg").close();
  switchUser(null);
  if (clean) dropOffline(uid0);
  if (clean)
    try {
      localStorage.removeItem(key);
    } catch (e) {}
};
$("copyBtn").onclick = () => {
  const g = read(KEY),
    have = new Set(S.items.map(i => i.id));
  for (const it of g.items.filter(i => !i.example)) {
    if (!have.has(it.id)) {
      S.items.push(it);
      queue(it.id, "put");
    }
  }
  changed();
  g.items = g.items.filter(i => i.example);
  g.history = [];
  try {
    localStorage.setItem(KEY, JSON.stringify(g));
  } catch (e) {}
  account();
  toast("Copied into your account");
};
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) sync();
});
window.addEventListener("online", () => sync());

$("chart").onclick = e => {
  const b = e.target.closest("[data-r]");
  if (b) {
    range = b.dataset.r;
    lsSet("spellbinder.range", range);
    drawChart();
  }
};
$("brkSeg").onclick = e => {
  const b = e.target.closest("[data-b]");
  if (b) {
    brk = b.dataset.b;
    lsSet("spellbinder.brk", brk);
    renderInsights();
  }
};
$("movList").onclick = e => {
  const b = e.target.closest("[data-id]");
  const it = b && S.items.find(i => i.id === b.dataset.id);
  if (it) openEdit(it);
};
$("mode").onchange = () => {
  mode = $("mode").value;
  $("tagSel").value = "";
  bIdx = 0;
  render();
};
$("view").value = view;
$("view").onchange = () => {
  view = $("view").value;
  if (view === "binder") flag("binder");
  if (view === "sets") setFilter = "";
  lsSet("spellbinder.view", view);
  bIdx = 0;
  render();
};
$("spread").onclick = e => {
  const b = e.target.closest("[data-id]");
  const it = b && S.items.find(i => i.id === b.dataset.id);
  if (it) openEdit(it);
};
$("bPrev").onclick = () => {
  bAnim = true;
  bIdx--;
  renderBinder();
};
$("bNext").onclick = () => {
  bAnim = true;
  bIdx++;
  renderBinder();
};
matchMedia("(min-width:900px)").addEventListener("change", () => renderBinder());
document.addEventListener("keydown", e => {
  if (
    view !== "binder" ||
    document.querySelector("dialog[open]") ||
    /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) ||
    !/^Arrow(Left|Right)$/.test(e.key)
  )
    return;
  bAnim = true;
  bIdx += e.key === "ArrowLeft" ? -1 : 1;
  renderBinder();
});
