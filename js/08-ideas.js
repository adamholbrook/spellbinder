/* Help building a deck: asking in your own words, "What can I build?", your own AI, and changing a deck with a tap.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
let DKPAGE = "", // "ideas" or "ai": a page of its own in the Decks window
  IDEAS = null, // {sig, list}: what "What can I build?" found, kept until your cards change
  IDSRC = "own", // whose cards the ideas use: "own", "both" or "wish". Always starts at "own", whatever the builder was last set to
  DKSWAP = "", // "on" while choosing a card to swap, then that card's name
  DKUNDO = null, // {id, cards, side, text}: the last tap's change, so it can be taken back
  AIQ = { want: "", cols: [], size: 60, play: "bal", answer: "", lvl: 2, lead: "" }; // lvl and lead: only for Commander
const backTo = () => (DK && DKPAGE === "ideas" ? "‹ Ideas" : "‹ Decks");

/* ---------- The ways in ---------- */
/* `small`: side by side with just their names, above a phone's list of decks */
function waysHtml(small) {
  if (!own().length) return "";
  const way = (k, ico, t, s) =>
    `<button type="button" class="dway" data-dpage="${k}"><span class="dwi" aria-hidden="true">${ico}</span><span><b>${t}</b><span class="meta">${s}</span></span><span class="dwgo" aria-hidden="true">›</span></button>`;
  return `<div class="dways${small ? " small" : ""}">${way("ideas", "✨", "What can I build?", "The best decks hiding in your cards")}${way("ai", "💬", "Ask your AI", "Take your cards to Gemini, ChatGPT or Claude")}</div>`;
}
/* The box that takes a sentence: colours and size it mentions are set on the form below, so you can see and change them */
let heard = { cols: "", size: 0, src: "", play: "" };
function setPlay(k) {
  dkForm.play = k;
  const v = $("deckView");
  v.querySelectorAll("[data-play]").forEach(b => b.setAttribute("aria-pressed", b.dataset.play === k));
  if (v.querySelector("[data-playd]")) v.querySelector("[data-playd]").textContent = PLAYS[k].d;
}
function heardAsk(e) {
  const a = ((dkForm.theme = e.target.value), readAsk(dkForm.theme));
  if (a.cols.join() !== heard.cols) {
    dkForm.cols = a.cols.slice();
    heard.cols = a.cols.join();
    $("deckView")
      .querySelectorAll("[data-pc]")
      .forEach(b => b.setAttribute("aria-pressed", dkForm.cols.includes(b.dataset.pc)));
  }
  if (a.size !== heard.size) {
    heard.size = a.size;
    dkForm.size = a.size || 60;
    $("dkSize").value = dkForm.size;
  }
  if ((a.play || "") !== heard.play) {
    heard.play = a.play || "";
    setPlay(a.play || "bal");
  }
  const src = JSON.stringify(a.src);
  if (a.src && src !== heard.src) {
    dkSrc = a.src; // for this deck; only pressing the buttons themselves is remembered
    const row = $("deckView").querySelector(".dbuild .srcs");
    if (row) row.outerHTML = srcToggles();
    $("dkGo").disabled = !srcOk();
  }
  heard.src = src;
  drawSays();
}
function drawSays() {
  const box = $("dkSays");
  if (!box) return;
  const t = dkForm.theme.trim(),
    a = t ? readAsk(t) : null;
  box.hidden = !a;
  if (!a) return;
  const odd = a.odd.length ? a.odd.map(w => `“${esc(w)}”`).join(" ") : "";
  box.innerHTML = `<b>I'll build:</b> ${esc(askSays(a, dkForm))}${
    odd
      ? `<span class="meta">${a.plan.length ? `I don't know ${odd}, so I'll leave that out.` : `I don't know ${odd}, so I'll look for it in card names and types.`}</span>`
      : ""
  }${dkForm.size === 100 && !a.around ? '<span class="meta">Next you pick who leads it.</span>' : ""}`;
}

/* ---------- Pages ---------- */
function openDeckPage(k, { want = { cols: [], plan: [] }, src = "own" } = {}) {
  DKPAGE = k;
  IDSRC = src;
  CMDW = want;
  CMDALL = false;
  CMDQ = "";
  aiFail = false;
  DK = null;
  if (k === "ai" && !AIQ.want && dkForm.theme)
    AIQ = { ...AIQ, want: dkForm.theme, cols: dkForm.cols.slice(), size: dkForm.size, play: dkForm.play };
  drawDeck();
  $("deckView").scrollTop = 0;
}
function drawDeckPage() {
  const v = $("deckView");
  if (v.dataset.page !== DKPAGE) v.innerHTML = "";
  v.dataset.deck = v.dataset.home = "";
  v.dataset.page = DKPAGE;
  delete v.dataset.dtab;
  $("deckDlg").classList.remove("indeck");
  saveBar();
  $("dkTitle").textContent = DKPAGE === "ideas" ? "What can I build?" : "Ask your AI";
  $("dkBack").hidden = false;
  $("dkBack").dataset.arm = "";
  $("dkBack").textContent = "‹ Decks";
  $("dkBack").onclick = () => {
    DKPAGE = "";
    drawDeck();
    v.scrollTop = 0;
  };
  if (DKPAGE === "ideas") drawIdeas();
  else drawAI();
}
const IDSRCS = { own: "My cards", both: "Both", wish: "Wishlist" };
const ideaFrom = () => (wishes().length ? IDSRC : "own"); // nothing wishlisted, nothing to choose
const ideaSrc = () => ({ own: ideaFrom() !== "wish", wish: ideaFrom() !== "own", any: false });
async function drawIdeas() {
  const v = $("deckView"),
    size = dkForm.size,
    from = ideaFrom(),
    sig = [size, from, unread(), ownSig(), from === "own" ? "" : wishes().map(i => i.card.name + i.qty)].join("|"),
    head = n =>
      `<div class="idhead"><p class="meta">${n}</p>${
        wishes().length
          ? `<div class="seg" role="group" aria-label="Use cards from">${Object.entries(IDSRCS)
              .map(([k, l]) => `<button type="button" data-idsrc="${k}" aria-pressed="${k === from}">${l}</button>`)
              .join("")}</div>`
          : ""
      }<div class="seg" role="group" aria-label="Deck size">${[60, 40, 100].map(k => `<button type="button" data-idsize="${k}" aria-pressed="${k === size}">${k === 100 ? "Commander" : k + " cards"}</button>`).join("")}</div></div>`,
    count = l => new Set(l.map(i => fname(i.card.name))).size,
    names = {
      own: `your ${plural(count(own()), "different card")}`,
      both: `your ${plural(count(own()), "different card")} and ${count(wishes())} on your wishlist`,
      wish: `the ${plural(count(wishes()), "different card")} on your wishlist`,
    }[from];
  const waiting = () =>
    patch(v, `${head(`Going through ${names}…`)}<div class="idbar"><i id="idBar" style="width:0"></i></div>`);
  if (size === 100) return drawLeaders(v, head, sig);
  if (IDEAS?.sig !== sig) {
    IDEAS = { sig, list: null };
    const mine = IDEAS;
    waiting();
    const list = await findIdeas(
      size,
      ideaSrc(),
      f => $("idBar") && ($("idBar").style.width = Math.round(f * 100) + "%")
    );
    if (IDEAS !== mine) return;
    mine.list = list;
    if (DK || DKPAGE !== "ideas" || dkForm.size !== size || !$("deckDlg").open) return; // looking at something else now
  }
  if (!IDEAS.list) return waiting(); // already on its way
  const { list } = IDEAS;
  patch(
    v,
    `${head(
      list.length ? `From ${names}, best first. Open one to look through it, change it and save it.` : `From ${names}.`
    )}${
      list.length
        ? `<div class="ideas">${list.map(ideaHtml).join("")}</div><p class="meta idfoot">${from === "own" ? "Each one uses only copies you own, so" : "Each one says what you'd still need to buy, and"} two ideas may want the same card. For something else, go back and say what you'd like to play.</p>`
        : from === "wish"
          ? `<div class="idnone"><p><b>Not quite enough on your wishlist for a full deck.</b></p><p class="meta">Try Both above, to mix it with the cards you own.</p></div>`
          : `<div class="idnone"><p><b>Not quite enough cards for a full deck yet.</b></p><p class="meta">${size === 60 ? "Try 40 cards above, which needs about 23 spells in one or two colours, or go" : "Go"} back and turn on "Cards I don't own" to see what to add.</p></div>`
    }`
  );
}
/* the few cards an idea is about: the ones that reward its theme, then the rarest */
function ideaStars(o) {
  const by = f =>
    (f.h[0]?.p ? 4 : 0) +
    (f.h[0]?.m ? 2 : 0) +
    ({ mythic: 3, rare: 2, uncommon: 1 }[f.c.rarity] || 0) +
    (f.leg ? 1 : 0);
  return o.d.cards
    .map(c => o.by.get(c.name))
    .filter(f => f?.c.img)
    .sort((a, b) => by(b) - by(a))
    .slice(0, 4);
}
function ideaHtml(o, i) {
  const { d, r, plan } = o,
    stars = ideaStars(o),
    fr = d.cols.map(k => DCOL[k]),
    art = artOf(stars[0]?.c.img),
    thin = thinOf(r, plan, d.size),
    need = deckNeeds(d);
  return `<button type="button" class="idea" data-idea="${i}" data-key="${esc(d.id)}" style="--f1:${fr[0] || "#8d8ca0"};--f2:${fr[fr.length - 1] || "#8d8ca0"}">
    <span class="idart">${art ? `<img src="${esc(art)}" alt="" loading="lazy">` : ""}<span class="dpips">${d.cols.map(msym).join("")}</span></span>
    <span class="idb"><b class="idn">${esc(d.name)}</b><span class="idt">${esc(ideaText(r, plan))}</span>
    <span class="idc" aria-hidden="true">${stars.map(f => `<img src="${esc(f.c.img)}" alt="" loading="lazy">`).join("")}</span>
    <span class="meta idk">${dots(`${plural(r.cre, "creature")} · ${r.rem} removal · ${r.draw} card draw`)}</span>
    ${thin.length ? `<span class="meta idthin">Could do with ${esc(thin.join(" and "))}</span>` : need.n ? "" : `<span class="meta idok">✓ Ready to play</span>`}${need.n ? `<span class="meta idneed">⭐ ${plural(need.n, "card")} to buy from your wishlist${need.gbp ? `, about ${gbp(need.gbp)}` : ""}</span>` : ""}</span></button>`;
}

/* ---------- Your own AI ---------- */
/* the commander you chose, if it's a Commander deck and you still have it */
const aiLead = () => (AIQ.size === 100 && AIQ.lead && pool().get(fname(AIQ.lead))?.it.card) || null;
const aiMessage = () =>
  aiText(AIQ.want, aiLead() ? [] : AIQ.cols, AIQ.size, AIQ.play, { lead: aiLead(), level: AIQ.lvl });
function drawAI() {
  const v = $("deckView"),
    cmd = AIQ.size === 100,
    lead = aiLead(),
    leads = cmd
      ? [...pool().values()]
          .filter(x => canLead(x.it.card) && !x.it.card.cx)
          .map(x => x.name)
          .sort((a, b) => a.localeCompare(b))
      : [];
  patch(
    v,
    `<div class="aisteps">
    <p class="meta" style="margin:0">Your AI doesn't know what you own. This writes it a message with your cards, what each one does and what you're after. Chat with it for as long as you like, then bring the deck back here.</p>
    <div class="aiload" id="aiLoad" data-own><b role="status"></b><div class="idbar" role="progressbar" aria-label="Reading your cards" aria-valuemin="0" aria-valuemax="100"><i></i></div><span class="meta"></span></div>
    <section class="dbuild"><h3><span class="stepn">1</span> Say what you're after</h3>
      <div class="seg" role="group" aria-label="Deck size">${[60, 40, 100].map(k => `<button type="button" data-aisize="${k}" data-key="${k}" aria-pressed="${k === AIQ.size}">${k === 100 ? "Commander" : k + " cards"}</button>`).join("")}</div>
      ${
        cmd
          ? `<label>Who leads it?<select id="aiLead"><option value="">Not sure, let it suggest some</option>${leads.map(n => `<option value="${esc(n)}"${n === AIQ.lead ? " selected" : ""}>${esc(n.split(" // ")[0])}</option>`).join("")}</select></label>`
          : ""
      }
      <textarea id="aiWant" rows="2" maxlength="600" aria-label="What you're after" placeholder="${cmd ? (lead ? "Anything you'd like it to do. Leave it blank for the best it can manage." : "Something with dragons. Leave it blank for a few ideas.") : "A quick black vampire deck. Leave it blank for a few ideas."}">${esc(AIQ.want)}</textarea>
      ${
        lead
          ? `<p class="meta" style="margin:0">It'll only be sent cards that can go in ${esc(AIQ.lead.split(" // ")[0].split(",")[0])}'s deck.</p>`
          : `<div><div class="meta" style="margin-bottom:6px">Send only these colours (all off sends everything)</div><div class="pips">${COLKEY.split(
              ""
            )
              .map(
                c =>
                  `<button type="button" class="pip ${c}" data-aic="${c}" data-key="${c}" aria-pressed="${AIQ.cols.includes(c)}" title="${CNAME[c]}">${c}</button>`
              )
              .join("")}</div></div>`
      }
      ${cmd ? `<div><div class="meta" style="margin-bottom:6px">How strong should it be?</div>${lvlsHtml(AIQ.lvl, "ailvl")}</div>` : ""}
      <div><div class="meta" style="margin-bottom:6px">How do you want to play?</div>${playsHtml(AIQ.play, "aiplay")}</div></section>
    <section class="dbuild"><h3><span class="stepn">2</span> Take it to your AI</h3>
      <div class="row"><button type="button" class="primary" id="aiCopy" disabled>Copy the message</button><button type="button" id="aiFile" disabled>${canShareFile() ? "Send it as a file" : "Save it as a file"}</button></div>
      <p class="meta" style="margin:0">Paste it into a new chat in Gemini, ChatGPT or Claude. If it says that's too long, use the file and attach that instead, or pick a colour or two above.</p></section>
    <section class="dbuild"><h3><span class="stepn">3</span> Bring the deck back</h3>
      <textarea id="aiBack" rows="5" aria-label="Your AI's answer" placeholder="Paste its whole answer here. The chat around the list doesn't matter.">${esc(AIQ.answer)}</textarea>
      <div class="row"><button type="button" class="primary" id="aiGo">Make the deck</button><span class="meta" id="aiMsg" data-own role="status"></span></div></section></div>`
  );
  $("aiWant").oninput = e => (AIQ.want = e.target.value);
  if ($("aiLead"))
    $("aiLead").onchange = e => {
      AIQ.lead = e.target.value;
      drawAI();
    };
  $("aiBack").oninput = e => (AIQ.answer = e.target.value);
  $("aiCopy").onclick = copyAI;
  $("aiFile").onclick = fileAI;
  $("aiGo").onclick = backFromAI;
  readyAI();
}
const canShareFile = () => {
  try {
    return (
      matchMedia("(pointer: coarse)").matches &&
      !!navigator.canShare?.({ files: [new File(["x"], "x.txt", { type: "text/plain" })] })
    );
  } catch (e) {
    return false;
  }
};
/* The words on your cards are fetched as soon as the page opens, not when you press Copy: an iPhone only lets a page copy in
   the same moment as the tap. One lookup runs at a time and asks, before each batch, what's still missing for the colours
   chosen now. So nothing you change starts it again, and picking a colour or two gets you there sooner. */
let aiBusy = false,
  aiFail = false;
const aiNow = () => aiCards(aiLead() ? [] : AIQ.cols, aiLead()).map(x => x.it.card);
async function readyAI() {
  if (aiBusy) return drawReady();
  aiBusy = true;
  drawReady();
  try {
    await textsBack();
    for (let l; DKPAGE === "ai" && $("deckDlg").open && (l = noText(aiNow())).length; drawReady())
      await fetchTexts(l.slice(0, 75));
  } catch (e) {
    aiFail = true;
  }
  aiBusy = false;
  drawReady();
}
function drawReady() {
  const box = $("aiLoad");
  if (!box) return;
  const all = aiNow(),
    left = aiFail ? 0 : noText(all).length,
    busy = aiBusy && (left > 0 || !rtxtBack),
    pc = all.length ? Math.floor((100 * (all.length - left)) / all.length) : 0,
    n = `${all.length.toLocaleString("en-GB")} card${all.length === 1 ? "" : "s"}`;
  box.classList.toggle("busy", busy);
  box.querySelector("b").textContent = busy
    ? `Reading your ${n}… ${pc}%`
    : !all.length
      ? "None of your cards are those colours"
      : aiFail
        ? "Ready, with a few gaps"
        : `✓ Your ${n} are ready`.replace("1 card are", "1 card is");
  box.querySelector("span").textContent = busy
    ? "Change what you like, it won't start again."
    : aiFail
      ? `${offline() ? "You're offline" : "Scryfall isn't answering"}, so some cards have a short description instead of their full text.`
      : all.length
        ? `About ${Math.max(1, Math.round(aiMessage().length / 1000)).toLocaleString("en-GB")},000 characters to send.`
        : "Pick another, or turn them all off to send everything.";
  const bar = box.querySelector(".idbar");
  bar.setAttribute("aria-valuenow", busy ? pc : 100);
  bar.firstElementChild.style.width = (busy ? Math.max(3, pc) : all.length ? 100 : 0) + "%";
  $("aiCopy").disabled = $("aiFile").disabled = busy || !all.length;
  if (busy) $("aiCopy").textContent = `Getting ready… ${pc}%`;
  else if (/^Getting/.test($("aiCopy").textContent)) $("aiCopy").textContent = "Copy the message";
}
async function copyAI() {
  const t = aiMessage(),
    b = $("aiCopy");
  let ok_ = false;
  try {
    await navigator.clipboard.writeText(t);
    ok_ = true;
  } catch (e) {
    /* an older browser, or one that won't allow it: the old way */
    const x = document.createElement("textarea");
    x.value = t;
    x.style.cssText = "position:fixed;top:0;opacity:0";
    $("deckView").append(x);
    x.select();
    try {
      ok_ = document.execCommand("copy");
    } catch (y) {}
    x.remove();
  }
  if (!ok_) return toast("This browser won't let me copy. Use the file instead.");
  b.textContent = "✓ Copied";
  setTimeout(() => b.isConnected && (b.textContent = "Copy the message"), 2500);
  toast("Copied. Paste it into a new chat with your AI.");
}
async function fileAI() {
  const t = aiMessage(),
    nm = "my-magic-cards.txt";
  if (!canShareFile()) return download(nm, t, "text/plain");
  try {
    await navigator.share({ files: [new File([t], nm, { type: "text/plain" })] });
  } catch (e) {
    if (e.name !== "AbortError") download(nm, t, "text/plain");
  }
}
async function backFromAI() {
  const msg = t => $("aiMsg") && ($("aiMsg").textContent = t),
    b = $("aiGo");
  if (!AIQ.answer.trim()) return msg("Paste its answer first.");
  const { name, list } = readAnswer(AIQ.answer);
  /* it knew who was in charge, even if it didn't say so in the list */
  if (list.length && aiLead() && list[0] !== "Commander") {
    const rest = list.filter(l => fname(l.replace(/^\d+ /, "")) !== fname(AIQ.lead));
    list.splice(0, list.length, "Commander", "1 " + AIQ.lead, "Deck", ...rest);
  }
  if (!list.length)
    return msg(
      "I couldn't find a list of cards in that. Ask it for the full list, one card per line with the number first."
    );
  b.disabled = true;
  msg("Looking up cards…");
  try {
    const r = await importDeck(list.join("\n"), name),
      d = r.d,
      a = readAsk(AIQ.want),
      P = pool();
    if (!b.isConnected || DKPAGE !== "ai") return;
    d.theme = a.theme;
    d.play = AIQ.play;
    if (!name)
      d.name =
        `${d.cols.map(c => CNAME[c]).join("-") || "Colourless"} ${a.plan.length ? planName(a.plan[0]) : "deck"}`.slice(
          0,
          40
        );
    for (const o of d.cards) {
      const c = cardOf(o, P);
      if (c && !o.why) o.why = isLand(c) ? landWhy(c) : whyOf(c, d.theme);
    }
    const need = deckNeeds(d, P).n;
    AIQ.answer = "";
    DKPAGE = "";
    DK = d;
    DK.dirty = true;
    DKSEL = "";
    drawDeck();
    $("deckView").scrollTop = 0;
    toast(
      `${r.total} cards brought in${need ? `, ${need} of them not yours yet (greyed out)` : ", all yours"}${r.bad.length ? `. No such card: ${r.bad.slice(0, 3).join(", ")}${r.bad.length > 3 ? "…" : ""}` : ""}. Save the deck to keep it.`
    );
  } catch (e) {
    b.disabled = false;
    msg(offline() ? needNet("Bringing in a deck") : e.message || "Couldn't read that.");
  }
}

/* ---------- Changing a deck with a tap ---------- */
function adjustHtml(d, I) {
  if (I.spells < 10 || !own().length) return "";
  /* creature types first; card draw has a button of its own already */
  const plan = planOf(d.theme)
      .map((k, i) => [k, i])
      .filter(([k]) => k !== "draw")
      .sort((a, b) => (b[0][0] === "@") - (a[0][0] === "@"))
      .slice(0, 2),
    chip = (k, n) =>
      `<button type="button" class="adjc" data-adj="${k}" data-key="${k}" aria-label="More: ${esc(n)}">${esc(n)}</button>`,
    u = DKUNDO?.id === d.id ? DKUNDO : null;
  return `<div class="dadj dt-cards"><div class="adjh"><span class="meta">${DKSWAP ? "Pick a card to swap" : "Give it more of your…"}</span><button type="button" class="linkish" data-swapon="1" data-key="swap">${DKSWAP ? "Done swapping" : "⇄ Swap a card"}</button></div>${
    DKSWAP
      ? ""
      : `<div class="adjs">${plan.map(([, i]) => chip("t" + i, adjKind("t" + i, d).n)).join("")}${Object.entries(ADJ)
          .map(([k, a]) => chip(k, a.n))
          .join("")}</div>`
  }${u ? `<p class="adjnote" role="status"><span>${u.text}</span>${u.cards ? '<button type="button" class="linkish" data-undo="1">Undo</button>' : ""}</p>` : ""}</div>`;
}
function swapRow(d, r, k) {
  const open_ = DKSWAP === r.name;
  return (
    dRow(
      r,
      `<span class="qc"><span>×${r.n}</span><button type="button" class="tos swb" data-swap="${esc(r.name)}" aria-expanded="${open_}" aria-label="Swap ${esc(r.name)}">${open_ ? "Keep it" : "Swap"}</button></span>`,
      k
    ) + (open_ ? swapHtml(d, r) : "")
  );
}
function swapHtml(d, r) {
  const l = swapsFor(d, r.name);
  return `<div class="dswap" data-key="swap:${esc(r.name)}"><p class="meta">${l.length ? "Closest things you own:" : "Nothing else you own fits these colours."}</p>${l
    .map(
      f =>
        `<button type="button" class="swo" data-swapin="${esc(f.x.name)}" data-key="${esc(f.x.name)}">${f.c.img ? `<img src="${esc(f.c.img)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<span><b>${esc(f.x.name.split(" // ")[0])}</b><span class="meta">${dots(`${esc(whyOf(f.c, d.theme))} · ${+f.c.cmc || 0} mana`)}</span></span><span class="swgo" aria-hidden="true">Use ›</span></button>`
    )
    .join("")}</div>`;
}
const keepUndo = d => ({ id: d.id, cards: JSON.stringify(d.cards) }),
  lst = l => l.map(([n, k]) => `${k > 1 ? k + " " : ""}${esc(n.split(" // ")[0])}`).join(", ");
/* taps in the Decks window that belong to this file; true when one was dealt with */
function deckHelp(b, ds, d) {
  if (cmdTap(ds, d)) return true;
  if (ds.dpage) openDeckPage(ds.dpage);
  else if (ds.idsize) {
    dkForm.size = +ds.idsize;
    drawIdeas();
  } else if (ds.idsrc) {
    IDSRC = ds.idsrc;
    drawIdeas();
  } else if (ds.idea) {
    const o = IDEAS?.list?.[+ds.idea];
    if (!o) return true;
    IDEAS.y = $("deckView").scrollTop;
    DK = JSON.parse(JSON.stringify({ ...o.d, id: "deck:" + uid() }));
    DK.dirty = true;
    DKSEL = "";
    drawDeck();
    $("deckView").scrollTop = 0;
  } else if (ds.aic) {
    AIQ.cols = AIQ.cols.includes(ds.aic) ? AIQ.cols.filter(c => c !== ds.aic) : [...AIQ.cols, ds.aic];
    drawAI();
  } else if (ds.play) {
    setPlay(ds.play);
    drawSays();
  } else if (ds.aiplay) {
    AIQ.play = ds.aiplay;
    drawAI();
  } else if (ds.aisize) {
    AIQ.size = +ds.aisize;
    drawAI();
  } else if (!d) return false;
  else if (ds.adj) {
    const was = keepUndo(d),
      r = adjustDeck(d, ds.adj);
    DKUNDO = r
      ? { ...was, text: `<b>In:</b> ${lst(r.came)}${r.went.length ? `<br><b>Out:</b> ${lst(r.went)}` : ""}` }
      : { id: d.id, text: `You've no more ${esc(adjKind(ds.adj, d)?.none || "cards")} to add in these colours.` };
    drawKeep();
  } else if (ds.swapon) {
    DKSWAP = DKSWAP ? "" : "on";
    drawKeep(true);
  } else if (ds.swap) {
    DKSWAP = DKSWAP === ds.swap ? "on" : ds.swap;
    drawKeep(true);
  } else if (ds.swapin) {
    const f = swapsFor(d, DKSWAP).find(x => x.x.name === ds.swapin),
      o = d.cards.find(x => x.name === DKSWAP);
    if (!f || !o) return true;
    const was = keepUndo(d),
      n = Math.min(o.n, f.free),
      out = o.name;
    takeOut(d, out, n);
    putIn(d, f, n);
    DKUNDO = { ...was, text: `<b>In:</b> ${lst([[f.x.name, n]])}<br><b>Out:</b> ${lst([[out, n]])}` };
    DKSWAP = "on";
    drawKeep();
  } else if (ds.undo) {
    d.cards = JSON.parse(DKUNDO.cards);
    DKUNDO = null;
    drawKeep();
  } else return false;
  return true;
}
