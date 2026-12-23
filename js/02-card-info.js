/* Card explanations: rules text, keywords in plain English, official rulings.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* Card explanations: rules text, keywords in plain English, official rulings */
const GLOSS = {
  flying: "Can only be blocked by creatures with flying or reach.",
  reach: "Can block creatures with flying.",
  vigilance: "Attacking doesn't tap this creature, so it can still block on your opponent's turn.",
  haste: "Can attack (and use tap abilities) the turn it comes into play, instead of waiting a turn.",
  trample: "If it deals more damage than needed to kill its blockers, the extra goes through to the player.",
  deathtouch: "Any amount of damage it deals to a creature is enough to destroy that creature.",
  lifelink: "Damage it deals also gains you that much life.",
  "first strike":
    "Deals its combat damage before creatures without first strike, so it can kill a blocker before being hit back.",
  "double strike": "Deals combat damage twice: once in the first-strike step, then again normally.",
  menace: "Can't be blocked except by two or more creatures.",
  defender: "Can't attack.",
  hexproof: "Your opponents can't target it with spells or abilities. You still can.",
  shroud: "Nobody can target it, not even you.",
  indestructible:
    "Damage and 'destroy' effects don't kill it. It can still be exiled, sacrificed or shrunk to 0 toughness.",
  flash: "You can cast it at any time you could cast an instant, even on your opponent's turn.",
  ward: "Whenever an opponent targets it, they must pay the ward cost or their spell or ability is countered.",
  protection: "Can't be blocked, targeted, damaged or enchanted by anything with the named quality.",
  prowess: "Gets +1/+1 until end of turn whenever you cast a spell that isn't a creature.",
  equip: "Pay the cost to attach this Equipment to a creature you control. Only when you could cast a sorcery.",
  enchant: "Says what this Aura can be attached to.",
  scry: "Look at that many cards from the top of your library, then put any of them on the bottom and the rest back on top in any order.",
  surveil:
    "Look at that many cards from the top of your library, then put any into your graveyard and the rest back on top in any order.",
  mill: "Put that many cards from the top of a library into its owner's graveyard.",
  fight: "Each creature deals damage equal to its power to the other.",
  flashback: "You can cast it again from your graveyard by paying the flashback cost, then it's exiled.",
  kicker: "An optional extra cost you can pay when casting for a bonus effect.",
  cycling: "Pay the cycling cost and discard this card to draw a card.",
  landfall: "Triggers whenever a land enters the battlefield under your control.",
  convoke: "Your creatures can help cast this: tap one to pay for {1} or one mana of its colour.",
  cascade:
    "When you cast it, reveal cards from the top of your library until you hit a cheaper nonland card. You may cast that card for free.",
  adapt: "If it has no +1/+1 counters, put that many +1/+1 counters on it.",
  explore:
    "Reveal the top card of your library. If it's a land, put it in your hand. Otherwise put a +1/+1 counter on this creature, and you may put the card in your graveyard.",
  treasure: "A Treasure is a token you can sacrifice to add one mana of any colour.",
  food: "A Food is a token you can pay {2}, tap and sacrifice to gain 3 life.",
  investigate: "Create a Clue token. You can pay {2} and sacrifice it to draw a card.",
  proliferate: "Choose any number of things that have counters, and give each one more of a counter it already has.",
  transform: "Turn this double-faced card over to its other side.",
  partner: "In Commander, you can have two commanders if both have partner.",
  escape: "You can cast it from your graveyard by paying the escape cost and exiling other cards from your graveyard.",
  affinity: "Costs {1} less for each of the named thing you control.",
  delve: "Each card you exile from your graveyard while casting it pays for {1}.",
  crew: "Tap creatures with that much total power to turn this Vehicle into a creature until end of turn.",
  "mana value": "The total amount of mana in a card's cost. {2}{G} has mana value 3.",
  storm: "When you cast it, copy it for each other spell cast before it this turn.",
  infect:
    "Deals damage to creatures as -1/-1 counters and to players as poison counters. Ten poison counters and a player loses.",
  toxic:
    "Players dealt combat damage by it also get that many poison counters. Ten poison counters and a player loses.",
  "split second": "While it's on the stack, nobody can cast spells or use most abilities.",
  ninjutsu:
    "Return an unblocked attacker you control to your hand and put this onto the battlefield tapped and attacking.",
  teamwork: "An extra cost: tap creatures you control with the listed total power for a bonus.",
  "power-up": "An ability you can only activate once. It costs less on the turn this creature entered.",
  backup:
    "When it enters, put that many +1/+1 counters on target creature. If that's another creature, it also gains this creature's abilities this turn.",
  ascend: "If you control ten or more permanents, you get the city's blessing for the rest of the game.",
  bargain: "You may sacrifice an artifact, enchantment or token as you cast this for a bonus.",
  "living weapon": "When this Equipment enters, create a 0/0 Germ token and attach this to it.",
  "start your engines!":
    "You get a speed of 1 if you have none. Once each turn, when an opponent loses life, your speed goes up, to a maximum of 4.",
  offspring: "Pay the offspring cost as you cast it to also get a 1/1 token copy.",
  exhaust: "An ability you can activate only once.",
  gift: "You may promise an opponent a gift as you cast this. If you do, they get it and you get a bonus.",
};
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
      `<h4>What it does</h4>${d.cost ? `<p class="meta">Costs ${sym(d.cost)} · mana value ${+d.cmc || 0}</p>` : ""}` +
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
        ? `<h4>What it does</h4>${c.job ? `<p class="ot">${esc(c.job)}</p>` : ""}<p class="meta">You're offline, so that's the short version. The full rules text needs a connection for cards you haven't opened before.</p>`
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
  x.innerHTML = `<b>${esc(k[0].toUpperCase() + k.slice(1))}:</b> ${sym(GLOSS[k] || "No simple explanation for this one yet. The rulings below, or the card's own text, explain how it works.")}`;
};
