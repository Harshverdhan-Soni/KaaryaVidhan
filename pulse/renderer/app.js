// Project Pulse — the compact card: Work on next, runner-up, clock, log progress, window settings, drawer open/close.
let cfg = { onTop: true, openAtLogin: true, opacity: 0.86 };
let view = 'now';
let cur = null;           // { first, second, pinned }
let banner = null;        // check-in banner currently shown on the card

// ---------- clock ----------
function tickClock() {
  const d = new Date();
  let h = d.getHours(); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
  $('clkHM').textContent = `${h}:${pad(d.getMinutes())}`; $('clkS').textContent = `:${pad(d.getSeconds())}`; $('clkAP').textContent = ap;
  $('miniClk').textContent = `${h}:${pad(d.getMinutes())} ${ap}`;
  if (d.getSeconds() % 20 === 0) renderToday();
}
// hours logged today, against the 8-hour working day
function renderToday() {
  if (!D || !$('todayM')) return;
  if (!$('todayM').onclick) { $('todayM').style.cursor = 'pointer'; $('todayM').onclick = () => openDrawer('dlog'); }
  const t = ymd(new Date()), m = dayMins(t), work = isWorkDay(t), lv = dayLevel(m, t);
  $('todayM').className = 'daymins ' + lv;
  $('todayFill').style.width = (work ? Math.min(100, Math.round(100 * m / DAY_TARGET_MIN)) : m ? 100 : 0) + '%';
  $('todayTxt').textContent = work ? `${fmtHM(m)} / 8h today` : `${fmtHM(m)} today`;
  $('todayM').title = work ? (m >= DAY_TARGET_MIN ? `${fmtHM(m)} logged today — 8-hour day complete` : `${fmtHM(m)} logged today — ${fmtHM(DAY_TARGET_MIN - m)} to go for 8 h`) : `${fmtHM(m)} logged today (weekend — no target)`;
}

// ---------- the card ----------
function setNeon(rgb) { document.documentElement.style.setProperty('--c', rgb); }
function renderCard() {
  if (!D) return;
  renderToday();
  cur = workOnNext();
  const f = cur.first;
  const h1 = $('name');
  if (!f) {
    setNeon('0, 229, 255');
    h1.textContent = D.activities.length ? 'All caught up — nothing open' : 'Add your first project';
    h1.classList.add('empty'); h1.title = 'Add a project or activity (N)';
    $('projName').textContent = ''; $('scoreChip').hidden = true; $('pinMark').hidden = true;
    $('fill').style.width = '0'; $('nName').textContent = '—'; $('nMeta').textContent = '';
    $('range').textContent = ''; $('left').textContent = weekLine(); $('left').className = 'left';
    $('logBtn').hidden = true; $('tPin').hidden = true;
  } else {
    const a = f.a, p = proj(a.projectId);
    setNeon(projColor(p));
    h1.classList.remove('empty'); h1.textContent = a.title; h1.title = `${fullTitle(a)} — click to log progress (L)`;
    $('projName').innerHTML = `${esc(p.name)}<span class="role">${esc(p.role || '')}</span>`;
    $('scoreChip').hidden = false; $('scoreVal').textContent = f.s.total;
    $('pinMark').hidden = !cur.pinned;
    $('fill').style.width = (typeof a.pct === 'number' ? a.pct : 0) + '%';
    const c = f.s.commitment;
    $('range').textContent = `${typeof a.pct === 'number' ? a.pct + '%' : '—'} · ${a.status}`;
    const L = $('left');
    if (c) { L.textContent = `Commitment ${dueText(c.target)}${c.carry ? ` · ↻${c.carry}` : ''}`; L.className = 'left ' + dueClass(c.target); }
    else if (a.due) { L.textContent = dueText(a.due); L.className = 'left ' + dueClass(a.due); }
    else { L.textContent = weekLine(); L.className = 'left'; }
    $('logBtn').hidden = false; $('tPin').hidden = false;
    $('tPin').classList.toggle('on', cur.pinned);
    $('tPin').title = cur.pinned ? 'Unpin (let the score decide again)' : 'Pin this activity as Work on next';
    const s = cur.second;
    if (s) { $('nName').textContent = (cur.urgentNext ? '⚡ URGENT · ' : '') + s.a.title; $('nMeta').textContent = `${proj(s.a.projectId).name} · ${s.s.total}`; }
    else { $('nName').textContent = '—'; $('nMeta').textContent = ''; }
  }
  renderBanner();
  renderSaveState();
  if (typeof renderTab === 'function') renderTab(true);   // passive: skipped while you're typing in the panel
  pushDock();
}
function weekLine() {
  const cs = weekCommitments(thisWeek()).filter((c) => c.status !== 'deferred');
  if (!cs.length) return 'No commitments this week';
  return `${cs.filter((c) => c.status === 'done').length} of ${cs.length} kept this week`;
}
function renderSaveState() {
  const el = $('saveState'); if (!el) return;
  const wp = typeof wlPill === 'function' && !saveErr ? wlPill() : null;
  if (wp) { el.className = 'src ' + wp[0]; el.textContent = wp[1]; el.title = wp[2] || ''; return; }
  el.className = 'src ' + (saveErr ? 'bad' : 'ok');
  el.textContent = saveErr ? 'NOT SAVED' : 'SAVED';
  el.title = saveErr ? `Could not save: ${saveErr}` : 'Saved on this PC (local only)';
}
// a check-in question on the card, in place of THEN ›
function renderBanner() {
  banner = typeof currentBanner === 'function' ? currentBanner() : null;
  const ask = $('ask');
  if (!banner || view !== 'now') { ask.hidden = true; $('nextLine').hidden = false; return; }
  ask.hidden = false; $('nextLine').hidden = true;
  ask.className = 'ask ' + (banner.tone || '');
  $('askQ').innerHTML = banner.html;
  $('askGo').textContent = banner.go;
}
$('askGo').onclick = () => banner && banner.onGo();
$('askLater').onclick = () => { if (banner && banner.onLater) banner.onLater(); renderCard(); };

// score breakdown on hover
function showWhy(on) {
  const el = $('why');
  if (!on || !cur || !cur.first) { el.hidden = true; return; }
  const s = cur.first.s;
  el.innerHTML = `<div class="wt">WHY THIS IS NEXT${cur.pinned ? ' · PINNED BY YOU' : ''}</div>
    <div class="wp">${s.parts.map((x) => `<span>${esc(x.label)}<b>+${x.pts}</b></span>`).join('') || '<span>No pressure signals</span>'}<span class="tot">Score<b>${s.total}</b></span></div>
    <div class="wn">${cur.count != null && cur.manual ? 'Order: your list in This week (▲ ▼ to change). ' : cur.manual === false ? 'Order: by score among your ★ Active activities — use ▲ ▼ in This week to set your own. ' : ''}${cur.second ? `Then: ${esc(cur.second.a.title)}. ` : ''}Weights: dashboard › Settings.</div>`;
  el.hidden = false;
}
$('scoreChip').onmouseenter = () => showWhy(true);
$('scoreChip').onmouseleave = () => showWhy(false);
$('scoreChip').onfocus = () => showWhy(true);
$('scoreChip').onblur = () => showWhy(false);
$('scoreChip').onclick = () => { if (cur && cur.first) openDrawer('projects', { focusAct: cur.first.a.id }); };
$('projName').onclick = () => { if (cur && cur.first) openDrawer('projects', { focusProj: cur.first.a.projectId }); };

// ---------- views ----------
function setView(v) {
  view = v;
  for (const [id, name] of [['viewNow', 'now'], ['viewLog', 'log'], ['viewSettings', 'settings']]) $(id).hidden = v !== name;
  $('miniClk').hidden = v === 'now';
  $('tSet').classList.toggle('on', v === 'settings');
  renderBanner();
}

// ---------- log progress (in the card) ----------
function fmtMins(m) { m = Math.round(m || 0); return m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ' ' + (m % 60) + 'm' : ''}` : `${m} min`; }
let logAct = null, logStatus = null, logC = null, logCRes = null, logStar = false;
function renderStar() { const b = $('lgStar'); b.classList.toggle('on', logStar); b.setAttribute('aria-pressed', logStar); b.textContent = logStar ? '★ Key achievement ✓' : '★ Key achievement'; }
$('lgStar').onclick = () => { logStar = !logStar; renderStar(); };
function openLog(a) {
  a = a || (cur && cur.first && cur.first.a);
  if (!a) { openDrawer('add'); return; }
  logAct = a; logStatus = a.status;
  logC = D.commitments.find((c) => c.activityId === a.id && c.status === 'pending' && c.forWeek <= thisWeek()) || null;
  logCRes = null;
  setNeon(actColor(a));
  $('logTitle').textContent = fullTitle(a);
  $('lgPct').value = typeof a.pct === 'number' ? a.pct : 0;
  $('lgPctOut').textContent = (typeof a.pct === 'number' ? a.pct : 0) + '%';
  $('lgPct').dataset.touched = '';
  $('lgRemark').value = '';
  logStar = false; renderStar();
  // time spent: suggest the minutes since you started working on it (pinned / last logged), if that looks like one sitting
  const since = Math.max(D.pin && D.pin.activityId === a.id ? D.pin.at || 0 : 0, ...D.log.filter((l) => l.activityId === a.id).map((l) => l.at));
  const el = since ? Math.round((Date.now() - since) / 60000 / 5) * 5 : 0;
  $('lgMins').value = D.pin && D.pin.activityId === a.id && el >= 5 && el <= 180 ? el : '';
  $('lgMsg').textContent = typeof a.pct === 'number' ? `was ${a.pct}% · updated ${ago(a.updatedAt)}` : `not tracked yet · updated ${ago(a.updatedAt)}`;
  $('lgMsg').className = 'status';
  renderLogChips();
  setView('log');
  setTimeout(() => $('lgRemark').focus(), 30);
}
function renderLogChips() {
  $('lgStatus').innerHTML = STATUSES.map((s) => `<button type="button" class="chipbtn s-${ST_KEY[s]}${logStatus === s ? ' on' : ''}" data-s="${s}" role="radio" aria-checked="${logStatus === s}">${s}</button>`).join('');
  $('lgCLbl').hidden = $('lgCommit').hidden = !logC;
  if (logC) {
    $('lgCLbl').textContent = `Commitment (${dueText(logC.target)})`;
    $('lgCommit').innerHTML = [['', 'Still open'], ['done', 'Done ✓'], ['partial', 'Partly']].map(([k, l]) => `<button type="button" class="chipbtn${(logCRes || '') === k ? ' on' : ''}" data-c="${k}">${l}</button>`).join('');
  }
}
$('lgStatus').onclick = (e) => { const b = e.target.closest('[data-s]'); if (!b) return; logStatus = b.dataset.s; if (logStatus === 'Completed') { $('lgPct').value = 100; $('lgPctOut').textContent = '100%'; } renderLogChips(); };
$('lgCommit').onclick = (e) => { const b = e.target.closest('[data-c]'); if (!b) return; logCRes = b.dataset.c || null; renderLogChips(); };
$('lgPct').oninput = () => {
  const v = Number($('lgPct').value); $('lgPctOut').textContent = v + '%'; $('lgPct').dataset.touched = '1';
  if (v === 100 && logStatus !== 'Completed') { logStatus = 'Completed'; renderLogChips(); }
  else if (v > 0 && v < 100 && (logStatus === 'Not Started' || logStatus === 'Completed')) { logStatus = 'In Progress'; renderLogChips(); }
};
$('logForm').onsubmit = (e) => {
  e.preventDefault();
  if (!logAct) return;
  const a = logAct;
  const pctTouched = $('lgPct').dataset.touched === '1' || logStatus === 'Completed';
  const pct = pctTouched ? Number($('lgPct').value) : a.pct;
  const remark = $('lgRemark').value.trim();
  const mins = Math.max(0, Math.round(Number($('lgMins').value) || 0));
  if (mins > 1440) { $('lgMsg').textContent = 'Time spent can be at most 1440 minutes (a day)'; $('lgMsg').className = 'status err'; return; }
  if (!pctTouched && logStatus === a.status && !remark && !logCRes && !mins && !logStar) { $('lgMsg').textContent = 'Move the slider, change the status, enter time spent or add a remark first'; $('lgMsg').className = 'status err'; return; }
  if (logStar && !remark) { $('lgMsg').textContent = 'Add a remark saying what was achieved — it goes into the report'; $('lgMsg').className = 'status err'; $('lgRemark').focus(); return; }
  logProgress(a, { pct, status: logStatus, remark, mins, star: logStar });
  if (logC) { logC.touchedAt = Date.now(); if (logCRes) resolveCommitment(logC, logCRes, { reason: null, carry: logCRes === 'partial' }); }
  if (a.urgent && a.status === 'Completed') a.urgent = false;
  save();
  setView('now'); renderCard();
  toast(`Logged: ${a.title} → ${typeof a.pct === 'number' ? a.pct + '%' : a.status}${mins ? ` · ${fmtMins(mins)}` : ''}${logStar ? ' · ★ key achievement' : ''}${logCRes === 'done' ? ' · commitment done ✓' : ''}`);
};
$('lgCancel').onclick = () => { setView('now'); renderCard(); };
$('logBtn').onclick = () => openLog();
$('name').onclick = () => (cur && cur.first ? openLog() : openDrawer('add'));

// ---------- tools ----------
$('tAdd').onclick = () => openDrawer('add');
$('tReport').onclick = () => openDrawer('report');
$('tPin').onclick = () => {
  if (!cur || !cur.first) return;
  if (cur.pinned) { D.pin = null; toast('Unpinned — the score decides again'); }
  else { D.pin = { activityId: cur.first.a.id, at: Date.now() }; toast(`Pinned: ${cur.first.a.title}`); }
  save(); renderCard();
};
$('tSet').onclick = () => { if (view === 'settings') { setView('now'); renderCard(); } else { fillSettings(); setView('settings'); } };
$('tMin').onclick = () => W && W.minimize();
$('tClose').onclick = async () => { await flushSave(); W && W.close(); };
$('moreSet').onclick = () => { setView('now'); renderCard(); openDrawer('settings'); };

// ---------- window settings (in the card) ----------
function fillSettings() {
  $('onTop').checked = !!cfg.onTop; $('atLogin').checked = !!cfg.openAtLogin; $('optRem').checked = !!D.settings.reminders;
  const op = Math.round((cfg.opacity || 0.86) * 100); $('opacity').value = op; $('opVal').textContent = op + '%';
  $('setStatus').textContent = cfg.version ? `v${cfg.version}` : '';
}
function applyOpacity(v) { document.documentElement.style.setProperty('--alpha', v); }
$('onTop').onchange = async (e) => { cfg = await W.setConfig({ onTop: e.target.checked }); };
$('atLogin').onchange = async (e) => { cfg = await W.setConfig({ openAtLogin: e.target.checked }); };
$('optRem').onchange = (e) => { D.settings.reminders = e.target.checked; save(); };
$('opacity').oninput = (e) => { const v = Number(e.target.value) / 100; $('opVal').textContent = e.target.value + '%'; applyOpacity(v); };
$('opacity').onchange = async (e) => { cfg = await W.setConfig({ opacity: Number(e.target.value) / 100 }); };
document.querySelectorAll('[data-size]').forEach((b) => (b.onclick = () => W && W.setSize(Number(b.dataset.size))));

// ---------- toast ----------
let toastT = null;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 3200);
}

// ---------- notifications ----------
function notify(title, body, tag, urgent) {
  if (!D.settings.reminders && !urgent) return;
  if (W && W.notify) W.notify({ title, body, tag, urgent });
}

// ---------- the dashboard panel (slides out below the card) ----------
let dOpen = false, dGen = 0, expBusy = 0;
const SLIDE_MS = 320;
async function expandWin(on) { expBusy++; try { return W ? await W.setExpanded(on) : on; } finally { expBusy--; } }
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
async function openDrawer(tab, opts) {
  if (view !== 'now') { setView('now'); renderCard(); }
  showTab(tab || defaultTab(), opts || {});
  if (!dOpen) {
    dOpen = true; const g = ++dGen;
    renderSlideTab();
    await expandWin(true);                      // the window grows first (its new part is see-through)…
    await nextFrame();
    if (g === dGen && dOpen) document.body.classList.add('dopen');   // …then the panel slides down
  }
  renderSlideTab();
}
async function closeDrawer() {
  if (!dOpen) return;
  dOpen = false; const g = ++dGen;
  document.body.classList.remove('dopen');      // the panel slides up…
  renderSlideTab();
  await new Promise((r) => setTimeout(r, SLIDE_MS + 30));
  if (g !== dGen || dOpen) return;
  await expandWin(false);                       // …then the window shrinks
  renderCard();
}
if (W && W.onExpanded) W.onExpanded((on) => { if (!on && dOpen && !expBusy) { dOpen = false; dGen++; document.body.classList.remove('dopen'); renderSlideTab(); } });
$('slideTab').onclick = () => (dOpen ? closeDrawer() : openDrawer());
$('dClose').onclick = closeDrawer;
function renderSlideTab() {
  const t = $('slideTab');
  const due = typeof checkinDue === 'function' ? checkinDue() : null;
  t.className = 'slidetab' + (!dOpen && due ? ' due' : '');
  const cs = D ? weekCommitments(thisWeek()).filter((c) => c.status !== 'deferred') : [];
  const label = due ? due.tab : cs.length ? `DASHBOARD · THIS WEEK ${cs.filter((c) => c.status === 'done').length} OF ${cs.length} KEPT` : 'DASHBOARD';
  $('tabTxt').textContent = dOpen ? 'CLOSE' : label;
  t.setAttribute('aria-expanded', dOpen);
  t.title = dOpen ? 'Slide the dashboard up (Esc)' : 'Slide down the dashboard (D)';
}

// ---------- keyboard ----------
document.addEventListener('keydown', (e) => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName);
  if (e.key === 'Escape') {
    if (view !== 'now') { setView('now'); renderCard(); return; }
    if (dOpen) closeDrawer();
    return;
  }
  if (typing || e.ctrlKey || e.altKey || e.metaKey) return;
  const k = e.key.toLowerCase();
  if (k === 'l') { e.preventDefault(); openLog(); }
  else if (k === 'd') { e.preventDefault(); dOpen ? closeDrawer() : openDrawer(); }
  else if (k === 'n') { e.preventDefault(); openDrawer('add'); }
});


// ---------- corner dock (the small icon in a screen corner, from Now-Next v3.4) ----------
let lastDock = '';
function pushDock() {
  if (!W || !W.dockStatus || !D) return;
  const wk = thisWeek(), cs = weekCommitments(wk).filter((c) => c.status !== 'deferred');
  const pend = cs.filter((c) => c.status === 'pending');
  const today = ymd();
  const over = D.commitments.filter((c) => c.status === 'pending' && c.forWeek <= wk && c.target && c.target < today);
  const dueToday = pend.filter((c) => c.target === today);
  const old = overdueWeekItems();
  const due = typeof checkinDue === 'function' ? checkinDue() : null;
  const f = cur && cur.first;
  const s = {
    rgb: f ? actColor(f.a) : '0, 229, 255',
    total: cs.length, done: cs.filter((c) => c.status === 'done').length, missed: cs.filter((c) => c.status === 'missed').length, left: pend.length,
    amber: dueToday.length + over.length > 0,
    red: over.length > 0 || old.length > 0,
    check: due && ['review', 'close'].includes(due.kind) ? (due.kind === 'review' ? `Monday check-in: ${old.length} from last week to mark` : 'Friday: close the week and plan the next') : '',
    next: f ? `${f.a.title} (${proj(f.a.projectId).name})${cur.pinned ? ' 📌' : ''}` : '',
    dueTxt: over.length ? `Overdue: ${over.slice(0, 2).map(cShort).join(', ')}${over.length > 2 ? '…' : ''}` : dueToday.length ? `Due today: ${dueToday.slice(0, 2).map(cShort).join(', ')}` : '',
  };
  const k = JSON.stringify(s);
  if (k !== lastDock) { lastDock = k; W.dockStatus(s); }
}
function dockUi() {
  const d = cfg.dock || '';
  const pinned = !!d && cfg.dockAutoTuck === false;
  $('tDock').title = d ? 'Tuck into the corner (Ctrl+Alt+P) · drag the card away to undock' : 'Dock to a corner as a small icon';
  $('tKeep').hidden = !d; $('tMin').hidden = !!d || !W;           // while docked, "keep on screen" takes the minimise button's place
  $('tKeep').classList.toggle('on', pinned); $('tKeep').setAttribute('aria-pressed', pinned);
  $('tKeep').title = pinned ? 'Pinned: stays on screen · click to let it tuck away when you click elsewhere' : 'Keep on screen (pin)';
  document.querySelectorAll('[data-dock]').forEach((b) => b.classList.toggle('on', b.dataset.dock === d));
  $('dockAuto').checked = cfg.dockAutoTuck === false; $('dockAutoL').hidden = !d;
  if (!d) document.body.classList.remove('tucked', 'dk-l', 'dk-r');
  pushDock();
}
$('tDock').onclick = async () => { if (!W) return; if (cfg.dock) W.dockToggle(); else { cfg = { ...cfg, ...(await W.dockSet('auto')) }; dockUi(); } };
document.querySelectorAll('[data-dock]').forEach((b) => { b.onclick = async () => { if (W) { cfg = { ...cfg, ...(await W.dockSet(b.dataset.dock || null)) }; dockUi(); } }; });
$('dockAuto').onchange = async (e) => { if (W) { cfg = { ...cfg, ...(await W.setConfig({ dockAutoTuck: !e.target.checked })) }; dockUi(); } };
$('tKeep').onclick = async () => { if (W) { cfg = { ...cfg, ...(await W.setConfig({ dockAutoTuck: cfg.dockAutoTuck === false })) }; dockUi(); } };
if (W && W.onConfig) W.onConfig((c) => { cfg = { ...cfg, ...c }; dockUi(); });
if (W && W.onOpenTab) W.onOpenTab((tab) => openDrawer(tab));
if (W && W.onDock) W.onDock(async ({ phase, corner }) => {
  const b = document.body;
  b.classList.toggle('dk-l', !!corner && corner[1] === 'l'); b.classList.toggle('dk-r', !!corner && corner[1] === 'r');
  if (phase === 'prep' || phase === 'tuck-now') {
    if (phase === 'tuck-now' && dOpen) { dOpen = false; dGen++; b.classList.remove('dopen'); renderSlideTab(); }
    b.classList.add('dk-still', 'tucked'); void b.offsetWidth; b.classList.remove('dk-still');
  } else if (phase === 'reveal') {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    b.classList.remove('tucked');
  } else if (phase === 'tuck') {
    if (view !== 'now') { setView('now'); renderCard(); }
    if (dOpen) await closeDrawer();
    b.classList.add('tucked');
    setTimeout(() => W.dockTucked(), 340);
  } else if (phase === 'off') b.classList.remove('tucked', 'dk-l', 'dk-r');
});
