/* "Since you were last here", and loading play data once prices are fresh.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* ---------- Since you were last here ---------- */
const sKey = () => "spellbinder.since." + (user ? user.id : "guest");
/* when the last summary was shown from: what counts as "new since you were last here" on the screens it links to */
const sinceFrom = () => {
  try {
    return +JSON.parse(lsGet(sKey()) || "{}").from || 0;
  } catch (e) {
    return 0;
  }
};
async function sinceCheck() {
  let prev = null;
  try {
    prev = JSON.parse(lsGet(sKey()) || "null");
  } catch (e) {}
  const o = own(),
    vals = {};
  for (const i of o) {
    const v = calc(i).value;
    if (v != null) vals[i.id] = v;
  }
  const total = Object.values(vals).reduce((a, b) => a + b, 0),
    hits = wishes()
      .filter(i => hit(i, calc(i)))
      .map(i => i.id);
  const nb = BG ? Object.keys(BG).length : 0,
    now = { at: Date.now(), from: prev?.from || prev?.at || 0, total, vals, hits, nb };
  if (prev && Date.now() - prev.at > 3 * 36e5 && o.length) {
    now.from = prev.at;
    const L = [],
      d = total - prev.total;
    if (Math.abs(d) >= 0.05 && prev.total > 0)
      L.push(
        `Your collection is ${d > 0 ? "up" : "down"} <b class="${d > 0 ? "up" : "down"}">${gbp(Math.abs(d))}</b> (${d > 0 ? "+" : "−"}${Math.abs((d / prev.total) * 100).toFixed(1)}%), now ${gbp(total)}.`
      );
    const mv = o
      .filter(i => prev.vals[i.id] != null && vals[i.id] != null)
      .map(i => ({ i, d: vals[i.id] - prev.vals[i.id], p: prev.vals[i.id] }))
      .filter(x => Math.abs(x.d) >= 0.25 && x.p > 0 && Math.abs(x.d / x.p) >= 0.1)
      .sort((a, b) => Math.abs(b.d) - Math.abs(a.d))
      .slice(0, 3);
    for (const x of mv)
      L.push(
        `${esc(x.i.card.name)} ${x.d > 0 ? "▲" : "▼"} <b class="${x.d > 0 ? "up" : "down"}">${gbp(Math.abs(x.d))}</b> (${x.d > 0 ? "+" : "−"}${Math.abs((x.d / x.p) * 100).toFixed(0)}%)`
      );
    for (const id of hits.filter(h => !(prev.hits || []).includes(h))) {
      const i = S.items.find(z => z.id === id);
      if (i) L.push(`⭐ ${esc(i.card.name)} is at or below your target (${gbp(eachOf(i, calc(i)))})`);
    }
    if (db && user)
      for (const f of FR.in) {
        const n = copies(await friendAdds(f, prev.at).catch(() => []));
        for (const e of friendPacks(f)
          .filter(x => x.at > prev.at)
          .slice(0, 3))
          L.push(
            `<button type="button" class="slink" data-pkgo="${esc(e.id)}">${e.box ? "🎁" : "📦"} ${esc(nameOf(f))} opened a ${esc(packTitle(e))} ${esc(e.type.toLowerCase())} worth ${gbp(packVal(e, false))} ›</button>`
          );
        if (n)
          L.push(
            `<button type="button" class="slink" data-snew="${esc(f)}">${esc(nameOf(f))} added ${plural(n, "card")} ›</button>`
          );
      }
    if (prev.nb != null && nb > prev.nb)
      L.push(
        `<button type="button" class="slink" data-sbdg="1">🏆 You unlocked ${plural(nb - prev.nb, "new badge")} ›</button>`
      );
    if (L.length) {
      const h = Math.round((Date.now() - prev.at) / 36e5),
        ago =
          h < 24
            ? `${h} hour${h === 1 ? "" : "s"} ago`
            : `${Math.round(h / 24)} day${Math.round(h / 24) === 1 ? "" : "s"} ago`;
      const el = $("since");
      el.innerHTML = `<button type="button" class="x" aria-label="Dismiss">✕</button><h2>Since you were last here <span class="meta" style="font-weight:500">· ${ago}</span></h2><ul>${L.map(x => `<li>${x}</li>`).join("")}</ul>`;
      el.hidden = false;
      el.onclick = e => {
        const b = e.target.closest("button");
        if (!b || b.dataset.pkgo) return;
        if (b.dataset.snew) openNewCards(b.dataset.snew);
        else if (b.dataset.sbdg) {
          bdgNew = prev.at;
          $("badgeBtn").click();
        } else el.hidden = true;
      };
    }
  }
  lsSet(sKey(), JSON.stringify(now));
}

/* after prices are fresh: load play data quietly, then badges and the since-you-were-here card */
/* On load the page starts as a guest while Supabase restores the saved sign-in in the background.
   Badges wait until that's settled, or a signed-in person gets judged (and celebrated) as a guest first. */
let authKnown = !db;
let afterTok = 0;
async function afterFresh() {
  const t = ++afterTok;
  $("since").hidden = true;
  badgesReady = false;
  try {
    if (db && user) await loadFriends().catch(() => {});
    await loadDecks().catch(() => {});
    await loadGames().catch(() => {});
    await loadPacks().catch(() => {});
    if (!SETS) await loadSets()?.catch?.(() => {});
    await loadBadgeStore();
  } catch (e) {}
  if (t !== afterTok || !authKnown) return;
  badgesReady = true;
  checkBadges();
  await sinceCheck().catch(() => {});
}
