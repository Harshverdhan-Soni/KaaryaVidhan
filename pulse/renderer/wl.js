// Project Pulse ↔ KaaryaVidhan Work Log Ledger — renderer side.
// The Work Log is the master for projects, activities and the daily log. Pulse mirrors them, and every change made in
// Pulse (progress logged, an activity or project added or edited, next week's commitments) is turned into a small
// operation, queued (it survives restarts and offline time) and sent to the Work Log's Firestore document.
// Pulse-only things — commitments' status and carry-overs, reasons, score, pin, priority, check-ins — stay on this PC.
let WLS = { connected: false, email: '', uid: '' };    // sign-in state from the main process
let wlState = 'off', wlMsg = '', wlFlushT = null, wlFlushing = false, wlPreview = null, wlLastPoll = 0, wlRefreshing = false;

// where Pulse syncs: KaaryaVidhan (Employee ID + PIN) or the old Work Log (email + password)
const WLN = () => (WLS.backend === 'kv' ? 'KaaryaVidhan' : 'Work Log');
const wlOn = () => !!(W && WLS.connected && D && D.wl && D.wl.linked && D.wl.uid === WLS.uid);
const wlNewId = (p) => p + '_' + Math.random().toString(36).slice(2, 9);   // same id style as the Work Log
const WL_STATUS = (s) => (s === 'On Hold' ? 'In Progress' : s);            // the Work Log has no "On Hold"
const WL_LOG_DAYS = 180;
function wlData() { if (!D.wl) D.wl = { linked: false, uid: '', queue: [], shadow: { p: {}, a: {}, weeks: {} } }; D.wl.queue = D.wl.queue || []; D.wl.shadow = D.wl.shadow || { p: {}, a: {}, weeks: {} }; return D.wl; }

// ---------- matching names (first connection) ----------
const STOP = new Set(['and', 'the', 'for', 'of', 'with', 'to', 'in', 'on', 'a', 'an', 'via', 'from', 'by']);
const toks = (s) => new Set(String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w.length > 1 && !STOP.has(w)));
function sim(a, b) {
  const A = toks(a), B = toks(b); if (!A.size || !B.size) return 0;
  let n = 0; for (const x of A) if (B.has(x) || [...B].some((y) => y.length > 3 && x.length > 3 && (y.startsWith(x) || x.startsWith(y)))) n++;
  return n / Math.min(A.size, B.size) * 0.7 + n / new Set([...A, ...B]).size * 0.3;
}
function bestWlActivity(a, state) {
  const p = proj(a.projectId); let best = null;
  for (const wp of state.projects || []) for (const wa of wp.activities || []) {
    const ts = sim(a.title, wa.name), ps = p ? sim(p.name, wp.name) : 0;
    const s = ts * 0.7 + ps * 0.3;
    if (ts >= 0.34 && s >= 0.42 && (!best || s > best.s)) best = { wp, wa, s };
  }
  return best;
}
function roleFrom(designation, group, name) {
  const s = `${designation || ''} ${group || ''} ${name || ''}`;
  if (/PMU|HMIS|L1 Support/i.test(s)) return 'PMU';
  if (/Faculty|Teach|Course|PGCP|PML|Lecture/i.test(s)) return 'Faculty';
  if (/PhD|Thesis|TKDE|GraphRAG/i.test(s)) return 'PhD';
  if (/Develop|AI\b|Engineer/i.test(s)) return 'Developer';
  return 'Other';
}
function commonFor(role, key) {   // most used designation / group among Work Log projects with this role
  const n = {}; for (const p of D.projects) if (p.wl && p.role === role && p[key]) n[p[key]] = (n[p[key]] || 0) + 1;
  return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || (key === 'group' ? 'Other' : ROLE_LONG[role] || role);
}

// ---------- Work Log → Pulse ----------
// ---------- planning fields shared with the Work Log page ----------
// due date, dependencies, urgent (+ when), ★ active and due-date history live on the Work Log activity,
// so Pulse and the web page's This week tab show the same thing.
const PLAN_F = ['due', 'deps', 'urgent', 'urgentAt', 'focus', 'dueHistory'];
function planVals(x) {   // normalised, comparable
  return { due: x.due || '', deps: x.deps || '', urgent: !!x.urgent, urgentAt: x.urgent ? +x.urgentAt || 0 : 0, focus: !!x.focus, dueHistory: JSON.stringify(x.dueHistory || []) };
}
function wlCommitOut(c) {   // Pulse commitment → Work Log (Work Log ids)
  const a = c.activityId && act(c.activityId), p = a && proj(a.projectId);
  if (c.activityId && (!a || !a.wl)) return null;
  const o = { id: c.id, activityId: a ? a.wl : null, projectId: p && p.wl ? p.wl : null };
  for (const k of ['text', 'deliverable', 'target', 'deps', 'forWeek', 'madeWeek', 'madeAt', 'status', 'reason', 'note', 'carry', 'origin', 'carriedFrom', 'resolvedAt', 'touchedAt', 'autoClosed']) o[k] = c[k] === undefined ? null : c[k];
  return o;
}
function wlReconcile(state, updateTime) {
  const wl = wlData(), sh = wl.shadow;
  // capture edits made here since the last save first (saving is debounced), so they aren't overwritten
  if (wl.updateTime && wlOn()) { try { wlDiff(); } catch (e) { console.error('wlDiff', e); } }
  // changes made here that are still waiting to go out win over what the Work Log says right now
  const pendA = {}, pendC = new Set(), pendDel = new Set(); let pendPlan = false;
  for (const o of wl.queue) {
    if (o.t === 'editActivity') pendA[o.activityId] = { ...(pendA[o.activityId] || {}), ...o.patch };
    else if (o.t === 'plan') pendPlan = true;
    else if (o.t === 'putCommit') pendC.add(o.item.id);
    else if (o.t === 'delCommit') pendDel.add(o.id);
  }
  const seenP = new Set(), seenA = new Set();
  (state.projects || []).forEach((wp, i) => {
    seenP.add(wp.id);
    let p = D.projects.find((x) => x.wl === wp.id);
    if (!p) { p = { id: uid(), wl: wp.id, color: PALETTE[(wp.colorSlot != null ? wp.colorSlot : i) % PALETTE.length][1], priority: 'Medium', createdAt: wp.createdAt ? parseYmd(wp.createdAt).getTime() : Date.now() }; D.projects.push(p); }
    p.name = wp.name || '(unnamed)'; p.designation = wp.designation || ''; p.group = wp.group || ''; p.role = roleFrom(wp.designation, wp.group, wp.name);
    p.archived = wp.active === false || !!wp.archivedAt; p.wlGone = false;
    sh.p[wp.id] = { name: p.name, designation: p.designation, group: p.group || 'Other', active: !p.archived };
    for (const wa of wp.activities || []) {
      seenA.add(wa.id);
      let a = D.activities.find((x) => x.wl === wa.id);
      if (!a) { a = { id: uid(), wl: wa.id, remarks: '', due: null, deps: '', unplanned: false, urgent: false, createdAt: wa.createdAt ? parseYmd(wa.createdAt).getTime() : Date.now(), updatedAt: 0 }; D.activities.push(a); }
      a.projectId = p.id; a.title = wa.name || '(unnamed)'; a.objective = wa.objective || '';
      const st = wa.status || 'Not Started';
      a.status = a.status === 'On Hold' && st !== 'Completed' ? 'On Hold' : st;          // keep Pulse's local "On Hold"
      a.pct = typeof wa.pct === 'number' ? wa.pct : null;
      a.archived = wa.active === false || !!wa.archivedAt;
      if (a.status !== 'Completed') a.completedAt = null;
      // planning fields: the Work Log copy wins once it exists; until then Pulse's own values are sent up
      if (wa.due !== undefined) a.due = wa.due || null;
      if (wa.deps !== undefined) a.deps = wa.deps || '';
      if (wa.urgent !== undefined) { a.urgent = !!wa.urgent; a.urgentAt = wa.urgent ? +wa.urgentAt || 0 : undefined; }
      if (wa.focus !== undefined) a.focus = !!wa.focus;
      if (wa.dueHistory !== undefined) a.dueHistory = wa.dueHistory || [];
      const pa = pendA[wa.id];
      if (pa) for (const k of PLAN_F) if (pa[k] !== undefined) a[k] = k === 'due' ? pa[k] || null : k === 'urgentAt' ? pa[k] || undefined : pa[k];
      if (a.status === 'Completed' || a.archived) a.focus = false;   // finished work drops off the Active list
      const pv = planVals(wa), shp = {};
      for (const k of PLAN_F) shp[k] = wa[k] === undefined ? undefined : pv[k];
      sh.a[wa.id] = { name: a.title, objective: a.objective, status: WL_STATUS(a.status), pct: a.pct, active: !a.archived, ...shp };
    }
  });
  // removed in the Work Log: archive here (history and commitments stay readable)
  for (const p of D.projects) if (p.wl && !seenP.has(p.wl)) { p.archived = true; p.wlGone = true; delete sh.p[p.wl]; }
  for (const a of D.activities) if (a.wl && !seenA.has(a.wl)) { a.archived = true; delete sh.a[a.wl]; }

  // daily logs of the last 180 days → Pulse's progress log (drives staleness, "touched", and report remarks)
  const cutoff = ymd(new Date(Date.now() - WL_LOG_DAYS * DAY));
  const byWl = new Map(D.activities.filter((a) => a.wl).map((a) => [a.wl, a]));
  const wlLogs = new Map((state.dailyLogs || []).filter((l) => l.date >= cutoff).map((l) => [l.id, l]));
  const queued = new Set(wl.queue.filter((o) => o.t === 'log').map((o) => o.id));
  // edits / deletions of entries made here and not confirmed yet win over the copy just fetched
  const pendLogEdit = new Map(wl.queue.filter((o) => o.t === 'editLog').map((o) => [o.id, o]));
  const pendLogDel = new Set(wl.queue.filter((o) => o.t === 'delLog').map((o) => o.id));
  // minutes logged on the web against things Pulse doesn't track (general notes, unmapped activities) — counted in "logged today"
  const xm = {}, recent = ymd(new Date(Date.now() - 14 * DAY));
  for (const l of state.dailyLogs || []) if (l.date >= recent && +l.hours > 0 && !byWl.has(l.activityId)) xm[l.date] = (xm[l.date] || 0) + Math.round(l.hours * 60);
  wl.extraMins = xm;
  // those entries themselves, so the Daily log tab can list, edit and delete them like the Work Log page does
  const pn = new Map((state.projects || []).map((p) => [p.id, p])), xcut = ymd(new Date(Date.now() - 60 * DAY));
  wl.extraLogs = (state.dailyLogs || []).filter((l) => l.date >= xcut && !byWl.has(l.activityId) && !pendLogDel.has(l.id)).map((l) => {
    const p = pn.get(l.projectId), a = p && (p.activities || []).find((x) => x.id === l.activityId), pe = pendLogEdit.get(l.id);
    const x = { wlId: l.id, date: l.date, pct: l.pct, status: l.status, mins: Math.round((+l.hours || 0) * 60), note: l.note || '', star: !!l.starAchievement, pName: p ? p.name : '', aName: a ? a.name : '' };
    if (pe) Object.assign(x, { pct: pe.pct, status: pe.status, mins: Math.round((+pe.hours || 0) * 60), note: pe.note, star: !!pe.star });
    return x;
  });
  D.log = D.log.filter((l) => {
    if (!l.wlId) return true;
    const w = wlLogs.get(l.wlId);
    if (!w) return queued.has(l.wlId) || (l.src !== 'wl' && l.at < parseYmd(cutoff).getTime());   // deleted in the Work Log
    const a = byWl.get(w.activityId); if (a) l.activityId = a.id;
    if (pendLogEdit.has(l.wlId)) return true;   // your edit is on its way
    l.pctTo = w.pct; l.statusTo = w.status; l.remark = w.note || ''; l.mins = Math.round((+w.hours || 0) * 60) || undefined; l.star = !!w.starAchievement || undefined;
    if (l.src === 'wl') l.at = parseYmd(w.date).getTime() + 12 * 3600e3;
    return true;
  });
  const have = new Set(D.log.map((l) => l.wlId).filter(Boolean));
  for (const w of wlLogs.values()) {
    if (have.has(w.id) || pendLogDel.has(w.id)) continue;
    const a = byWl.get(w.activityId); if (!a) continue;
    D.log.push({ id: uid(), wlId: w.id, src: 'wl', activityId: a.id, at: parseYmd(w.date).getTime() + 12 * 3600e3, pctFrom: null, pctTo: w.pct, statusFrom: '', statusTo: w.status, remark: w.note || '', mins: Math.round((+w.hours || 0) * 60) || undefined, star: !!w.starAchievement || undefined });
  }
  // ▲ ▼ order and pinned NOW
  const byWlA = new Map(D.activities.filter((a) => a.wl).map((a) => [a.wl, a]));
  if (state.plan && !pendPlan) {
    D.queue = (state.plan.order || []).map((w) => byWlA.get(w)).filter(Boolean).map((a) => a.id);
    const pa = state.plan.pin && byWlA.get(state.plan.pin);
    D.pin = pa ? { activityId: pa.id, at: (D.pin && D.pin.activityId === pa.id && D.pin.at) || Date.now() } : null;
    sh.plan = JSON.stringify({ order: state.plan.order || [], pin: state.plan.pin || null });
  }
  // commitments (shared both ways)
  sh.c = sh.c || {};
  if (state.commitments) {
    const remote = new Map(state.commitments.map((c) => [c.id, c]));
    D.commitments = D.commitments.filter((c) => remote.has(c.id) || !sh.c[c.id] || pendC.has(c.id));   // deleted on the web
    for (const rc of state.commitments) {
      if (pendC.has(rc.id) || pendDel.has(rc.id)) continue;
      const a = rc.activityId ? byWlA.get(rc.activityId) : null;
      if (rc.activityId && !a) continue;
      let c = D.commitments.find((x) => x.id === rc.id);
      if (!c) { c = { id: rc.id }; D.commitments.push(c); }
      for (const k of Object.keys(rc)) if (k !== 'id' && k !== 'activityId' && k !== 'projectId') c[k] = rc[k] === null && /^(text|deliverable|deps|note)$/.test(k) ? '' : rc[k];
      c.activityId = a ? a.id : null;
      sh.c[rc.id] = JSON.stringify(wlCommitOut(c));
    }
  }
  // last update per activity = newest log entry
  const last = {}; for (const l of D.log) if (!last[l.activityId] || l.at > last[l.activityId]) last[l.activityId] = l.at;
  for (const a of D.activities) if (a.wl) {
    a.updatedAt = Math.max(last[a.id] || 0, a.createdAt || 0) || a.updatedAt || Date.now();
    if (a.status === 'Completed' && !a.completedAt) a.completedAt = last[a.id] || Date.now();
  }
  wl.updateTime = updateTime; wl.lastSync = Date.now();
  save(); renderCard();
}

// ---------- Pulse → Work Log: what changed since the last sync becomes operations ----------
function wlQueue(op) {
  const q = wlData().queue;
  op.opId = uid();
  if (op.t === 'planned') { const i = q.findIndex((o) => !o.sent && o.t === 'planned' && o.week === op.week); if (i >= 0) q.splice(i, 1); }
  if (op.t === 'plan') { const i = q.findIndex((o) => !o.sent && o.t === 'plan'); if (i >= 0) q.splice(i, 1); }
  if (op.t === 'editLog') { const i = q.findIndex((o) => !o.sent && o.t === 'editLog' && o.id === op.id); if (i >= 0) q.splice(i, 1); }
  if (op.t === 'putCommit') { const i = q.findIndex((o) => !o.sent && o.t === 'putCommit' && o.item.id === op.item.id); if (i >= 0) q.splice(i, 1); }
  if (op.t === 'editActivity' || op.t === 'editProject') {   // fold into a waiting edit of the same item
    const k = op.activityId || op.projectId, prev = q.find((o) => !o.sent && o.t === op.t && (o.activityId || o.projectId) === k);
    if (prev) { Object.assign(prev.patch, op.patch); return; }
  }
  q.push(op);
}
function weekItems(wk) {
  return D.commitments.filter((c) => c.forWeek === wk && c.status !== 'deferred').sort((a, b) => (a.target || '').localeCompare(b.target || '') || a.madeAt - b.madeAt)
    .map((c) => { const a = c.activityId && act(c.activityId); return { pid: c.id, activity: cTitle(c), deliverable: c.deliverable || '', target_date: c.target ? (typeof niceDateLong === 'function' ? niceDateLong(c.target) : c.target) : '', dependencies: c.deps || (a && a.deps) || '' }; });
}
function niceDateLong(s) { const d = parseYmd(s); return `${pad(d.getDate())} ${MON[d.getMonth()]} ${d.getFullYear()}`; }
function wlDiff() {
  if (!wlOn()) return;
  const wl = wlData(), sh = wl.shadow; let n = wl.queue.length;
  // projects
  const liveP = new Set();
  for (const p of D.projects) {
    if (p.wlGone) continue;
    const cur = { name: p.name, designation: p.designation || commonFor(p.role, 'designation'), group: p.group || commonFor(p.role, 'group'), active: !p.archived };
    if (!p.wl) {
      p.wl = wlNewId('proj'); p.designation = cur.designation; p.group = cur.group;
      wlQueue({ t: 'addProject', id: p.wl, name: cur.name, designation: cur.designation, group: cur.group });
      if (!cur.active) wlQueue({ t: 'editProject', projectId: p.wl, patch: { active: false } });
      sh.p[p.wl] = cur; liveP.add(p.wl); continue;
    }
    liveP.add(p.wl);
    const prev = sh.p[p.wl]; if (!prev) { sh.p[p.wl] = cur; continue; }
    const patch = {}; for (const k of Object.keys(cur)) if (prev[k] !== cur[k]) patch[k] = cur[k];
    if (Object.keys(patch).length) { wlQueue({ t: 'editProject', projectId: p.wl, patch }); sh.p[p.wl] = cur; }
  }
  for (const id of Object.keys(sh.p)) if (!liveP.has(id) && sh.p[id].active) { wlQueue({ t: 'editProject', projectId: id, patch: { active: false } }); sh.p[id] = { ...sh.p[id], active: false }; }   // deleted in Pulse → archived there
  // activities
  const liveA = new Set();
  for (const a of D.activities) {
    const p = proj(a.projectId); if (!p || !p.wl || p.wlGone) continue;
    const cur = { name: a.title, objective: a.objective || '', status: WL_STATUS(a.status), pct: typeof a.pct === 'number' ? a.pct : 0, active: !a.archived, ...planVals(a) };
    if (!a.wl) {
      a.wl = wlNewId('act');
      wlQueue({ t: 'addActivity', projectId: p.wl, id: a.wl, name: cur.name, objective: cur.objective, status: cur.status, pct: cur.pct });
      const pv = planVals(a); wlQueue({ t: 'editActivity', projectId: p.wl, activityId: a.wl, patch: { ...pv, dueHistory: JSON.parse(pv.dueHistory) } });
      sh.a[a.wl] = cur; liveA.add(a.wl); continue;
    }
    liveA.add(a.wl);
    const prev = sh.a[a.wl]; if (!prev) { sh.a[a.wl] = cur; continue; }
    const patch = {}; for (const k of Object.keys(cur)) if (prev[k] !== cur[k]) patch[k] = k === 'dueHistory' ? JSON.parse(cur[k]) : k === 'due' ? cur[k] || '' : cur[k];
    if (Object.keys(patch).length) { wlQueue({ t: 'editActivity', projectId: p.wl, activityId: a.wl, patch }); sh.a[a.wl] = cur; }
  }
  for (const id of Object.keys(sh.a)) if (!liveA.has(id) && sh.a[id].active) { wlQueue({ t: 'editActivity', activityId: id, patch: { active: false } }); sh.a[id] = { ...sh.a[id], active: false }; }
  // progress logged in Pulse since connecting → the Work Log's daily log
  for (const l of D.log) {
    if (l.wlId || l.src === 'wl' || l.at < (wl.connectedAt || 0)) continue;
    const a = act(l.activityId), p = a && proj(a.projectId); if (!a || !a.wl || !p || !p.wl) continue;
    l.wlId = wlNewId('log');
    wlQueue({ t: 'log', id: l.wlId, projectId: p.wl, activityId: a.wl, date: ymd(l.at), pct: typeof l.pctTo === 'number' ? l.pctTo : null, status: WL_STATUS(l.statusTo || a.status), note: l.remark || 'Progress updated', hours: l.mins ? Math.round(l.mins / 60 * 10000) / 10000 : 0, star: !!l.star });
  }
  // ▲ ▼ order and pinned NOW
  const pinA = D.pin && act(D.pin.activityId);
  const planNow = JSON.stringify({ order: (D.queue || []).map((id) => act(id)).filter((a) => a && a.wl).map((a) => a.wl), pin: pinA && pinA.wl ? pinA.wl : null });
  if (sh.plan !== planNow) { const pn = JSON.parse(planNow); wlQueue({ t: 'plan', order: pn.order, pin: pn.pin, at: Date.now() }); sh.plan = planNow; }
  // commitments, one by one
  sh.c = sh.c || {};
  const liveC = new Set();
  for (const c of D.commitments) {
    const o = wlCommitOut(c); if (!o) continue;
    liveC.add(c.id);
    const j = JSON.stringify(o);
    if (sh.c[c.id] !== j) { wlQueue({ t: 'putCommit', item: o }); sh.c[c.id] = j; }
  }
  for (const id of Object.keys(sh.c)) if (!liveC.has(id) && !D.commitments.some((c) => c.id === id)) { wlQueue({ t: 'delCommit', id }); delete sh.c[id]; }
  // commitments → Section 6 "Activities planned for the ensuing week" of the week before
  const wk = thisWeek();
  const weeks = new Set([...D.commitments.filter((c) => c.forWeek >= wk).map((c) => c.forWeek), ...Object.keys(sh.weeks).filter((w) => w >= wk)]);
  for (const w of weeks) {
    const items = weekItems(w), j = JSON.stringify(items);
    if (sh.weeks[w] !== j) { wlQueue({ t: 'planned', week: addDays(w, -7), items }); sh.weeks[w] = j; }
  }
  if (wl.queue.length !== n || wl.queue.length) wlScheduleFlush();
}
function wlScheduleFlush(ms = 1500) { clearTimeout(wlFlushT); wlFlushT = setTimeout(wlFlush, ms); }
async function wlFlush() {
  if (!wlOn() || wlFlushing) return;
  const q = wlData().queue; if (!q.length) return;
  wlFlushing = true; setWl('busy');
  const ops = q.slice(0, 200); ops.forEach((o) => { o.sent = true; });
  let r; try { r = await W.wlApply(ops); } catch (e) { r = { ok: false, kind: 'error', error: e.message }; }
  wlFlushing = false;
  if (r.ok) {
    const done = new Set(r.applied); D.wl.queue = D.wl.queue.filter((o) => !done.has(o.opId));
    wlReconcile(r.state, r.updateTime); setWl('ok');
    if (r.skipped && r.skipped.length) toast(`Not saved in ${WLN()}: ${r.skipped[0].why}${r.skipped.length > 1 ? ` (+${r.skipped.length - 1} more)` : ''}`);
    if (D.wl.queue.length) wlScheduleFlush(500);
  } else { q.forEach((o) => { delete o.sent; }); wlFail(r); }
}
async function wlPoll() {
  if (!wlOn()) return;
  wlLastPoll = Date.now();
  // anything changed here that hasn't been queued yet (e.g. right after an update that shares new fields) goes out first
  try { wlDiff(); } catch (e) { console.error('wlDiff', e); }
  if (wlData().queue.length) return wlFlush();
  const r = await W.wlFetch();
  if (r.ok) { if (r.state && r.updateTime !== D.wl.updateTime) wlReconcile(r.state, r.updateTime); setWl('ok'); }
  else wlFail(r);
}
const WL_HELP = {
  offline: 'Offline — your changes are queued and will be sent when the connection is back.',
  auth: 'Signed out of the Work Log (password changed or session expired). Sign in again in Settings.',
  login: 'Wrong email or password.',
  referer: 'Your Firebase API key only accepts requests from your website. Enter that website address in Settings › Work Log and connect again.',
  key: 'The Firebase API key was rejected.',
  'api-off': 'The Identity Toolkit or Cloud Firestore API is switched off for this Firebase project.',
  denied: 'Firestore refused access (security rules).',
  throttle: 'Too many sign-in attempts — wait a few minutes and try again.',
  missing: 'Your Work Log has no data yet — open the Work Log once and sign in there first.',
};
const KV_HELP = {
  offline: WL_HELP.offline,
  auth: 'Signed out of KaaryaVidhan (your PIN was changed, or the session ended). Sign in again in Settings.',
  key: 'KaaryaVidhan refused the app key.',
  denied: 'KaaryaVidhan refused this (its access rules).',
  throttle: 'Too many wrong PINs — wait 15 minutes and try again.',
};
function wlFail(r) {
  wlMsg = WLS.backend === 'kv' ? (r.kind === 'login' ? r.error : KV_HELP[r.kind] || r.error || 'Sync failed') : WL_HELP[r.kind] || r.error || 'Sync failed';
  if (r.kind === 'auth') WLS.connected = false;
  setWl(r.kind === 'offline' ? 'offline' : r.kind === 'auth' ? 'auth' : 'error');
}
function setWl(s) { wlState = s; if (typeof wlSyncBtn === 'function') wlSyncBtn(); if (s === 'ok' || s === 'busy') wlMsg = ''; renderSaveState(); if (dTab === 'settings') renderTab(true); }
// the status pill on the card
function wlPill() {
  if (!D || !D.wl || !D.wl.linked) return null;
  const q = D.wl.queue.length;
  const N = WLN(), NU = N.toUpperCase();
  if (wlState === 'busy') return ['busy', 'SYNCING', `Sending to ${N}…`];
  if (!WLS.connected) return ['bad', `${NU} · SIGN IN`, wlMsg || `Not signed in to ${N}. Settings › Sync.`];
  if (wlState === 'offline') return ['busy', `OFFLINE · ${q} QUEUED`, wlMsg];
  if (wlState === 'error') return ['bad', 'SYNC ERROR', wlMsg];
  return [q ? 'busy' : 'ok', q ? `${NU} · ${q} WAITING` : `${NU} ✓`, `Synced with ${N}${D.wl.lastSync ? ' · ' + ago(D.wl.lastSync) + ' at ' + new Date(D.wl.lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}`];
}

// ---------- connecting ----------
async function wlConnect(email, password, referer) {
  setWl('busy'); wlMsg = '';
  const r = await W.wlConnect(email, password, referer);
  if (!r.ok) { wlFail(r); return r; }
  WLS = await W.wlStatus();
  if (!r.state) { wlFail({ kind: 'missing' }); return r; }
  const wl = wlData();
  if (wl.linked && wl.uid === r.uid) { wlReconcile(r.state, r.updateTime); setWl('ok'); wlPoll(); return r; }   // same account again
  const hasLocal = D.projects.some((p) => !p.wl) || D.commitments.length;
  if (hasLocal) { wlPreview = { state: r.state, updateTime: r.updateTime, uid: r.uid, plan: wlPlan(r.state) }; setWl('ok'); return r; }
  wlAdopt(r.state, r.updateTime, r.uid); return r;
}
function wlPlan(state) {
  const rows = [];
  for (const c of D.commitments) {
    if (!(c.status === 'pending' || c.forWeek >= thisWeek())) continue;
    const a = c.activityId && act(c.activityId);
    const m = a && (a.wl ? { wa: { name: a.title }, wp: { name: proj(a.projectId)?.name } } : bestWlActivity(a, state));
    rows.push({ from: cTitle(c), to: m ? `${m.wp.name} - ${m.wa.name}` : null });
  }
  const P = (state.projects || []).filter((p) => p.active !== false && !p.archivedAt);
  return { rows, projects: P.length, acts: P.reduce((t, p) => t + (p.activities || []).filter((a) => a.active !== false).length, 0), logs: (state.dailyLogs || []).length };
}
// First connection: the Work Log becomes the master list; your Pulse commitments are re-pointed to matching Work Log
// activities (or kept as free-text items); priorities and colours carry over to the matching projects.
function wlAdopt(state, updateTime, accountUid) {
  const oldP = D.projects.slice(), oldA = D.activities.slice();
  const map = new Map(), full = new Map(oldA.map((a) => [a.id, fullTitle(a)]));
  for (const a of oldA) { if (a.wl) map.set(a.id, a.wl); else { const m = bestWlActivity(a, state); if (m) map.set(a.id, m.wa.id); } }
  D.projects = D.projects.filter((p) => p.wl); D.activities = D.activities.filter((a) => a.wl);
  D.log = D.log.filter((l) => l.wlId); D.pin = null;
  D.wl = { linked: true, uid: accountUid, connectedAt: Date.now(), queue: [], shadow: { p: {}, a: {}, weeks: {} } };
  D.flags.welcome = false;
  wlReconcile(state, updateTime);
  for (const p of D.projects) {     // keep your priority and colour on the matching Work Log project
    let best = null; for (const o of oldP) if (!o.wl) { const s = sim(o.name, p.name); if (s >= 0.5 && (!best || s > best.s)) best = { o, s }; }
    if (best) { p.priority = best.o.priority || p.priority; p.color = best.o.color || p.color; }
  }
  const byWl = new Map(D.activities.map((a) => [a.wl, a.id]));
  for (const c of D.commitments) {
    if (!c.activityId) continue;
    const w = map.get(c.activityId), nid = w && byWl.get(w);
    if (nid) c.activityId = nid;
    else if (!act(c.activityId)) { c.text = full.get(c.activityId) || c.text || '(activity)'; c.activityId = null; }
  }
  D.wl.shadow.weeks[thisWeek()] = JSON.stringify(weekItems(thisWeek()));   // this week's plan belongs to last week's report: leave it as filed
  wlPreview = null;
  save(); renderCard(); setWl('ok');
  toast(`Connected — ${D.projects.filter((p) => !p.archived).length} ${WLS.backend === 'kv' ? 'tasks from KaaryaVidhan' : 'projects from your Work Log'}`);
}
async function wlDisconnect() {
  WLS = await W.wlDisconnect(); wlPreview = null; setWl('off'); renderCard();
}
// ↻ Refresh now: send what's waiting, then pull the latest from the Work Log
async function wlRefresh(quiet) {
  if (!wlOn() || wlRefreshing) return;
  wlRefreshing = true; const b = $('tSync'); if (b) b.classList.add('spin');
  const before = D.wl.updateTime;
  try { await wlPoll(); } finally {
    wlRefreshing = false; if (b) b.classList.remove('spin');
  }
  if (!quiet) toast(wlState === 'error' || wlState === 'offline' || !WLS.connected ? (wlMsg || `Could not reach ${WLN()}`) : D.wl.updateTime !== before ? `Updated from ${WLN()} ✓` : 'Already up to date ✓');
}
function wlSyncBtn() { const b = $('tSync'); if (b) b.hidden = !(D && D.wl && D.wl.linked); }
async function wlInit() {
  if (!W || !W.wlStatus) return;
  WLS = await W.wlStatus();
  wlSyncBtn();
  if (wlOn()) { setWl('ok'); wlPoll(); }
  setInterval(() => { wlSyncBtn(); wlPoll(); }, 20e3);   // background check every 20 s
  if (W.onWake) W.onWake(() => setTimeout(wlPoll, 3000));
  // coming back to the widget (click / Alt+Tab): pull right away
  window.addEventListener('focus', () => { if (Date.now() - wlLastPoll > 5000) wlRefresh(true); });
  const b = $('tSync'); if (b) b.onclick = () => wlRefresh(false);
  document.addEventListener('keydown', (e) => { if (e.key === 'F5') { e.preventDefault(); wlRefresh(false); } });
}

// ---------- Settings › Work Log box ----------
function wlBoxHtml() {
  const wl = D.wl || {}, on = wlOn(), kv = WLS.backend === 'kv', N = WLN();
  let h = `<div class="fbox" id="wlBox"><div class="fh">${kv ? `KaaryaVidhan (${esc(WLS.projectId || 'kaarya-tracker')})` : `KaaryaVidhan Work Log (Firebase · ${esc(WLS.projectId || 'work-log-ledger')})`}<span class="grow"></span>${on ? `<span class="pill ${wlState === 'error' || wlState === 'auth' ? 'bad' : wlState === 'offline' ? 'warn' : 'ok'}">${esc(wlPill()?.[1] || '')}</span>` : ''}</div>`;
  if (wlPreview) {
    const pl = wlPreview.plan, linked = pl.rows.filter((r) => r.to).length;
    h += `<div class="fld c6"><span>Signed in as ${esc(WLS.email)} — before switching over</span>
      <div style="font-size:.9em;line-height:1.5">${kv ? `KaaryaVidhan becomes the master list: your <b>${pl.projects}</b> accepted tasks, their <b>${pl.acts}</b> activities and your KaaryaVidhan daily log replace the projects and activities in Pulse.` : `Your Work Log becomes the master list: <b>${pl.projects}</b> projects, <b>${pl.acts}</b> activities and its daily log replace the projects and activities in Pulse.`}
      Of your <b>${pl.rows.length}</b> open commitments, <b>${linked}</b> will be linked to ${N} activities and <b>${pl.rows.length - linked}</b> kept as free-text items. Past weeks' history stays.</div></div>
      <div class="fld c6"><div class="rpt c4" style="max-height:11em;overflow:auto">${pl.rows.map((r) => `<span></span><span class="t" title="${esc(r.from)}">${esc(r.from)}</span><span class="mono muted">→</span><span class="r" title="${esc(r.to || '')}">${r.to ? esc(r.to) : '<i>free text</i>'}</span>`).join('')}</div></div>
      <div class="fbtns">${btn('wl-adopt', `Use my ${N} data`, 'pri sm')}${btn('wl-cancel', 'Cancel', 'sm')}<span class="status"></span></div>`;
  } else if (on) {
    h += `<div class="fld c6"><span>Connected</span><div style="font-size:.9em;line-height:1.5">Signed in as <b>${esc(WLS.email)}</b> · last synced ${wl.lastSync ? ago(wl.lastSync) + ', ' + new Date(wl.lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'} · ${wl.queue.length ? `<b>${wl.queue.length}</b> change(s) waiting` : 'nothing waiting'}${wlMsg ? `<br><span class="warnt">${esc(wlMsg)}</span>` : ''}</div>
      <div class="muted" style="font-size:.8em;margin-top:.3em">${kv
        ? 'Sent to KaaryaVidhan: progress you log (as Daily Log entries, which move the activity), edits and deletions of entries, NOW, ▲▼ order, ★ active, urgent, your own due dates and commitments. Projects you add here become your self-assigned tasks. Kept on this PC: score, priority and check-ins.'
        : 'Sent to the Work Log: progress you log (as Daily Log entries), new or edited projects and activities, and next week\u2019s commitments (Weekly Wrap-up › 6). Kept on this PC: commitment status, carry-overs, reasons, score, pin and priority.'}</div></div>
      <div class="fbtns">${btn('wl-sync', 'Sync now', 'sm')}${btn('wl-off', 'Disconnect', 'sm')}${kv ? '' : btn('wl-use-kv', 'Switch to KaaryaVidhan', 'sm')}<span class="status" id="wlMsg"></span></div>`;
  } else {
    const auth = wl.linked && !WLS.connected;
    h += `${auth ? '<div class="fld c6"><span class="warnt">Signed out — sign in again to resume syncing. Changes made meanwhile are queued.</span></div>' : ''}`;
    if (kv) h += `
      <label class="fld c2"><span>Employee ID</span><input id="wlEmail" autocomplete="username" value="${esc(WLS.uid || '')}" placeholder="as in KaaryaVidhan"></label>
      <label class="fld c2"><span>PIN</span><input id="wlPw" type="password" inputmode="numeric" maxlength="6" autocomplete="current-password" placeholder="used once, never stored"></label>
      <div class="fbtns">${btn('wl-connect', 'Sign in', 'pri sm')}${btn('wl-use-wl', 'Use the old Work Log instead', 'sm')}<span class="status ${wlState === 'error' ? 'err' : ''}" id="wlMsg">${esc(wlMsg) || 'Same Employee ID and PIN as the KaaryaVidhan website. Pulse keeps only a sign-in token, encrypted by Windows.'}</span></div>`;
    else h += `
      <label class="fld c2"><span>Work Log email</span><input id="wlEmail" type="email" autocomplete="username" value="${esc(WLS.email || 'harshverdhans@cdac.in')}"></label>
      <label class="fld c2"><span>Password</span><input id="wlPw" type="password" autocomplete="current-password" placeholder="used once, never stored"></label>
      <label class="fld c2"><span>Website address (only if your API key is restricted)</span><input id="wlRef" placeholder="https://your-site.netlify.app/" value="${esc(WLS.referer || '')}"></label>
      <div class="fbtns">${btn('wl-connect', 'Connect', 'pri sm')}${btn('wl-use-kv', 'Use KaaryaVidhan instead', 'sm')}<span class="status ${wlState === 'error' ? 'err' : ''}" id="wlMsg">${esc(wlMsg) || 'Pulse keeps only Google’s sign-in token, encrypted by Windows.'}</span></div>`;
  }
  return h + '</div>';
}
async function wlClick(a, el) {
  if (a === 'wl-connect') {
    const email = $('wlEmail').value.trim(), pw = $('wlPw').value, ref = $('wlRef') ? $('wlRef').value.trim() : '';
    if (!email || !pw) { $('wlMsg').textContent = WLS.backend === 'kv' ? 'Enter your Employee ID and PIN' : 'Enter your Work Log email and password'; return true; }
    el.disabled = true; el.textContent = 'Connecting…';
    const r = await wlConnect(email, pw, ref);
    if (r.ok) $('wlPw') && ($('wlPw').value = '');
    renderTab(); return true;
  }
  if (a === 'wl-adopt') { const p = wlPreview; if (p) wlAdopt(p.state, p.updateTime, p.uid); renderTab(); return true; }
  if (a === 'wl-cancel') { await wlDisconnect(); renderTab(); return true; }
  if (a === 'wl-off') { await wlDisconnect(); renderTab(); return true; }
  if (a === 'wl-sync') { await wlPoll(); renderTab(); return true; }
  if (a === 'wl-use-kv' || a === 'wl-use-wl') {   // switching where Pulse syncs: send what's waiting first, then sign in to the other
    if (wlOn() && wlData().queue.length) { await wlPoll(); if (wlData().queue.length) { const m = $('wlMsg'); if (m) m.textContent = 'Changes are still waiting to be sent. Try again once they are.'; return true; } }
    if (WLS.connected) await W.wlDisconnect();
    WLS = await W.wlBackend(a === 'wl-use-kv' ? 'kv' : 'wl'); wlMsg = ''; setWl('off'); renderCard(); renderTab(); return true;
  }
  return false;
}

// ---------- Daily log: edit / delete an entry (also in the Work Log) ----------
function dlogEdit(e, v) {   // e: entry from dayEntries(); v: { pct, status, mins, note, star }
  const hours = v.mins ? Math.round(v.mins / 60 * 10000) / 10000 : 0, wlStatus = WL_STATUS(v.status);
  if (e.l) {
    const l = e.l, a = act(l.activityId);
    Object.assign(l, { pctTo: v.pct, statusTo: v.status, remark: v.note, mins: v.mins || undefined, star: v.star || undefined });
    if (a) { a.pct = v.pct; a.status = v.status; if (v.pct >= 100) a.status = 'Completed'; }
    if (l.wlId && wlOn()) {
      const q = wlData().queue, unsent = q.find((o) => !o.sent && o.t === 'log' && o.id === l.wlId);
      if (unsent) Object.assign(unsent, { pct: v.pct, status: wlStatus, note: v.note || 'Progress updated', hours, star: !!v.star });
      else wlQueue({ t: 'editLog', id: l.wlId, pct: v.pct, status: wlStatus, hours, note: v.note, star: !!v.star });
    }
  } else if (e.x && wlOn()) {
    Object.assign(e.x, { pct: v.pct, status: wlStatus, mins: v.mins, note: v.note, star: !!v.star });
    wlQueue({ t: 'editLog', id: e.x.wlId, pct: v.pct, status: wlStatus, hours, note: v.note, star: !!v.star });
    const xm = wlData().extraMins || {}; xm[e.x.date] = (wlData().extraLogs || []).filter((x) => x.date === e.x.date).reduce((s, x) => s + (x.mins || 0), 0);
  }
  save(); if (wlOn()) wlScheduleFlush();
}
function dlogDelete(e) {
  if (e.l) {
    const l = e.l, a = act(l.activityId);
    D.log = D.log.filter((x) => x !== l);
    const q = wlOn() && l.wlId ? wlData().queue : null;
    const unsent = q && q.findIndex((o) => !o.sent && o.t === 'log' && o.id === l.wlId);
    if (q && unsent >= 0) q.splice(unsent, 1);                         // never reached the Work Log
    else if (q) wlQueue({ t: 'delLog', id: l.wlId });                  // the Work Log recalculates the activity
    if (a && !(q && unsent < 0)) {                                      // local only: keep the highest progress still logged
      const rest = D.log.filter((x) => x.activityId === a.id && typeof x.pctTo === 'number');
      if (rest.length) { const best = rest.reduce((m, x) => (x.pctTo >= m.pctTo ? x : m)); a.pct = best.pctTo; a.status = best.pctTo >= 100 ? 'Completed' : best.statusTo === 'Completed' ? 'In Progress' : best.statusTo || a.status; }
    }
  } else if (e.x && wlOn()) {
    const w = wlData(); w.extraLogs = (w.extraLogs || []).filter((x) => x !== e.x);
    if (w.extraMins && w.extraMins[e.x.date]) w.extraMins[e.x.date] = Math.max(0, w.extraMins[e.x.date] - (e.x.mins || 0));
    wlQueue({ t: 'delLog', id: e.x.wlId });
  }
  save(); if (wlOn()) wlScheduleFlush();
}
