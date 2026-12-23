/* Startup: dialog focus handling, sign-in, first render. Always the last script: signing in can finish at any moment
   after this runs, and it uses everything above.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* When a dialog opens, browsers focus its first button, and iOS Safari then draws a focus ring on it (e.g. on the
   Life counter tab). Focus the dialog itself instead; screens that want a field focused still do it straight after. */
document.querySelectorAll("dialog").forEach(d => (d.tabIndex = -1));
{
  const open = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function () {
    if (!openTab(this)) open.call(this);
    this.focus({ preventScroll: true });
  };
}
account();
render();
if (db)
  db.auth.onAuthStateChange((ev, session) =>
    setTimeout(() => {
      const was = authKnown;
      authKnown = true;
      const u = session?.user || null;
      if ((u?.id || null) !== (user?.id || null)) switchUser(u);
      else if (!was) afterFresh();
    }, 0)
  );
freshen();
