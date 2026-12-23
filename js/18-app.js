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
