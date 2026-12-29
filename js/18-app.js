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
   you've touched anything, the page just moves to it; otherwise you choose when, so nothing half-typed is lost. The swap
   itself happens on update.html, where no pictures are loading to hold it up. */
let touched = false;
for (const ev of ["pointerdown", "keydown"])
  window.addEventListener(ev, () => (touched = true), { capture: true, once: true });
function newVersion() {
  const go = () => {
    try {
      sessionStorage.setItem("spellbinder.moved", Date.now());
    } catch (err) {}
    location.replace("update.html");
  };
  let last = 0;
  try {
    last = +sessionStorage.getItem("spellbinder.moved") || 0;
  } catch (err) {
    last = Date.now(); // can't tell, so ask rather than risk going round in circles
  }
  if (!touched && performance.now() < 15000 && Date.now() - last > 60000) return go();
  $("updGo").onclick = () => {
    $("updGo").disabled = true;
    go();
  };
  $("updBar").hidden = false;
}
if ("serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("sw.js")
    .then(reg => {
      const watch = w => {
        if (!w) return;
        const see = () => w.state === "installed" && navigator.serviceWorker.controller && newVersion();
        see();
        w.addEventListener("statechange", see);
      };
      watch(reg.waiting);
      reg.addEventListener("updatefound", () => watch(reg.installing));
      /* browsers look for a new version by themselves, but put it off for as long as pictures are loading, so ask */
      reg.update().catch(() => {});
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
PHONE.addEventListener("change", () => $("deckDlg").open && (DK ? drawKeep(true) : drawDeck())); // turned sideways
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
  for (const el of [
    $("portfolio"),
    $("badgeBtn"),
    $("packsTop"),
    $("accBtn"),
    $("addBtn"),
    document.querySelector("footer"),
  ])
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
  if (e.key !== "Escape" || document.querySelector("dialog:modal, .dmenu:popover-open")) return;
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
/* a deck's ••• menu opens under its button */
$("deckView").addEventListener(
  "toggle",
  e => {
    if (e.target.id !== "dkMenu" || e.newState !== "open") return;
    const r = $("dkMore").getBoundingClientRect();
    e.target.style.top = r.bottom + 6 + "px";
    e.target.style.right = innerWidth - r.right + "px";
  },
  true
);
drawTabs();
drawPhone();

/* On a phone a card opens as a sheet from the bottom. Pull it down to close it: from its top bar any time, or from
   anywhere on it when it's scrolled to the top. */
{
  const d = $("editDlg");
  let at = null;
  const put = y => {
    d.style.transform = y ? `translateY(${y}px)` : "";
  };
  d.addEventListener(
    "touchstart",
    e => {
      const t = e.touches[0],
        ok = isPhone() && e.touches.length === 1 && !e.target.closest("input, select, textarea");
      at =
        ok && (d.scrollTop <= 0 || e.target.closest(".dh"))
          ? { x: t.clientX, y: t.clientY, t: e.timeStamp, dy: 0 }
          : null;
    },
    { passive: true }
  );
  d.addEventListener(
    "touchmove",
    e => {
      if (!at) return;
      const t = e.touches[0],
        dy = t.clientY - at.y;
      if (!at.on) {
        if (Math.abs(dy) < 6 && Math.abs(t.clientX - at.x) < 6) return;
        /* up, sideways or two fingers: that's scrolling, so leave it be */
        if (dy <= 0 || Math.abs(t.clientX - at.x) > dy || e.touches.length > 1) return void (at = null);
        at.on = true;
        d.classList.add("pulling");
      }
      if (e.cancelable) e.preventDefault();
      at.dy = Math.max(0, dy);
      put(at.dy);
    },
    { passive: false }
  );
  const drop = e => {
    if (!at?.on) return void (at = null);
    const far = at.dy > 110 || (at.dy > 30 && at.dy / (e.timeStamp - at.t) > 0.5); // a long pull or a quick flick
    at = null;
    d.classList.remove("pulling"); // from here it glides
    if (e.type !== "touchend" || !far) return put(0);
    put(d.offsetHeight);
    setTimeout(() => d.close(), matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 180);
  };
  d.addEventListener("touchend", drop);
  d.addEventListener("touchcancel", drop);
  d.addEventListener("close", () => put(0));
}

/* Taps on an iPhone. Safari only shows a button as pressed if the page listens for touches, and it drops a tap if the
   thing under your finger was redrawn before you let go (a sync finishing, prices arriving) or if it takes the tap for a
   mouse hovering. So: if a clean, quick tap on something doesn't turn into a click, click it (or what replaced it). */
const TAPPABLE = 'button, a[href], summary, [role="button"], [data-cv]';
let lastScroll = 0,
  tap = null,
  rescued = null;
document.addEventListener("scroll", () => (lastScroll = performance.now()), { capture: true, passive: true });
document.addEventListener(
  "touchmove",
  e => {
    const t = e.touches[0];
    if (tap && (e.touches.length > 1 || Math.hypot(t.clientX - tap.x, t.clientY - tap.y) > 10)) tap = null;
  },
  { passive: true }
);
document.addEventListener("touchcancel", () => (tap = null), { passive: true });
document.addEventListener(
  "touchstart",
  e => {
    const el = e.target.closest?.(TAPPABLE),
      t = e.touches[0];
    tap = rescued = null; // a new touch is a new tap, however fast
    /* two fingers, or a touch that's only there to stop the page scrolling, isn't a tap */
    if (!el || e.touches.length > 1 || performance.now() - lastScroll < 150) return;
    const mine = (tap = { el, x: t.clientX, y: t.clientY, at: performance.now(), done: false });
    /* listened for on the element itself: once it's been swapped out, its touches no longer reach the page */
    e.target.addEventListener("touchend", () => endTap(mine), { once: true, passive: true });
  },
  { passive: true }
);
function endTap(t) {
  if (tap !== t || performance.now() - t.at > 450 || performance.now() - lastScroll < 100) return;
  setTimeout(() => {
    if (tap !== t || t.done) return;
    tap = null;
    let el = t.el;
    if (!el.isConnected) {
      el = document.elementFromPoint(t.x, t.y)?.closest(TAPPABLE);
      if (!el || !sameThing(t.el, el)) return; // something else is there now, so better to do nothing
    }
    if (el.disabled || el.closest("[inert]")) return;
    rescued = { at: performance.now() };
    el.click();
  }, 120);
}
/* the same button before and after a redraw: same id, or the same data on it, or failing those the same words */
function sameThing(a, b) {
  if (a.tagName !== b.tagName || a.id !== b.id) return false;
  if (a.id) return true;
  const key = x => JSON.stringify(Object.entries(x.dataset).sort());
  return key(a) === key(b) && (Object.keys(a.dataset).length > 0 || a.textContent === b.textContent);
}
document.addEventListener(
  "click",
  e => {
    if (!e.isTrusted) return;
    if (tap) tap.done = true;
    /* the real click turned up late, after we'd already made it: once is enough. Wherever it lands, as the screen may have
       changed since, and a new tap would have started with a new touch */
    if (rescued && performance.now() - rescued.at < 500) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    rescued = null;
  },
  true
);

/* Cards off the screen aren't drawn on a phone (see the stylesheet), so tell the browser how tall each one really is.
   With a guess, the page changes length as you scroll, which shows as a judder. */
let sizedList = "";
function sizeCards() {
  const g = $("grid"),
    w = innerWidth; // read once: asking again after a change makes the browser lay everything out again
  if (!isPhone() || !g.clientWidth) return;
  const all = [...g.querySelectorAll(".card")],
    l = all.filter(c => c._sized !== w), // new, changed, or a different width
    list = all.map(c => c.dataset.key).join();
  /* a card that's moved to another row hangs on to its old row's height until it's laid out again, so a different
     list counts as well */
  if (!l.length && list === sizedList) return;
  sizedList = list;
  g.classList.add("sizing");
  const hs = all.map(c => c.getBoundingClientRect().height - 18); // less its padding
  g.classList.remove("sizing");
  all.forEach((c, i) => {
    c.style.containIntrinsicHeight = hs[i] + "px";
    c._sized = w;
  });
}
{
  let w = innerWidth;
  addEventListener("resize", () => {
    if (w === innerWidth) return; // only the keyboard or a toolbar
    w = innerWidth;
    sizeCards();
  });
  document.fonts?.ready.then(() => {
    for (const c of $("grid").children) c._sized = 0; // the real font wraps names differently
    sizeCards();
  });
}

/* Long lists of cards (a whole set, a friend's collection, a big box) let go of pictures you've scrolled well past, and get
   them back before you return. A phone holds every picture it's shown unpacked, over a megabyte each, and a set of 600 is
   more than an iPhone gives a page: it stops the page altogether. The Cards screen has its own way (see sizeCards). */
const NOPIC = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
function freePics(box) {
  const pics = box.getElementsByTagName("img");
  if (pics.length < 80) return;
  const h = innerHeight,
    b = box.getBoundingClientRect(),
    todo = [];
  for (const i of pics) {
    const r = i.getBoundingClientRect(),
      off = Math.max(b.top - r.bottom, r.top - b.bottom); // how far out of sight, above or below
    if (i.dataset.pic ? off < 2 * h : off > 3 * h && i.complete && i.naturalWidth > 1) todo.push(i);
  }
  /* all the measuring first, then all the changes: mixing them makes the browser lay the page out over and over */
  for (const i of todo)
    if (i.dataset.pic) {
      i.src = i.dataset.pic;
      delete i.dataset.pic;
    } else {
      i.dataset.pic = i.src;
      i.src = NOPIC;
    }
}
{
  const due = new Map();
  document.addEventListener(
    "scroll",
    e => {
      const box = e.target;
      if (box === document || due.has(box)) return;
      due.set(
        box,
        setTimeout(() => {
          due.delete(box);
          freePics(box);
        }, 120)
      );
    },
    { capture: true, passive: true }
  );
}
