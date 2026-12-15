// Project Pulse — start-up: load config and data, then keep the card, the check-ins and the clock running.
(async function boot() {
  try { if (W) cfg = { ...cfg, ...(await W.getConfig()) }; } catch {}
  applyOpacity(cfg.opacity || 0.86);
  dockUi();
  let raw = null;
  try { raw = W ? await W.load() : JSON.parse(localStorage.getItem('pulse-data') || 'null'); } catch {}
  D = normalise(raw);
  if (!raw) save();
  tickClock(); setInterval(tickClock, 1000);
  renderCard();
  let day = ymd();
  setInterval(() => {
    if (ymd() !== day) { day = ymd(); }     // a new day: due dates, staleness and the week all move on
    if (view === 'now') renderCard(); else renderSlideTab();
    tickCheckins();
  }, 30e3);
  setTimeout(tickCheckins, 4000);
  if (typeof wlInit === 'function') wlInit();
  if (W && W.onWake) W.onWake(() => { renderCard(); tickCheckins(); });
  // first run, or a check-in waiting at start-up: open the dashboard straight away
  if (D.flags.welcome && !D.projects.length) setTimeout(() => openDrawer('welcome'), 600);
})();
