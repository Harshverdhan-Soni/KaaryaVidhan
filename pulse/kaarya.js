// Project Pulse ↔ KaaryaVidhan (Firebase Realtime Database, project kaarya-tracker) — main-process side.
//
// Same interface as worklog.js (signIn, signOut, status, fetchDoc, apply), so the renderer's sync code is unchanged:
// fetchDoc() reads your KaaryaVidhan tasks, plan and daily log and hands them over in the Work Log's shape, and apply()
// turns Pulse's operations into the same writes the KaaryaVidhan web app makes (src/lib/db.js, weeklyDb.js).
//
//   Work Log / Pulse            KaaryaVidhan
//   project                  →  a task you have accepted                      /tasks/{taskId}
//   activity                 →  an activity of that task                      /tasks/{taskId}/activities/{actId}
//   daily log entry          →  /dailyLogs/{empId}/{date}/{id}  (+ the progress move, banked in /updates)
//   plan (order, NOW pin)    →  /plans/{empId}/order, /pin
//   ★ active, urgent, my due →  /plans/{empId}/flags/{taskId~actId}
//   commitments              →  /plans/{empId}/commitments/{id}
//
// Sign-in: Employee ID + PIN go once to the `login` Cloud Function, which returns a custom token; Identity Toolkit turns
// that into a refresh token. Only the refresh token is kept, encrypted by Windows. The PIN is never stored.
// A changed PIN or a deleted account revokes the refresh token: Pulse then shows "signed out".
const crypto = require('crypto');
const E = (() => { try { const m = require('electron'); return typeof m === 'object' ? m : {}; } catch { return {}; } })();

// Public web config of kaarya-tracker (the same values are in the web app's bundle). Access is controlled by the
// database rules, not by hiding these.
const LIVE = {
  apiKey: 'AIzaSyCN2mBxL0SPJUzWmS631NqBu-a8-Tc5EQs',
  dbUrl: 'https://kaarya-tracker-default-rtdb.asia-southeast1.firebasedatabase.app', ns: '',
  fnUrl: 'https://asia-south1-kaarya-tracker.cloudfunctions.net',
  idUrl: 'https://identitytoolkit.googleapis.com', stsUrl: 'https://securetoken.googleapis.com',
  referer: 'https://kaaryavidhan.netlify.app/',
};
// Local test mode (KaaryaVidhan's `npm run emulators`). Never touches live data.
const TEST = {
  apiKey: 'demo-key', dbUrl: 'http://127.0.0.1:9000', ns: 'demo-kaarya',
  fnUrl: 'http://127.0.0.1:5001/demo-kaarya/asia-south1',
  idUrl: 'http://127.0.0.1:9099/identitytoolkit.googleapis.com', stsUrl: 'http://127.0.0.1:9099/securetoken.googleapis.com',
  referer: '',
};
const LOG_DAYS = 180;

function createKaarya({ getCfg, setCfg, fetchImpl, crypt } = {}) {
  const kv = () => getCfg().kv || {};
  const testMode = () => process.env.PULSE_KV_TEST === '1' || !!kv().test;
  const conf = () => (testMode() ? TEST : LIVE);
  const doFetch = fetchImpl || (E.net && E.net.fetch ? (u, o) => E.net.fetch(u, o) : (u, o) => fetch(u, o));
  const ss = E.safeStorage;
  const enc = crypt ? crypt.enc : (s) => (ss && ss.isEncryptionAvailable() ? 'e:' + ss.encryptString(s).toString('base64') : null);
  const dec = crypt ? crypt.dec : (s) => { try { return s && s.startsWith('e:') ? ss.decryptString(Buffer.from(s.slice(2), 'base64')) : null; } catch { return null; } };
  let idToken = null, idExp = 0, memRt = null;

  async function call(url, opts = {}) {
    const ref = conf().referer;
    if (ref) opts = { ...opts, headers: { ...(opts.headers || {}), Referer: ref }, referrer: ref };
    let r;
    try { r = await doFetch(url, opts); }
    catch (e) { const err = new Error('offline'); err.kind = 'offline'; err.detail = e.message; throw err; }
    const text = await r.text();
    let body = null; try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }
    if (!r.ok) {
      const e = body && body.error;
      const msg = (e && (e.message || (typeof e === 'string' ? e : '') || e.status)) || `HTTP ${r.status}`;
      const err = new Error(msg); err.status = r.status; err.code = e && e.status; err.kind = classify(r.status, msg, e && e.status); throw err;
    }
    return body;
  }
  function classify(status, msg, code) {
    if (/referer|referrer/i.test(msg)) return 'referer';
    if (/API key not valid|API_KEY_INVALID/i.test(msg)) return 'key';
    if (code === 'RESOURCE_EXHAUSTED' || /TOO_MANY_ATTEMPTS/.test(msg)) return 'throttle';
    if (code === 'NOT_FOUND' || code === 'PERMISSION_DENIED' || code === 'INVALID_ARGUMENT') return 'login';   // the login function
    if (/permission denied/i.test(msg)) return 'denied';                                                         // database rules
    if (/TOKEN_EXPIRED|INVALID_REFRESH_TOKEN|USER_NOT_FOUND|USER_DISABLED|UNAUTHENTICATED|expired|invalid.*token|Unauthorized/i.test(msg) || status === 401) return 'auth';
    if (status === 404) return 'missing';
    return 'error';
  }

  // ---------- auth ----------
  async function signIn(empId, pin) {
    empId = String(empId || '').trim(); pin = String(pin || '').trim();
    const c = conf();
    const r1 = await call(`${c.fnUrl}/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: { empId, pin } }) });
    const r = await call(`${c.idUrl}/v1/accounts:signInWithCustomToken?key=${c.apiKey}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: r1.result.token, returnSecureToken: true }),
    });
    idToken = r.idToken; idExp = Date.now() + (Number(r.expiresIn) - 120) * 1000;
    const me = (await get(`employees/${empId}`)) || {};
    const rt = enc(r.refreshToken);
    if (!rt) memRt = r.refreshToken;          // no OS encryption available: keep it for this session only
    setCfg({ kv: { test: !!kv().test, empId, name: me.name || empId, rt, connectedAt: Date.now() } });
    return { email: `${me.name || empId} · ${empId}`, uid: empId, remembered: !!rt };
  }
  async function token() {
    if (idToken && Date.now() < idExp) return idToken;
    const rt = dec(kv().rt) || memRt;
    if (!rt) { const e = new Error('Not signed in'); e.kind = 'auth'; throw e; }
    const c = conf();
    const r = await call(`${c.stsUrl}/v1/token?key=${c.apiKey}`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(rt)}`,
    });
    idToken = r.id_token; idExp = Date.now() + (Number(r.expires_in) - 120) * 1000;
    if (r.refresh_token && r.refresh_token !== rt) { const e2 = enc(r.refresh_token); if (e2) setCfg({ kv: { ...kv(), rt: e2 } }); else memRt = r.refresh_token; }
    return idToken;
  }
  function signOut() { idToken = null; idExp = 0; memRt = null; setCfg({ kv: { test: !!kv().test } }); }
  const status = () => {
    const k = kv();
    return { backend: 'kv', connected: !!(k.empId && (k.rt || memRt)), email: k.empId ? `${k.name || k.empId} · ${k.empId}` : '', uid: k.empId || '',
             connectedAt: k.connectedAt || null, projectId: testMode() ? 'demo-kaarya (test)' : 'kaarya-tracker' };
  };
  const empId = () => kv().empId;

  // ---------- Realtime Database REST ----------
  const dbUrl = (path, tok, extra = '') => { const c = conf(); return `${c.dbUrl}/${path}.json?${c.ns ? `ns=${c.ns}&` : ''}auth=${tok}${extra ? '&' + extra : ''}`; };
  async function rtdb(path, opts, extra) {
    for (let i = 0; ; i++) {
      const t = await token();
      try { return await call(dbUrl(path, t, extra), opts); }
      catch (e) { if (e.kind === 'auth' && i === 0) { idToken = null; continue; } throw e; }
    }
  }
  const get = (path, extra) => rtdb(path, {}, extra);
  async function write(tree, patch) {
    if (!Object.keys(patch).length) return;
    await rtdb('', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) });
    if (tree) for (const [p, v] of Object.entries(patch)) setIn(tree, p, v);
  }

  async function load() {
    const me = empId();
    const cutoff = isoDate(new Date(Date.now() - LOG_DAYS * 86400e3));
    const [emp, tasks, groups, plan, logs] = await Promise.all([
      get(`employees/${me}`), get('tasks'), get('groups'), get(`plans/${me}`),
      get(`dailyLogs/${me}`, `orderBy=${encodeURIComponent('"$key"')}&startAt=${encodeURIComponent(`"${cutoff}"`)}`),
    ]);
    if (!emp) { const e = new Error('Your KaaryaVidhan account no longer exists.'); e.kind = 'auth'; throw e; }
    return { employees: { [me]: emp }, tasks: tasks || {}, groups: groups || {}, plans: { [me]: plan || {} }, dailyLogs: { [me]: logs || {} }, updates: {} };
  }
  const fingerprint = (t) => crypto.createHash('md5').update(JSON.stringify([t.employees, t.tasks, t.groups, t.plans, t.dailyLogs])).digest('hex');

  async function fetchDoc() {
    try { const t = await load(); return { state: toState(t, empId()), updateTime: fingerprint(t) }; }
    catch (e) { if (e.kind === 'auth') idToken = null; throw e; }
  }

  // Ops are applied one by one (each is safe to repeat). One the rules refuse is dropped and reported, so it can't
  // block the queue; the next fetch puts Pulse back in step with KaaryaVidhan.
  async function apply(ops) {
    const tree = await load(), me = empId();
    const ctx = { tree, me, emp: tree.employees[me], write: (p) => write(tree, p), get };
    const moved = new Set();   // activities whose progress a log entry in this batch already moves
    for (const op of ops) {
      if (op.t === 'log') moved.add(op.activityId);
      if (op.t === 'editLog' || op.t === 'delLog') { const f = findLog(tree, me, op.id); if (f && f.e.taskId) moved.add(synthId(f.e.taskId, f.e.actId)); }
    }
    const applied = [], skipped = [];
    for (const op of ops) {
      try { await applyOp(ctx, op, moved); }
      catch (e) { if (e.kind === 'denied' || e.kind === 'rule') skipped.push({ t: op.t, why: e.message }); else throw e; }
      applied.push(op.opId);
    }
    const fresh = await load();
    return { state: toState(fresh, me), updateTime: fingerprint(fresh), applied, skipped };
  }
  return { signIn, signOut, status, fetchDoc, apply };
}

// ---------- helpers ----------
const pad2 = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const isoOf = (ms) => (ms ? isoDate(new Date(ms)) : '');
const actKey = (taskId, actId) => `${taskId}~${actId}`;
// Activities made in Pulse keep Pulse's own id ("act_…", unique on its own); the rest are known as taskId~actId.
const synthId = (taskId, actId) => (/^act_/.test(actId) ? actId : actKey(taskId, actId));
function resolveAct(tree, id) {
  if (!id) return null;
  if (id.includes('~')) { const [taskId, actId] = id.split('~'); return tree.tasks[taskId] && tree.tasks[taskId].activities && tree.tasks[taskId].activities[actId] ? { taskId, actId } : null; }
  for (const [taskId, t] of Object.entries(tree.tasks)) if (t && t.activities && t.activities[id]) return { taskId, actId: id };
  return null;
}
function setIn(obj, path, v) {
  const ks = path.split('/').filter(Boolean); let o = obj;
  for (let i = 0; i < ks.length - 1; i++) { if (typeof o[ks[i]] !== 'object' || o[ks[i]] === null) { if (v === null) return; o[ks[i]] = {}; } o = o[ks[i]]; }
  if (v === null || v === undefined) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = JSON.parse(JSON.stringify(v));
}
function findLog(tree, me, id) {
  for (const [date, day] of Object.entries(tree.dailyLogs[me] || {})) if (day && day[id]) return { date, e: { id, ...day[id] } };
  return null;
}
const PUSH_CHARS = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
let lastPush = 0; const lastRand = [];
function pushId() {   // Firebase push key: time-ordered, so KaaryaVidhan sorts it like its own
  let now = Date.now(); const dup = now === lastPush; lastPush = now;
  let id = ''; for (let i = 0; i < 8; i++) { id = PUSH_CHARS.charAt(now % 64) + id; now = Math.floor(now / 64); }
  if (!dup) for (let i = 0; i < 12; i++) lastRand[i] = Math.floor(Math.random() * 64);
  else { let i = 11; for (; i >= 0 && lastRand[i] === 63; i--) lastRand[i] = 0; lastRand[i]++; }
  for (let i = 0; i < 12; i++) id += PUSH_CHARS.charAt(lastRand[i]);
  return id;
}
const ruleErr = (msg) => { const e = new Error(msg); e.kind = 'rule'; return e; };
const pctStatus = (pct) => (pct >= 100 ? 'Completed' : pct > 0 ? 'In Progress' : 'Not Started');

// ---------- KaaryaVidhan → the Work Log shape Pulse already understands ----------
function toState(tree, me) {
  const plan = tree.plans[me] || {}, flags = plan.flags || {};
  const groupName = (gid) => (gid && tree.groups[gid] && tree.groups[gid].name) || '';
  const projects = [];
  for (const [taskId, t] of Object.entries(tree.tasks)) {
    if (!t || !t.members || !t.members[me] || t.members[me].state !== 'accepted' || t.status === 'cancelled') continue;
    const done = !!t.completedAt || t.status === 'completed';
    const acts = Object.entries(t.activities || {}).sort((a, b) => (a[1].order ?? 0) - (b[1].order ?? 0));
    projects.push({
      id: taskId, name: t.title || '(untitled)', designation: t.department || 'KaaryaVidhan', group: groupName(t.groupId) || 'Other',
      active: !done, archivedAt: done ? isoOf(t.completedAt) || isoOf(Date.now()) : null, createdAt: isoOf(t.createdAt || t.startDate),
      activities: acts.map(([actId, a]) => {
        const f = flags[actKey(taskId, actId)] || {}, pct = Number(a.progress) || 0;
        const due = a.due ? isoOf(a.due) : f.due || isoOf(t.deadline);
        const hist = Object.entries(f.dueHistory || {}).sort((x, y) => +x[0] - +y[0]).map(([at, h]) => ({ from: h.from, to: h.to, at: +at }));
        return { id: synthId(taskId, actId), name: a.title || '(untitled)', objective: a.objective || '', status: pctStatus(pct), pct, active: true,
                 createdAt: isoOf(t.createdAt || t.startDate), archivedAt: null, baselinePct: 0, baselineStatus: 'Not Started',
                 due, deps: a.deps || '', urgent: !!f.urgent && pct < 100, urgentAt: f.urgent && pct < 100 ? +f.urgentAt || 0 : 0, focus: !!f.focus && pct < 100, dueHistory: hist };
      }),
    });
  }
  const dailyLogs = [];
  for (const [date, day] of Object.entries(tree.dailyLogs[me] || {})) for (const [id, e] of Object.entries(day || {})) {
    const hours = (Number(e.minutes) || 0) / 60;
    if (e.taskId) dailyLogs.push({ id, date, projectId: e.taskId, activityId: synthId(e.taskId, e.actId), pct: Number(e.pct) || 0, status: pctStatus(Number(e.pct) || 0), hours, note: e.note || '', starAchievement: !!e.star });
    else dailyLogs.push({ id, date, projectId: '', activityId: '', pct: 0, status: '', hours, note: e.note || '', starAchievement: e.tag === 'achievement' });
  }
  const keyToId = (k) => { if (!k) return null; const [taskId, actId] = String(k).split('~'); return actId ? synthId(taskId, actId) : null; };
  const C = ['text', 'deliverable', 'target', 'deps', 'forWeek', 'madeWeek', 'madeAt', 'status', 'reason', 'note', 'carry', 'origin', 'carriedFrom', 'resolvedAt', 'touchedAt', 'autoClosed'];
  const commitments = Object.entries(plan.commitments || {}).map(([id, c]) => {
    const o = { id, activityId: c.taskId && c.actId ? synthId(c.taskId, c.actId) : null, projectId: c.taskId || null };
    for (const k of C) o[k] = c[k] === undefined ? null : c[k];
    if (o.status == null) o.status = 'pending';
    if (o.carry == null) o.carry = 0;
    return o;
  });
  return {
    projects, dailyLogs, commitments, weekData: {},
    plan: { order: (plan.order || []).map(keyToId).filter(Boolean), pin: keyToId(plan.pin), at: plan.orderAt || 0 },
  };
}

// ---------- progress: the same rules as KaaryaVidhan's src/lib/db.js ----------
// C1: the task's creator reaching 100% on their own task is approved in the same write.
const autoApproves = (task, me, v) => (Number(v) || 0) >= 99.5 && task.createdBy === me;
function progressPatch(task, actId, next, me, { corrects } = {}) {
  const prev = Number(task.activities?.[actId]?.progress) || 0;
  const val = Math.max(0, Math.min(100, Math.round(next)));
  if (val === prev) return null;
  const now = Date.now(), updId = pushId();
  const row = { actId, empId: me, from: prev, to: val, delta: val - prev, at: now };
  if (corrects) row.corrects = corrects;
  const T = `tasks/${task.id}`, A = `${T}/activities/${actId}`;
  const patch = { [`${A}/progress`]: val, [`${A}/updatedBy`]: me, [`${A}/updatedAt`]: now, [`${T}/lastActivityAt`]: now, [`updates/${task.id}/${updId}`]: row };
  const approved = autoApproves(task, me, val);
  patch[`${A}/approvedAt`] = approved ? now : null;
  patch[`${A}/approvedBy`] = approved ? me : null;
  const acts = { ...(task.activities || {}) };
  acts[actId] = { ...acts[actId], progress: val, approvedAt: approved ? now : null };
  const all = Object.values(acts);
  const completed = all.length > 0 && all.every((a) => (Number(a.progress) || 0) >= 99.5 && a.approvedAt);
  if (completed) { patch[`${T}/completedAt`] = now; patch[`${T}/status`] = 'completed'; }
  else if (task.completedAt) { patch[`${T}/completedAt`] = null; patch[`${T}/status`] = 'active'; }
  return { patch, updId, prev, val, approved, completed };
}
function afterProgressPatch(task, actId, res, me, meName, how) {
  const title = task.activities?.[actId]?.title || actId, now = Date.now(), p = {};
  p[`audit/${task.id}/${pushId()}`] = { empId: me, action: 'progress', detail: `${title}: ${res.prev}% → ${res.val}%${how}`, at: now };
  if (res.approved) p[`audit/${task.id}/${pushId()}`] = { empId: me, action: 'approved activity', detail: `${title} (own task)${res.completed ? ' — task complete' : ''}`, at: now };
  else if (res.val >= 100 && res.prev < 100 && task.createdBy && task.createdBy !== me) {
    const nid = pushId();   // hitting 100% is a claim the task's owner signs off
    p[`notifications/${task.createdBy}/${nid}`] = { id: nid, type: 'validate', taskId: task.id, title: `Ready for your approval: ${title}`, body: `${meName} marked it complete in "${task.title}".`, at: now, read: false };
  }
  return p;
}
// C3: deleting or editing an entry may take back its move only while that move is still the latest one standing.
function latestStandingMove(updates, actId) {
  const rows = Object.entries(updates || {}).map(([id, u]) => ({ id, ...u }));
  const corrected = new Set(rows.filter((u) => u.corrects).map((u) => u.corrects));
  return rows.filter((u) => u.actId === actId && !u.corrects && !corrected.has(u.id))
    .sort((a, b) => (b.at || 0) - (a.at || 0) || (b.id < a.id ? -1 : b.id > a.id ? 1 : 0))[0] || null;
}
function deleteEffect(entry, { task, updates, myState }) {
  if (!entry?.taskId || !entry.updId || myState !== 'accepted') return 'logOnly';
  const act = task?.activities?.[entry.actId]; if (!act) return 'logOnly';
  const latest = latestStandingMove(updates, entry.actId);
  if (!latest || latest.id !== entry.updId) return 'logOnly';
  if ((Number(act.progress) || 0) !== (Number(entry.pct) || 0)) return 'logOnly';
  return 'revert';
}

// ---------- operations ----------
async function applyOp(ctx, op, moved) {
  const { tree, me, emp } = ctx, now = Date.now();
  const isAdmin = emp.role === 'admin';
  const taskOf = (id) => (tree.tasks[id] ? { ...tree.tasks[id], id } : null);
  const accepted = (t) => t && t.members && t.members[me] && t.members[me].state === 'accepted';
  const canEditTask = (t) => t && (isAdmin || t.createdBy === me);
  const groupIdByName = (name) => { const n = String(name || '').trim().toLowerCase(); if (!n || n === 'other') return null; const g = Object.entries(tree.groups).find(([, x]) => String(x.name || '').trim().toLowerCase() === n); return g ? g[0] : null; };
  const updatesOf = async (taskId) => (tree.updates[taskId] = (await ctx.get(`updates/${taskId}`)) || {});
  const flagPath = (k) => `plans/${me}/flags/${k}`;
  const move = async (task, actId, val, how, opts) => {
    const res = progressPatch(task, actId, val, me, opts); if (!res) return null;
    return res;
  };
  const finish = async (task, actId, res, how) => { if (res) try { await ctx.write(afterProgressPatch(task, actId, res, me, emp.name || me, how)); } catch { /* the audit line and notice never undo the move */ } };

  switch (op.t) {
    case 'addProject': {   // a new self task, with you as its only (accepted) member
      if (tree.tasks[op.id]) return;
      const start = new Date(); start.setHours(0, 0, 0, 0);
      const end = new Date(); end.setMonth(end.getMonth() + 3); end.setHours(23, 59, 59, 0);
      const task = { id: op.id, title: String(op.name || 'Untitled').trim(), description: '', department: emp.department || '', origin: 'self',
                     startDate: start.getTime(), deadline: end.getTime(), status: 'active', members: { [me]: { state: 'accepted', at: now } },
                     createdBy: me, createdAt: now };
      const gid = groupIdByName(op.group); if (gid) task.groupId = gid;
      await ctx.write({ [`tasks/${op.id}`]: task, [`audit/${op.id}/${pushId()}`]: { empId: me, action: 'created', detail: `${task.title} (from Project Pulse)`, at: now } });
      return;
    }
    case 'editProject': {
      const t = taskOf(op.projectId); if (!canEditTask(t)) return;   // only the task's creator renames it
      const p = {};
      if (op.patch.name !== undefined && String(op.patch.name).trim() && op.patch.name !== t.title) p[`tasks/${t.id}/title`] = String(op.patch.name).trim();
      if (op.patch.group !== undefined) { const g = groupIdByName(op.patch.group); if ((g || null) !== (t.groupId || null) && (g || op.patch.group === 'Other')) p[`tasks/${t.id}/groupId`] = g; }
      await ctx.write(p);   // archiving a project in Pulse does not close the task: do that in KaaryaVidhan
      return;
    }
    case 'addActivity': {
      const t = taskOf(op.projectId);
      if (!t) throw ruleErr('That task is no longer in KaaryaVidhan.');
      if (t.activities && t.activities[op.id]) return;
      if (!(canEditTask(t) || (t.allowMemberActivities === true && accepted(t))))
        throw ruleErr(`Only the person who assigned "${t.title}" can add activities to it.`);
      const order = Object.values(t.activities || {}).reduce((m, a) => Math.max(m, a.order ?? 0), -1) + 1;
      const a = { title: String(op.name || 'Untitled').trim(), order, progress: 0, blocked: false, addedBy: me };
      const p = { [`tasks/${t.id}/activities/${op.id}`]: a, [`tasks/${t.id}/lastActivityAt`]: now };
      if (t.completedAt) { p[`tasks/${t.id}/completedAt`] = null; p[`tasks/${t.id}/status`] = 'active'; }
      await ctx.write(p);
      if (op.objective && canEditTask(t)) await ctx.write({ [`tasks/${t.id}/activities/${op.id}/objective`]: String(op.objective).slice(0, 1000) });
      await ctx.write({ [`audit/${t.id}/${pushId()}`]: { empId: me, action: 'added activity', detail: a.title, at: now } });
      if (+op.pct > 0 && accepted(t)) { const t2 = taskOf(t.id), res = await move(t2, op.id, +op.pct); if (res) { await ctx.write(res.patch); await finish(t2, op.id, res, ' (Project Pulse)'); } }
      return;
    }
    case 'editActivity': {
      const r = resolveAct(tree, op.activityId); if (!r) return;
      const t = taskOf(r.taskId), a = t.activities[r.actId], P = op.patch, k = actKey(r.taskId, r.actId), A = `tasks/${t.id}/activities/${r.actId}`;
      const f = ((tree.plans[me] || {}).flags || {})[k] || {};
      const p = {};
      if (canEditTask(t)) {
        if (P.name !== undefined && String(P.name).trim() && P.name !== a.title) p[`${A}/title`] = String(P.name).trim();
        if (P.objective !== undefined && (P.objective || '') !== (a.objective || '')) p[`${A}/objective`] = P.objective ? String(P.objective).slice(0, 1000) : null;
      }
      if (P.deps !== undefined && accepted(t) && (P.deps || '') !== (a.deps || '')) p[`${A}/deps`] = P.deps ? String(P.deps).slice(0, 500) : null;
      // ★ active / urgent are yours alone, in your plan
      if (P.focus !== undefined && !!P.focus !== !!f.focus) p[`${flagPath(k)}/focus`] = P.focus ? true : null;
      if (P.urgent !== undefined && !!P.urgent !== !!f.urgent) { p[`${flagPath(k)}/urgent`] = P.urgent ? true : null; p[`${flagPath(k)}/urgentAt`] = P.urgent ? +P.urgentAt || now : null; if (P.urgent) p[`${flagPath(k)}/focus`] = true; }
      // a due date set in Pulse is your own target; the assigner's date (if any) still wins
      if (P.due !== undefined && !a.due) {
        const was = f.due || '', want = P.due || '';
        if (want !== was && want !== isoOf(t.deadline)) { p[`${flagPath(k)}/due`] = want || null; if (was && want) p[`${flagPath(k)}/dueHistory/${now}`] = { from: was, to: want }; }
        else if (want === isoOf(t.deadline) && was) p[`${flagPath(k)}/due`] = null;
      }
      if (Object.keys(p).length) await ctx.write(p);
      // progress moved without a log entry (e.g. edited in the activity form) — like the slider in KaaryaVidhan
      if (typeof P.pct === 'number' && !moved.has(op.activityId) && accepted(t)) {
        const t2 = taskOf(t.id), res = await move(t2, r.actId, P.pct);
        if (res) { await ctx.write(res.patch); await finish(t2, r.actId, res, ' (Project Pulse)'); }
      }
      return;
    }
    case 'log': {
      const r = resolveAct(tree, op.activityId);
      if (!r) throw ruleErr('That activity is no longer in KaaryaVidhan.');
      const t = taskOf(r.taskId);
      if (!accepted(t)) throw ruleErr(`You are no longer on "${t.title}", so progress can't be logged there.`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(op.date || '')) throw ruleErr('Log entry without a date.');
      const day = (tree.dailyLogs[me] || {})[op.date] || {};
      if (day[op.id]) return;                          // already there (a retry)
      const from = Number(t.activities[r.actId].progress) || 0;
      const want = typeof op.pct === 'number' ? op.pct : from;
      const pct = Math.max(from, Math.min(100, Math.round(want)));   // a log never lowers progress (C3)
      const entry = { minutes: Math.max(0, Math.min(1440, Math.round((+op.hours || 0) * 60))), note: String(op.note || '').slice(0, 2000), at: now,
                      taskId: r.taskId, actId: r.actId, from, pct, star: !!op.star };
      const res = progressPatch(t, r.actId, pct, me);
      if (res) entry.updId = res.updId;
      await ctx.write({ ...(res ? res.patch : {}), [`dailyLogs/${me}/${op.date}/${op.id}`]: entry });
      await finish(t, r.actId, res, ' (Daily Log)');
      return;
    }
    case 'editLog': {
      const found = findLog(tree, me, op.id); if (!found) return;
      const { date, e } = found, next = { ...e }; delete next.id;
      next.minutes = Math.max(0, Math.min(1440, Math.round((+op.hours || 0) * 60)));
      if (op.note != null) next.note = String(op.note).slice(0, 2000);
      next.editedAt = now;
      if (!e.taskId) { next.tag = op.star ? 'achievement' : 'other'; await ctx.write({ [`dailyLogs/${me}/${date}/${op.id}`]: next }); return; }
      next.star = !!op.star;
      let patch = {}, base = null, last = null;
      const want = typeof op.pct === 'number' ? Math.round(op.pct) : null;
      if (want != null && want !== Number(e.pct)) {
        if (want < Number(e.from)) throw ruleErr('Progress cannot go below where this entry started.');
        const t = taskOf(e.taskId);
        if (!t || !accepted(t)) throw ruleErr("You are no longer on that task, so this entry's % can't change.");
        if (e.updId) {
          const updates = await updatesOf(e.taskId);
          if (deleteEffect(e, { task: t, updates, myState: 'accepted' }) !== 'revert') throw ruleErr("Someone has moved this activity since, so this entry's % can no longer change.");
          const rev = progressPatch(t, e.actId, e.from, me, { corrects: e.updId });
          if (rev) Object.assign(patch, rev.patch);
          base = { ...t, activities: { ...t.activities, [e.actId]: { ...t.activities[e.actId], progress: Number(e.from), approvedAt: null } } };
        } else {
          if ((Number(t.activities[e.actId]?.progress) || 0) !== Number(e.pct)) throw ruleErr("This activity has moved since, so this entry's % can no longer change.");
          base = t; next.from = Number(e.pct);
        }
        last = progressPatch(base, e.actId, want, me);
        if (last) { Object.assign(patch, last.patch); next.updId = last.updId; } else delete next.updId;
        next.pct = want;
      }
      await ctx.write({ ...patch, [`dailyLogs/${me}/${date}/${op.id}`]: next });
      if (last && base) await finish(base, e.actId, { ...last, prev: Number(e.pct) }, ' (Daily Log entry edited)');
      return;
    }
    case 'delLog': {
      const found = findLog(tree, me, op.id); if (!found) return;
      const { date, e } = found; let patch = {}, res = null, t = null;
      if (e.taskId && e.updId) {
        t = taskOf(e.taskId);
        const updates = await updatesOf(e.taskId);
        if (t && deleteEffect(e, { task: t, updates, myState: t.members?.[me]?.state }) === 'revert') {
          res = progressPatch(t, e.actId, e.from, me, { corrects: e.updId });
          if (res) patch = res.patch;
        }
      }
      await ctx.write({ ...patch, [`dailyLogs/${me}/${date}/${op.id}`]: null });
      if (res) try { await ctx.write({ [`audit/${t.id}/${pushId()}`]: { empId: me, action: 'progress', detail: `${t.activities?.[e.actId]?.title || e.actId}: ${res.prev}% → ${res.val}% (Daily Log entry deleted)`, at: now } }); } catch { /* audit only */ }
      return;
    }
    case 'plan': {
      const toKey = (id) => { const r = resolveAct(tree, id); return r ? actKey(r.taskId, r.actId) : null; };
      const order = (op.order || []).map(toKey).filter(Boolean), pin = op.pin ? toKey(op.pin) : null;
      const p = { [`plans/${me}/order`]: order.length ? order : null, [`plans/${me}/orderAt`]: op.at || now, [`plans/${me}/pin`]: pin };
      if (pin) p[`${flagPath(pin)}/focus`] = true;
      await ctx.write(p);
      return;
    }
    case 'putCommit': {
      const it = op.item || {}; if (!it.id || /[.#$\[\]\/]/.test(it.id)) throw ruleErr('Commitment with an unusable id.');
      const c = {};
      if (it.activityId) { const r = resolveAct(tree, it.activityId); if (!r) throw ruleErr('That commitment points to an activity that is no longer in KaaryaVidhan.'); c.taskId = r.taskId; c.actId = r.actId; }
      for (const k of ['text', 'deliverable', 'target', 'deps', 'forWeek', 'madeWeek', 'madeAt', 'status', 'reason', 'note', 'carry', 'origin', 'carriedFrom', 'resolvedAt', 'touchedAt', 'autoClosed'])
        if (it[k] !== null && it[k] !== undefined && !(it[k] === '' && (k === 'text' ? !!c.taskId : k === 'reason' || k === 'origin'))) c[k] = it[k];
      const isNew = !((tree.plans[me] || {}).commitments || {})[it.id];
      const p = { [`plans/${me}/commitments/${it.id}`]: c };
      if (isNew && c.taskId && c.status === 'pending') p[`${flagPath(actKey(c.taskId, c.actId))}/focus`] = true;   // committing puts it on your list
      await ctx.write(p);
      return;
    }
    case 'delCommit': await ctx.write({ [`plans/${me}/commitments/${op.id}`]: null }); return;
    case 'planned': return;   // KaaryaVidhan's wrap-up fills section 6 from next week's commitments itself
    default: return;
  }
}

module.exports = { createKaarya, toState, progressPatch, deleteEffect, latestStandingMove, pushId, synthId };
