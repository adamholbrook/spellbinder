/* The installed app: working offline, picking up new versions, and how to add it to a home screen.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
const installed = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
/* one line at the top of the page while there's no connection */
function drawNet() {
  const n = offline();
  $("netMsg").hidden = !n;
  $("netMsg").textContent = n
    ? user
      ? "You're offline. This is your saved copy; anything you change is kept here and saved to your account later."
      : "You're offline. Your collection works as normal, but card search and prices need a connection."
    : "";
}
window.addEventListener("offline", drawNet);
window.addEventListener("online", () => {
  NET.off = false;
  drawNet();
});
drawNet();

/* New versions. sw.js keeps a complete copy of the app and fetches the next one in the background. If it's ready before
   you've touched anything, the page just moves to it; otherwise you choose when, so nothing half-typed is lost. */
let touched = false,
  moving = false;
for (const ev of ["pointerdown", "keydown"])
  window.addEventListener(ev, () => (touched = true), { capture: true, once: true });
function newVersion(w) {
  const go = () => {
    moving = true;
    w.postMessage("go");
  };
  if (!touched && performance.now() < 15000) return go();
  $("updGo").onclick = () => {
    $("updGo").disabled = true;
    go();
  };
  $("updBar").hidden = false;
}
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (moving) location.reload();
  });
  navigator.serviceWorker
    .register("sw.js")
    .then(reg => {
      const watch = w => {
        if (!w) return;
        const see = () => w.state === "installed" && navigator.serviceWorker.controller && newVersion(w);
        see();
        w.addEventListener("statechange", see);
      };
      watch(reg.waiting);
      reg.addEventListener("updatefound", () => watch(reg.installing));
      /* an installed app can stay open for days, so look again whenever you come back to it */
      let last = Date.now();
      document.addEventListener("visibilitychange", () => {
        if (document.hidden || Date.now() - last < 6e5) return;
        last = Date.now();
        reg.update().catch(() => {});
      });
    })
    .catch(() => {}); // blocked or unsupported: it's still a normal website
}
$("updNo").onclick = () => ($("updBar").hidden = true);

/* Installing. Android browsers hand over a prompt to show; on iPhone it's done by hand from the Share menu. */
const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
  phone = ios || /Android/.test(navigator.userAgent);
let ask = null;
function drawInstall() {
  $("instBtn").hidden = installed() || !(ask || ios);
  $("instCard").hidden = installed() || !phone || !(ask || ios) || !!lsGet("spellbinder.noInstall") || !S.items.length;
}
async function install() {
  if (ask) {
    const a = ask;
    ask = null;
    a.prompt();
    const r = await a.userChoice.catch(() => null);
    if (r?.outcome === "accepted") lsSet("spellbinder.noInstall", "1");
    return drawInstall();
  }
  $("instDlg").showModal();
}
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  ask = e;
  drawInstall();
});
window.addEventListener("appinstalled", () => {
  ask = null;
  lsSet("spellbinder.noInstall", "1");
  drawInstall();
  toast("Spellbinder is on your home screen");
});
$("instBtn").onclick = $("instGo").onclick = install;
$("instNo").onclick = () => {
  lsSet("spellbinder.noInstall", "1");
  drawInstall();
};
drawInstall();

/* Phones: the main screens are tabs along the bottom. Decks, Play, Game log and Friends open above the tab bar instead of
   over everything, so you can move straight between them; popups still cover the lot. Computers keep the row of buttons. */
const PHONE = matchMedia("(max-width: 640px)"),
  isPhone = () => PHONE.matches,
  TABS = ["deckDlg", "playDlg", "friendDlg"];
function openTab(d) {
  if (!isPhone() || !TABS.includes(d.id)) return false;
  for (const id of TABS) if (id !== d.id && $(id).open) $(id).close();
  d.classList.add("tabbed");
  if (!d.open) d.show();
  drawTabs();
  return true;
}
function drawTabs() {
  const d = TABS.map($).find(x => x.open && x.classList.contains("tabbed")),
    log = $("playTabs").hidden,
    on = !d
      ? "cardsBtn"
      : d.id === "deckDlg"
        ? "deckBtn"
        : d.id === "friendDlg"
          ? "friendsBtn"
          : log
            ? "logBtn"
            : "playBtn";
  for (const b of $("tabs").children)
    if (b.id === on) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  /* what's behind an open tab can't be reached by accident, with a finger or a screen reader */
  for (const el of [$("portfolio"), $("badgeBtn"), $("accBtn"), $("addBtn"), document.querySelector("footer")])
    el.inert = !!d;
}
for (const id of TABS)
  $(id).addEventListener("close", () => {
    $(id).classList.remove("tabbed");
    drawTabs();
  });
new MutationObserver(drawTabs).observe($("playTabs"), { attributes: true, attributeFilter: ["hidden"] });
$("cardsBtn").onclick = () => {
  const d = TABS.map($).find(x => x.open);
  if (d) d.close();
  else
    window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
};
/* Escape (or a keyboard's back) on a tab does what it does everywhere: up a level, then out */
document.addEventListener("keydown", e => {
  if (e.key !== "Escape" || document.querySelector("dialog:modal")) return;
  const d = document.querySelector("dialog.tabbed[open]");
  if (!d) return;
  e.preventDefault();
  (d.querySelector(".hback:not([hidden])") || d.querySelector("[data-close]")).click();
});

/* The main screen on a phone: your cards first. The value stays as a strip, with the charts, movers and tips one tap away. */
let pane = "";
function drawPhone() {
  const p = $("portfolio"),
    more = !$("insights").hidden;
  p.dataset.showing = pane;
  $("panes").hidden = !own().length || mode === "wish";
  for (const b of $("panes").children) {
    b.setAttribute("aria-expanded", b.dataset.pane === pane);
    b.hidden = b.dataset.pane !== "value" && !more;
  }
  const now = mode === "wish" ? "wish" : view;
  for (const b of $("vchips").children) {
    b.setAttribute("aria-pressed", b.dataset.vc === now);
    if (b.dataset.vc === "wish") b.textContent = wishes().length ? `Wishlist ${copies(wishes())}` : "Wishlist";
  }
  const n = [$("colour").value, $("tagSel").value, $("sort").value !== "value"].filter(Boolean).length;
  $("fltTxt").textContent = n ? `Filter · ${n}` : "Filter";
}
$("panes").onclick = e => {
  const b = e.target.closest("[data-pane]");
  if (!b) return;
  pane = pane === b.dataset.pane ? "" : b.dataset.pane;
  drawPhone();
};
$("fltBtn").onclick = () => {
  const open = $("fsel").classList.toggle("open");
  $("fltBtn").setAttribute("aria-expanded", open);
};
const pickIn = (sel, v) => {
  if (sel.value === v) return;
  sel.value = v;
  sel.dispatchEvent(new Event("change"));
};
$("vchips").onclick = e => {
  const v = e.target.closest("[data-vc]")?.dataset.vc;
  if (!v) return;
  if (v === "wish") return pickIn($("mode"), "wish");
  pickIn($("mode"), "own");
  pickIn($("view"), v);
  drawPhone();
};
drawTabs();
drawPhone();
