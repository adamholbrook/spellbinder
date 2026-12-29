/* Card explanations: rules text, keywords in plain English, official rulings.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* Card explanations: rules text, keywords in plain English (02-keywords.js), official rulings */
const sym = t =>
  esc(t).replace(/\{([^}]{1,6})\}/g, (m, x) => {
    const f = x.replace(/\//g, "").toUpperCase();
    return /^[0-9A-Z½∞]{1,4}$/.test(f)
      ? `<img class="ms" src="https://svgs.scryfall.io/card-symbols/${f}.svg" alt="{${esc(x)}}" title="{${esc(x)}}">`
      : m;
  });
const ORC = new Map();
let rulesTok = 0;
async function drawRules() {
  const box = $("eRules"),
    c = cur && cur.card,
    tok = ++rulesTok;
  if (!box) return;
  box.innerHTML = "";
  if (!c || !/^[0-9a-f-]{36}$/i.test(c.id)) return;
  box.innerHTML = '<p class="meta">Loading what it does…</p>';
  try {
    let d = ORC.get(c.id);
    if (!d) {
      const j = await api("/cards/" + c.id);
      d = {
        faces:
          j.card_faces && !j.oracle_text
            ? j.card_faces.map(f => ({
                n: f.name,
                t: f.oracle_text || "",
                pt: f.power != null ? f.power + "/" + f.toughness : f.loyalty ? "Loyalty " + f.loyalty : "",
              }))
            : [
                {
                  n: "",
                  t: j.oracle_text || "",
                  pt: j.power != null ? j.power + "/" + j.toughness : j.loyalty ? "Loyalty " + j.loyalty : "",
                },
              ],
        kw: j.keywords || [],
        cost: j.mana_cost || j.card_faces?.[0]?.mana_cost || "",
        cmc: j.cmc,
        rulings: j.rulings_uri ? null : [],
      };
      ORC.set(c.id, d);
    }
    if (tok !== rulesTok) return;
    const kws = d.kw.map(k => k.toLowerCase());
    box.innerHTML =
      `<h3>What it does</h3>${d.cost ? `<p class="meta">Costs ${sym(d.cost)} · mana value ${+d.cmc || 0}</p>` : ""}` +
      d.faces
        .map(
          f =>
            `${f.n && d.faces.length > 1 ? `<div class="face">${esc(f.n)}</div>` : ""}<p class="ot">${sym(f.t) || '<span class="meta">No rules text.</span>'}${f.pt ? `\n<span class="meta">${esc(f.pt)}</span>` : ""}</p>`
        )
        .join("") +
      (kws.length
        ? `<div class="meta">Tap a keyword to see what it means:</div><div class="kws">${kws.map(k => `<button type="button" data-kw="${esc(k)}" aria-pressed="false">${esc(k[0].toUpperCase() + k.slice(1))}</button>`).join("")}</div><div class="kwx" id="kwx" hidden></div>`
        : "") +
      `<details id="rulD"><summary>Official rulings</summary><div id="rulL" class="meta">Loading…</div></details>`;
    $("rulD").ontoggle = async () => {
      if ($("rulD").open) flag("rulings", c.id);
      if (!$("rulD").open || d.rulings) return showRul(d);
      try {
        const j = await api("/cards/" + c.id + "/rulings");
        d.rulings = (j.data || []).map(r => ({ d: r.published_at, t: r.comment }));
      } catch (e) {
        if (offline()) return void ($("rulL").textContent = needNet("Rulings you haven't opened before"));
        d.rulings = [];
      }
      if (tok === rulesTok) showRul(d);
    };
  } catch (e) {
    if (tok === rulesTok)
      box.innerHTML = offline()
        ? `<h3>What it does</h3>${c.job ? `<p class="ot">${esc(c.job)}</p>` : ""}<p class="meta">You're offline, so that's the short version. The full rules text needs a connection for cards you haven't opened before.</p>`
        : '<p class="meta">Couldn\'t load the rules text right now.</p>';
  }
}
function showRul(d) {
  $("rulL").innerHTML =
    d.rulings && d.rulings.length
      ? `<ul>${d.rulings.map(r => `<li>${sym(r.t)} <span class="meta">(${esc(r.d)})</span></li>`).join("")}</ul>`
      : "No official rulings for this card.";
}
$("eRules").onclick = e => {
  const b = e.target.closest("[data-kw]");
  if (!b) return;
  const on = b.getAttribute("aria-pressed") !== "true";
  $("eRules")
    .querySelectorAll("[data-kw]")
    .forEach(x => x.setAttribute("aria-pressed", "false"));
  const x = $("kwx");
  if (!on) {
    x.hidden = true;
    return;
  }
  b.setAttribute("aria-pressed", "true");
  const k = b.dataset.kw;
  try {
    const seen = new Set(JSON.parse(lsGet("spellbinder.kwseen") || "[]"));
    seen.add(k);
    lsSet("spellbinder.kwseen", JSON.stringify([...seen].slice(0, 200)));
    queueBadges();
  } catch (e) {}
  x.hidden = false;
  x.innerHTML = `<b>${esc(k[0].toUpperCase() + k.slice(1))}:</b> ${sym(kwFor(k)?.text || "No simple explanation for this one yet. The rulings below, or the card's own text, explain how it works.")}`;
};
