// Project Pulse ↔ KaaryaVidhan Work Log Ledger (Firebase) — main-process side.
// The Work Log keeps everything in ONE Firestore document: trackers/{uid}.state (projects, dailyLogs, weekData, …).
// Pulse signs in as the user (Email/Password), reads that document, and writes changes back as small "operations"
// applied to a fresh copy of the document, committed only if nobody else saved in between (else: re-read and retry).
// The password is used once to sign in and never stored; only Google's refresh token is kept, encrypted by Windows.
const { net, safeStorage } = require('electron');

// From worklogledgerfirebase10/index.html (FIREBASE_CONFIG). Public by design: the data is protected by the
// Firestore rule "request.auth.uid == uid", not by hiding these values.
const DEFAULTS = { apiKey: 'AIzaSyDyCkYLpi0oZ8KNwOxZ-XomqyMjzqC0jaI', projectId: 'work-log-ledger' };

function createWorklog({ getCfg, setCfg }) {
  const conf = () => ({ ...DEFAULTS, ...((getCfg().wl || {}).firebase || {}) });
  let idToken = null, idExp = 0;

  async function call(url, opts = {}) {
    // If the API key is restricted to a website address, send that address as the Referer
    const ref = (getCfg().wl || {}).referer || '';
    if (ref) opts = { ...opts, headers: { ...(opts.headers || {}), Referer: ref }, referrer: ref };
    let r;
    try { r = await net.fetch(url, opts); }
    catch (e) { const err = new Error('offline'); err.kind = 'offline'; err.detail = e.message; throw err; }
    const text = await r.text();
    let body = null; try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }
    if (!r.ok) {
      const e = Array.isArray(body) ? body[0] && body[0].error : body && body.error;
      const msg = (e && (e.message || e.status)) || `HTTP ${r.status}`;
      const err = new Error(msg); err.status = r.status; err.code = e && e.status; err.kind = classify(r.status, msg, e && e.status); throw err;
    }
    return body;
  }
  function classify(status, msg, code) {
    if (/referer|referrer/i.test(msg)) return 'referer';
    if (/API key not valid|API_KEY_INVALID/i.test(msg)) return 'key';
    if (/API.*(has not been used|is disabled)|SERVICE_DISABLED/i.test(msg)) return 'api-off';
    if (/INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND|INVALID_EMAIL/.test(msg)) return 'login';
    if (/TOKEN_EXPIRED|INVALID_REFRESH_TOKEN|USER_NOT_FOUND|USER_DISABLED|UNAUTHENTICATED/.test(msg) || status === 401) return 'auth';
    if (/TOO_MANY_ATTEMPTS/.test(msg)) return 'throttle';
    if (code === 'FAILED_PRECONDITION' || code === 'ABORTED' || status === 409) return 'conflict';
    if (code === 'PERMISSION_DENIED' || status === 403) return 'denied';
    if (code === 'NOT_FOUND' || status === 404) return 'missing';
    return 'error';
  }

  // ---------- auth ----------
  const enc = (s) => (safeStorage.isEncryptionAvailable() ? 'e:' + safeStorage.encryptString(s).toString('base64') : null);
  const dec = (s) => { try { return s && s.startsWith('e:') ? safeStorage.decryptString(Buffer.from(s.slice(2), 'base64')) : null; } catch { return null; } };
  async function signIn(email, password, referer) {
    const wl = { ...(getCfg().wl || {}), referer: (referer || '').trim() };
    setCfg({ wl });
    const r = await call(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${conf().apiKey}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    idToken = r.idToken; idExp = Date.now() + (Number(r.expiresIn) - 120) * 1000;
    const rt = enc(r.refreshToken);
    setCfg({ wl: { ...wl, email: r.email, uid: r.localId, rt, connectedAt: Date.now() } });
    if (!rt) { memRt = r.refreshToken; }       // no OS encryption available: keep it for this session only
    return { email: r.email, uid: r.localId, remembered: !!rt };
  }
  let memRt = null;
  async function token() {
    if (idToken && Date.now() < idExp) return idToken;
    const wl = getCfg().wl || {};
    const rt = dec(wl.rt) || memRt;
    if (!rt) { const e = new Error('Not signed in'); e.kind = 'auth'; throw e; }
    const r = await call(`https://securetoken.googleapis.com/v1/token?key=${conf().apiKey}`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(rt)}`,
    });
    idToken = r.id_token; idExp = Date.now() + (Number(r.expires_in) - 120) * 1000;
    if (r.refresh_token && r.refresh_token !== rt) { const e2 = enc(r.refresh_token); if (e2) setCfg({ wl: { ...wl, rt: e2 } }); else memRt = r.refresh_token; }
    return idToken;
  }
  function signOut() { idToken = null; idExp = 0; memRt = null; const wl = getCfg().wl || {}; setCfg({ wl: { referer: wl.referer || '' } }); }
  const status = () => { const wl = getCfg().wl || {}; return { connected: !!(wl.uid && (wl.rt || memRt)), email: wl.email || '', uid: wl.uid || '', referer: wl.referer || '', connectedAt: wl.connectedAt || null, projectId: conf().projectId }; };

  // ---------- Firestore REST ----------
  const docName = () => `projects/${conf().projectId}/databases/(default)/documents/trackers/${(getCfg().wl || {}).uid}`;
  const base = () => `https://firestore.googleapis.com/v1/`;
  async function fetchDoc() {
    const t = await token();
    try {
      const d = await call(base() + docName(), { headers: { Authorization: 'Bearer ' + t } });
      const f = decodeFields(d.fields || {});
      return { state: f.state || null, updateTime: d.updateTime };
    } catch (e) { if (e.kind === 'missing') return { state: null, updateTime: null }; if (e.kind === 'auth') idToken = null; throw e; }
  }
  async function commit(state, updateTime) {
    const t = await token();
    const r = await call(base() + `projects/${conf().projectId}/databases/(default)/documents:commit`, {
      method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
      body: JSON.stringify({ writes: [{
        update: { name: docName(), fields: { state: encode(state) } },
        updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],   // same as the Work Log's serverTimestamp()
        currentDocument: updateTime ? { updateTime } : { exists: false },
      }] }),
    });
    return (r.writeResults && r.writeResults[0] && r.writeResults[0].updateTime) || r.commitTime;
  }
  // read → apply ops → write only if unchanged since the read; on a clash re-read and re-apply (up to 4 times)
  async function apply(ops) {
    for (let i = 0; i < 4; i++) {
      const { state, updateTime } = await fetchDoc();
      if (!state) { const e = new Error('Your Work Log has no data yet. Open the Work Log once and sign in, then try again.'); e.kind = 'missing'; throw e; }
      const res = applyOps(state, ops);
      if (!res.changed) return { state, updateTime, applied: res.applied };
      try { const ut = await commit(state, updateTime); return { state, updateTime: ut, applied: res.applied }; }
      catch (e) { if (e.kind !== 'conflict' || i === 3) throw e; await new Promise((r) => setTimeout(r, 300 + 400 * i)); }
    }
  }
  return { signIn, signOut, status, fetchDoc, apply };
}

// ---------- Firestore value encoding ----------
function encode(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isSafeInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: v.length ? { values: v.map(encode) } : {} };
  const fields = {};
  for (const [k, x] of Object.entries(v)) if (x !== undefined) fields[k] = encode(x);
  return { mapValue: { fields } };
}
function decode(v) {
  if (!v || 'nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decode);
  if ('mapValue' in v) return decodeFields(v.mapValue.fields || {});
  if ('referenceValue' in v) return v.referenceValue;
  if ('geoPointValue' in v) return v.geoPointValue;
  if ('bytesValue' in v) return v.bytesValue;
  return null;
}
function decodeFields(f) { const o = {}; for (const [k, v] of Object.entries(f)) o[k] = decode(v); return o; }

// ---------- operations on the Work Log state (same shapes the Work Log page itself writes) ----------
const pad2 = (n) => String(n).padStart(2, '0');
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
const addDaysISO = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); const x = new Date(y, m - 1, d + n); return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}`; };
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
function emptyWeek(mondayIso) {
  return {
    reportingFrom: mondayIso, reportingTo: addDaysISO(mondayIso, 6), deliverables: [], progressTargets: [], challenges: [],
    resourceRequirements: { Manpower: { details: '', justification: '', priority: '' }, Hardware: { details: '', justification: '', priority: '' }, 'Software/Licenses': { details: '', justification: '', priority: '' }, Data: { details: '', justification: '', priority: '' }, Infrastructure: { details: '', justification: '', priority: '' }, Other: { details: '', justification: '', priority: '' } },
    plannedNextWeek: [], intergroupCoordination: [], risks: [], approvalsRequired: [],
    summary: { overall_progress: '', major_deliverables: '', key_risks: '', support_required: '', focus_next_week: '' },
  };
}
// the Work Log's rule: 100% means Completed; progress above 0 can't be Not Started
function pctStatus(pct, status) {
  pct = +pct || 0;
  if (pct >= 100) return 'Completed';
  if (status === 'Completed') return 'In Progress';
  if (pct > 0 && status === 'Not Started') return 'In Progress';
  return status;
}
function applyOps(state, ops) {
  state.projects = state.projects || []; state.dailyLogs = state.dailyLogs || []; state.weekData = state.weekData || {};
  if (state.nextColorSlot == null) state.nextColorSlot = state.projects.length;
  const P = (id) => state.projects.find((p) => p.id === id);
  const A = (p, id) => p && (p.activities || []).find((a) => a.id === id);
  let changed = false; const applied = [];
  for (const op of ops) {
    let ok = false;
    if (op.t === 'addProject') {
      if (!P(op.id)) {
        state.projects.push({ id: op.id, name: op.name, designation: op.designation || '', group: op.group || 'Other', active: true, createdAt: todayISO(), archivedAt: null, colorSlot: state.nextColorSlot++, activities: [] });
        ok = true;
      }
    } else if (op.t === 'addActivity') {
      const p = P(op.projectId);
      if (p && !A(p, op.id)) {
        const pct = typeof op.pct === 'number' ? op.pct : 0, status = op.status || 'Not Started';
        (p.activities = p.activities || []).push({ id: op.id, name: op.name, objective: op.objective || '', status, pct, active: true, createdAt: todayISO(), archivedAt: null, baselineStatus: status, baselinePct: pct });
        ok = true;
      }
    } else if (op.t === 'editProject') {
      const p = P(op.projectId);
      if (p) {
        for (const k of ['name', 'designation', 'group']) if (op.patch[k] !== undefined && p[k] !== op.patch[k]) { p[k] = op.patch[k]; ok = true; }
        if (op.patch.active !== undefined && (p.active !== false) !== op.patch.active) { p.active = op.patch.active; p.archivedAt = op.patch.active ? null : todayISO(); ok = true; }
      }
    } else if (op.t === 'editActivity') {
      let p = P(op.projectId), a = A(p, op.activityId);
      if (!a) for (const q of state.projects) { const x = A(q, op.activityId); if (x) { p = q; a = x; break; } }   // moved to another project in the Work Log
      if (a) {
        for (const k of ['name', 'objective', 'status']) if (op.patch[k] !== undefined && a[k] !== op.patch[k]) { a[k] = op.patch[k]; ok = true; }
        if (typeof op.patch.pct === 'number' && a.pct !== op.patch.pct) { a.pct = op.patch.pct; ok = true; }
        // planning fields shared with the Work Log page: due date, dependencies, urgent, ★ active, due-date history
        for (const k of ['due', 'deps', 'urgent', 'urgentAt', 'focus', 'dueHistory']) if (op.patch[k] !== undefined && JSON.stringify(a[k]) !== JSON.stringify(op.patch[k])) { a[k] = op.patch[k]; ok = true; }
        if (op.patch.active !== undefined && (a.active !== false) !== op.patch.active) { a.active = op.patch.active; a.archivedAt = op.patch.active ? null : todayISO(); ok = true; }
      }
    } else if (op.t === 'log') {
      const p = P(op.projectId), a = A(p, op.activityId);
      if (a && !state.dailyLogs.some((l) => l.id === op.id)) {
        const pct = typeof op.pct === 'number' ? op.pct : typeof a.pct === 'number' ? a.pct : 0;
        state.dailyLogs.push({ id: op.id, date: op.date, projectId: p.id, activityId: a.id, pct, status: op.status || a.status, hours: +op.hours > 0 ? +op.hours : 0, note: op.note || '', starAchievement: !!op.star });
        a.pct = pct; a.status = op.status || a.status;
        ok = true;
      }
    } else if (op.t === 'editLog') {
      // edit a Daily Log entry (same effect as Edit on the Work Log page: the activity takes the edited % and status)
      const l = state.dailyLogs.find((x) => x.id === op.id);
      if (l) {
        const pct = typeof op.pct === 'number' ? Math.max(0, Math.min(100, Math.round(op.pct))) : l.pct;
        const status = pctStatus(pct, op.status || l.status);
        const next = { pct, status, hours: +op.hours > 0 ? +op.hours : 0, note: op.note != null ? op.note : l.note, starAchievement: !!op.star };
        if (Object.keys(next).some((k) => l[k] !== next[k])) { Object.assign(l, next); ok = true; }
        const a = A(P(l.projectId), l.activityId);
        if (a && (a.pct !== pct || a.status !== status)) { a.pct = pct; a.status = status; ok = true; }
      }
    } else if (op.t === 'delLog') {
      // delete a Daily Log entry (same as Remove on the Work Log page: the activity keeps the highest progress still logged)
      const i = state.dailyLogs.findIndex((x) => x.id === op.id);
      if (i >= 0) {
        const [gone] = state.dailyLogs.splice(i, 1); ok = true;
        const a = A(P(gone.projectId), gone.activityId);
        if (a) {
          let best = null;
          for (const l of state.dailyLogs) {
            if (l.activityId !== a.id) continue;
            const v = +l.pct || 0;
            if (!best || v > (+best.pct || 0) || (v === (+best.pct || 0) && String(l.date) >= String(best.date))) best = l;
          }
          if (best) { a.pct = +best.pct || 0; a.status = pctStatus(a.pct, best.status); }
          else { a.pct = +a.baselinePct || 0; a.status = a.baselineStatus || pctStatus(a.pct, 'Not Started'); }
        }
      }
    } else if (op.t === 'plan') {
      // your ▲ ▼ order and the pinned NOW, shared with the Work Log page's This week tab
      const next = { order: op.order || [], pin: op.pin || null, at: op.at || Date.now() };
      if (JSON.stringify({ o: (state.plan || {}).order, p: (state.plan || {}).pin }) !== JSON.stringify({ o: next.order, p: next.pin })) { state.plan = next; ok = true; }
    } else if (op.t === 'putCommit') {
      const list = state.commitments = state.commitments || [];
      const i = list.findIndex((c) => c.id === op.item.id);
      if (i < 0) { list.push(op.item); ok = true; }
      else if (JSON.stringify(list[i]) !== JSON.stringify(op.item)) { list[i] = op.item; ok = true; }
    } else if (op.t === 'delCommit') {
      const list = state.commitments = state.commitments || [];
      const i = list.findIndex((c) => c.id === op.id);
      if (i >= 0) { list.splice(i, 1); ok = true; }
    } else if (op.t === 'planned') {
      // Section 6 "Activities planned for the ensuing week" of the week op.week (Monday)
      const wk = state.weekData[op.week] || (state.weekData[op.week] = emptyWeek(op.week));
      const list = wk.plannedNextWeek = wk.plannedNextWeek || [];
      const keep = new Set(op.items.map((i) => i.pid));
      const before = JSON.stringify(list);
      for (let i = list.length - 1; i >= 0; i--) if (list[i].pid && !keep.has(list[i].pid)) list.splice(i, 1);   // removed in Pulse
      for (const it of op.items) {
        let row = list.find((r) => r.pid === it.pid) || list.find((r) => !r.pid && norm(r.activity) === norm(it.activity));   // adopt a row typed by hand
        const vals = { activity: it.activity, deliverable: it.deliverable, target_date: it.target_date, dependencies: it.dependencies };
        if (!row) { list.push({ ...vals, pid: it.pid }); continue; }
        if (!row.pid) for (const k of Object.keys(vals)) if (!vals[k]) delete vals[k];   // adopting a hand-typed row: don't blank what you wrote there
        row.pid = it.pid; Object.assign(row, vals);
      }
      ok = JSON.stringify(list) !== before;
    }
    if (ok) changed = true;
    applied.push(op.opId);
  }
  return { changed, applied };
}

module.exports = { createWorklog, applyOps, encode, decode, emptyWeek };
