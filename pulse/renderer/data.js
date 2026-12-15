// Project Pulse — data model, dates, the "work on next" score, carry-over rules and seed data.
// Plain classic script: everything here is a global shared with app.js / dash.js.
const W = window.widget || null;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- dates (local, as YYYY-MM-DD) ----------
const DAY = 86400e3;
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d = new Date()) => { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / DAY);       // b − a in days
const weekOf = (s = ymd()) => { const d = parseYmd(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); };   // Monday
const thisWeek = () => weekOf(ymd());
const fridayOf = (wk) => addDays(wk, 4);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dShort = (s) => { if (!s) return ''; const d = parseYmd(s); return `${d.getDate()} ${MON[d.getMonth()]}`; };
const dDay = (s) => { if (!s) return ''; const d = parseYmd(s); return `${DOW[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`; };
const weekLabel = (wk) => { const e = addDays(wk, 6); const a = parseYmd(wk), b = parseYmd(e); return a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${MON[b.getMonth()]}` : `${dShort(wk)} – ${dShort(e)}`; };
function ago(ts) {
  if (!ts) return 'never';
  const d = daysBetween(ymd(ts), ymd());
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 14 ? `${d} days ago` : d < 60 ? `${Math.round(d / 7)} weeks ago` : `${Math.round(d / 30)} months ago`;
}
const staleDays = (ts) => (ts ? Math.max(0, daysBetween(ymd(ts), ymd())) : 99);
function dueText(target) {
  if (!target) return '';
  const d = daysBetween(ymd(), target);
  return d < 0 ? `${-d}d overdue` : d === 0 ? 'due today' : d === 1 ? 'due tomorrow' : `due ${dDay(target)}`;
}
const dueClass = (target, done) => (done || !target ? '' : daysBetween(ymd(), target) < 0 ? 'over' : daysBetween(ymd(), target) <= 1 ? 'soon' : '');

// ---------- due-date health (shared idea with the Work Log page) ----------
// overdue / due soon / at risk (on today's pace it would finish after the due date) / no due date
function paceOf(a, days = 14) {
  const since = Date.now() - days * DAY, logs = D.log.filter((l) => l.activityId === a.id && typeof l.pctTo === 'number').sort((x, y) => x.at - y.at);
  if (!logs.length) return null;
  const before = logs.filter((l) => l.at < since).pop(), first = before || logs[0];
  const from = before ? before.pctTo : (first.pctFrom != null ? first.pctFrom : 0), span = Math.max(1, (Date.now() - (before ? since : first.at)) / DAY);
  const now = typeof a.pct === 'number' ? a.pct : logs[logs.length - 1].pctTo;
  return Math.max(0, (now - from) / span);   // % per day
}
function dueInfo(a) {
  const done = a.status === 'Completed' || a.pct >= 100, slips = (a.dueHistory || []).length;
  if (done) return { kind: 'done', slips };
  if (!a.due) return { kind: 'none', slips };
  const d = daysBetween(ymd(), a.due), pct = typeof a.pct === 'number' ? a.pct : 0;
  if (d < 0) return { kind: 'over', days: -d, label: `overdue ${-d}d`, slips };
  const v = paceOf(a), left = 100 - pct;
  let eta = null;
  if (v > 0) eta = addDays(ymd(), Math.ceil(left / v));
  if ((eta && eta > a.due && d <= 21) || (!v && d <= 5 && pct < 60)) return { kind: 'risk', days: d, eta, label: eta ? `at risk · ~${dShort(eta)}` : 'at risk · no progress lately', slips };
  if (d <= 2) return { kind: 'soon', days: d, label: d === 0 ? 'due today' : d === 1 ? 'due tomorrow' : `due ${DOW[parseYmd(a.due).getDay()]}`, slips };
  return { kind: 'ok', days: d, label: `due ${dShort(a.due)}`, slips };
}
function setDue(a, due) {
  due = due || null;
  if ((a.due || null) === due) return;
  if (a.due && due) (a.dueHistory = a.dueHistory || []).push({ from: a.due, to: due, at: Date.now() });   // a moved date counts as a slip
  a.due = due;
}
function dueChips() {   // quick dates: this Friday, next Friday, end of month
  const fri = fridayOf(thisWeek()), t = ymd(), d = parseYmd(t), eom = ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  const out = [];
  if (fri >= t) out.push(['Fri', fri]);
  out.push(['Next Fri', fridayOf(addDays(thisWeek(), 7))]);
  if (!out.some((x) => x[1] === eom)) out.push(['Month end', eom]);
  return out;
}

// ---------- vocabulary ----------
const ROLES = ['Developer', 'PMU', 'Faculty', 'PhD', 'Other'];
const ROLE_LONG = { Developer: 'Developer', PMU: 'PMU Coordinator', Faculty: 'Faculty', PhD: 'PhD Research', Other: '' };
const STATUSES = ['Not Started', 'In Progress', 'Completed', 'On Hold'];
const ST_KEY = { 'Not Started': 'ns', 'In Progress': 'ip', 'Completed': 'cp', 'On Hold': 'oh' };
const PRIOS = ['High', 'Medium', 'Low', 'None'];
const REASONS = [['urgent', 'Urgent work'], ['new', 'New assignment'], ['emergency', 'Emergency'], ['blocked', 'Blocked by dependency'], ['other', 'Other']];
const REASON_LABEL = Object.fromEntries(REASONS);
const C_STATUS = { pending: 'Pending', done: 'Done', partial: 'Partly done', missed: 'Missed', deferred: 'Deferred' };
// neon colours (same family as Now-Next)
const PALETTE = [['Blue', '61, 139, 255'], ['Amber', '255, 177, 61'], ['Violet', '190, 110, 255'], ['Magenta', '255, 61, 139'], ['Mint', '57, 255, 159'], ['Cyan', '0, 229, 255'], ['Indigo', '139, 156, 255'], ['Coral', '255, 120, 90'], ['Lime', '190, 240, 70']];
const ROLE_COLOR = { Developer: '61, 139, 255', PMU: '255, 177, 61', Faculty: '255, 61, 139', PhD: '190, 110, 255', Other: '0, 229, 255' };

// ---------- the data ----------
const DEFAULT_SETTINGS = {
  member: 'Harshverdhan Soni',
  designation: 'Developer (AI Projects) / PMU Coordinator L1 Support to Noida (HMIS) / Faculty',
  neglectDays: 7,
  reminders: true,
  checkins: { mon: '09:30', wed: '11:00', fri: '16:00' },
  weights: { commit: 1, carry: 1, stale: 1, priority: 1, urgent: 1, active: 1 },
};
let D = null;   // { v, settings, projects, activities, log, commitments, pin, flags }

function blankData() {
  return { v: 1, createdAt: Date.now(), settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)), projects: [], activities: [], log: [], commitments: [], pin: null, flags: { welcome: true, fired: {}, dismissed: {} } };
}
function normalise(d) {
  const b = blankData();
  d = { ...b, ...(d || {}) };
  d.settings = { ...b.settings, ...(d.settings || {}) };
  d.settings.checkins = { ...b.settings.checkins, ...(d.settings.checkins || {}) };
  d.settings.weights = { ...b.settings.weights, ...(d.settings.weights || {}) };
  d.flags = { ...b.flags, ...(d.flags || {}) };
  d.flags.fired = d.flags.fired || {}; d.flags.dismissed = d.flags.dismissed || {};
  for (const k of ['projects', 'activities', 'log', 'commitments']) if (!Array.isArray(d[k])) d[k] = [];
  return d;
}
let saveT = null, saveErr = null;
// A commitment can't stay open for an activity that is archived (here or in the Work Log)
// or no longer exists: it is closed as Deferred ("Activity archived") and leaves the open list and the counts.
function closeOrphanCommitments() {
  if (!D || !D.commitments) return;
  for (const c of D.commitments) {
    if (c.status !== 'pending' || !c.activityId) continue;
    const a = D.activities.find((x) => x.id === c.activityId);
    if (a && !a.archived) continue;
    c.status = 'deferred'; c.reason = 'other'; c.note = a ? 'Activity archived' : 'Activity removed'; c.resolvedAt = Date.now(); c.autoClosed = true;
  }
}
function save() {
  closeOrphanCommitments();
  clearTimeout(saveT);
  saveT = setTimeout(async () => {
    if (typeof wlDiff === 'function') { try { wlDiff(); } catch (e) { console.error('wlDiff', e); } }   // changes → Work Log queue
    if (!W) { try { localStorage.setItem('pulse-data', JSON.stringify(D)); } catch {} return; }
    const r = await W.save(D);
    saveErr = r && r.ok === false ? r.error : null;
    if (typeof renderSaveState === 'function') renderSaveState();
  }, 250);
}
function flushSave() { clearTimeout(saveT); if (W) return W.save(D); }

const proj = (id) => D.projects.find((p) => p.id === id);
const act = (id) => D.activities.find((a) => a.id === id);
const projColor = (p) => (p && p.color) || '0, 229, 255';
const actColor = (a) => projColor(a && proj(a.projectId));
const isOpenAct = (a) => { const p = proj(a.projectId); return p && !p.archived && !a.archived && a.status !== 'Completed'; };
// "PROJECT – activity" as in the report
const fullTitle = (a) => { const p = a && proj(a.projectId); return p ? `${p.name} - ${a.title}` : a ? a.title : ''; };
const cTitle = (c) => { const a = c.activityId && act(c.activityId); return a ? fullTitle(a) : c.text || '(untitled commitment)'; };
const cShort = (c) => { const a = c.activityId && act(c.activityId); return a ? a.title : c.text || '(untitled)'; };
const cColor = (c) => { const a = c.activityId && act(c.activityId); return a ? actColor(a) : '160, 172, 200'; };
const isOpenC = (c) => c.status === 'pending';

// ---------- commitments ----------
const weekCommitments = (wk) => D.commitments.filter((c) => c.forWeek === wk);
// pending items from weeks that are over: the Monday check-in asks about these
const overdueWeekItems = () => D.commitments.filter((c) => c.status === 'pending' && c.forWeek < thisWeek());
function addCommitment({ activityId = null, text = '', deliverable = '', target = null, deps = '', forWeek = thisWeek(), carry = 0, origin = null, carriedFrom = null }) {
  const c = { id: uid(), activityId, text: activityId ? '' : text.trim(), deliverable: deliverable.trim(), target: target || fridayOf(forWeek), deps: deps.trim(),
    forWeek, madeWeek: thisWeek(), madeAt: Date.now(), status: 'pending', reason: null, note: '', carry, origin, carriedFrom, resolvedAt: null, touchedAt: null };
  D.commitments.push(c); save(); return c;
}
// Done / partly / missed / deferred; anything not done can roll into the next week with a carry-over count
function resolveCommitment(c, status, { reason = null, note = '', carry = status !== 'done' } = {}) {
  c.status = status; c.reason = status === 'done' ? null : reason; c.note = note || ''; c.resolvedAt = Date.now();
  let next = null;
  if (carry && status !== 'done') next = carryOver(c);
  save(); return next;
}
function carryOver(c) {
  const wk = c.forWeek < thisWeek() ? thisWeek() : addDays(c.forWeek, 7);
  // already planned for that week? keep one entry and raise its carry count
  const same = D.commitments.find((x) => x.forWeek === wk && x.id !== c.id && x.status === 'pending' &&
    (c.activityId ? x.activityId === c.activityId : !x.activityId && x.text.toLowerCase() === (c.text || '').toLowerCase()));
  if (same) { same.carry = Math.max(same.carry || 0, (c.carry || 0) + 1); same.carriedFrom = same.carriedFrom || c.id; same.origin = same.origin || c.origin || c.id; return same; }
  return addCommitment({ activityId: c.activityId, text: c.text, deliverable: c.deliverable, deps: c.deps, forWeek: wk, target: fridayOf(wk),
    carry: (c.carry || 0) + 1, origin: c.origin || c.id, carriedFrom: c.id });
}
function undoResolve(c) {
  // undo also removes the copy it carried into the following week, if nothing has happened to it yet
  const kid = D.commitments.find((x) => x.carriedFrom === c.id && x.status === 'pending');
  if (kid && kid.carry === (c.carry || 0) + 1) D.commitments = D.commitments.filter((x) => x !== kid);
  c.status = 'pending'; c.reason = null; c.note = ''; c.resolvedAt = null; save();
}
// a commitment counts as "touched" once its activity got a progress update this week, or it was edited
function touched(c) {
  if (c.touchedAt && c.touchedAt >= parseYmd(c.forWeek).getTime()) return true;
  if (!c.activityId) return false;
  const since = parseYmd(c.forWeek).getTime();
  return D.log.some((l) => l.activityId === c.activityId && l.at >= since);
}

// ---------- progress log ----------
function logProgress(a, { pct, status, remark, mins, star }) {
  const entry = { id: uid(), activityId: a.id, at: Date.now(), pctFrom: a.pct, pctTo: pct, statusFrom: a.status, statusTo: status, remark: (remark || '').trim() };
  if (star) entry.star = true;   // key achievement (Work Log: starAchievement)
  if (mins > 0) entry.mins = Math.min(1440, Math.round(mins));   // time spent → Work Log hours (Dashboard contribution)
  if (pct !== undefined) a.pct = pct;
  if (status) { a.status = status; if (status === 'Completed') { a.completedAt = a.completedAt || Date.now(); a.focus = false; } else a.completedAt = null; }
  if (entry.remark) a.remarks = entry.remark;
  a.updatedAt = Date.now();
  if (a.status === 'Completed' && D.pin && D.pin.activityId === a.id) D.pin = null;
  D.log.push(entry); save(); return entry;
}

// ---------- "work on next": a transparent score ----------
function scoreOf(a) {
  const w = D.settings.weights, parts = [];
  const add = (label, pts, wt) => { const v = Math.round(pts * (wt == null ? 1 : wt)); if (v) parts.push({ label, pts: v }); };
  const wk = thisWeek();
  // the most pressing pending commitment for this activity (this week, or left over from an earlier week)
  const cs = D.commitments.filter((c) => c.activityId === a.id && c.status === 'pending' && c.forWeek <= wk).sort((x, y) => (x.target || '').localeCompare(y.target || ''));
  const c = cs[0];
  if (c) {
    const d = daysBetween(ymd(), c.target);
    if (d < 0) add(`Commitment ${-d}d overdue`, 40 + Math.min(20, 5 * -d), w.commit);
    else if (d === 0) add('Commitment due today', 35, w.commit);
    else if (d <= 2) add(`Commitment due in ${d}d`, 25, w.commit);
    else if (d <= 5) add(`Commitment due ${dDay(c.target)}`, 12, w.commit);
    else add('Committed this week', 6, w.commit);
    if (c.carry) add(`Carried over ${c.carry}×`, Math.min(36, 12 * c.carry), w.carry);
  } else if (a.due) {
    const d = daysBetween(ymd(), a.due);
    if (d < 0) add(`Due date passed ${-d}d ago`, 30 + Math.min(15, 3 * -d), w.commit);
    else if (d === 0) add('Due today', 26, w.commit);
    else if (d <= 2) add(`Due in ${d}d`, 18, w.commit);
    else if (d <= 7) add(`Due ${dDay(a.due)}`, 8, w.commit);
  }
  const s = staleDays(a.updatedAt);
  if (s >= 2) add(`Not updated for ${s} days`, Math.min(20, 2 * s), w.stale);
  const p = proj(a.projectId);
  const pr = { High: 15, Medium: 8, Low: 3 }[p && p.priority] || 0;
  if (pr) add(`${p.priority} priority project`, pr, w.priority);
  if (a.urgent) add('Marked urgent', 40, w.urgent);
  if (a.focus) add('Marked active (working on it)', 15, w.active == null ? 1 : w.active);
  if (a.status === 'In Progress') add('In progress', 4, 1);
  const total = parts.reduce((t, x) => t + x.pts, 0);
  return { total, parts, commitment: c || null };
}
function ranked() {
  return D.activities.filter((a) => isOpenAct(a) && a.status !== 'On Hold')
    .map((a) => ({ a, s: scoreOf(a) }))
    .sort((x, y) => y.s.total - x.s.total || (x.a.updatedAt || 0) - (y.a.updatedAt || 0));
}
// Your plan: the ★ Active activities, in the order you dragged them in This week (or by score until you drag)
// The Active list: Urgent activities always on top, newest-marked first (LIFO);
// then the rest in your own ▲ ▼ order, or by score if you haven't set one.
function urgentAt(a) { return a.urgentAt || a.updatedAt || 0; }
function activeOrder() {
  const sc = new Map(ranked().map((x) => [x.a.id, x.s.total]));
  const acts = D.activities.filter((a) => (a.focus || a.urgent) && isOpenAct(a));
  const urg = acts.filter((a) => a.urgent).sort((x, y) => urgentAt(y) - urgentAt(x));
  const rest = acts.filter((a) => !a.urgent);
  const byScore = (x, y) => (sc.get(y.id) || 0) - (sc.get(x.id) || 0);
  if (!D.queue || !D.queue.length) return urg.concat(rest.sort(byScore));
  const pos = new Map(D.queue.map((id, i) => [id, i]));
  const placed = rest.filter((a) => pos.has(a.id)).sort((x, y) => pos.get(x.id) - pos.get(y.id));
  return urg.concat(placed, rest.filter((a) => !pos.has(a.id)).sort(byScore));   // newly marked ones join at the end
}
function workOnNext() {
  const list = ranked();
  const plan = activeOrder().filter((a) => a.status !== 'On Hold');
  if (plan.length) {   // you've marked what you're working on: NOW = pinned or top of your list, THEN = next in your list
    const pa = D.pin && act(D.pin.activityId);
    const pinned = pa && isOpenAct(pa) ? { a: pa, s: scoreOf(pa) } : null;
    if (D.pin && !pinned) { D.pin = null; save(); }
    // NOW = the pinned one, else the top non-urgent item (an urgent mark never pushes aside what you're on)
    // THEN = the first item of the list after NOW — an urgent one if any (they sit on top), or whatever you moved to the top
    const top = plan.find((a) => !a.urgent) || plan[0];
    const first = pinned || { a: top, s: scoreOf(top) };
    const nx = plan.find((a) => a.id !== first.a.id);
    const urg = nx && nx.urgent;
    return { first, second: nx ? { a: nx, s: scoreOf(nx) } : null, pinned: !!pinned, count: plan.length, manual: !!(D.queue && D.queue.length), urgentNext: !!urg };
  }
  const pa = D.pin && act(D.pin.activityId);
  let pinned = pa && isOpenAct(pa) ? list.find((x) => x.a.id === pa.id) || { a: pa, s: scoreOf(pa) } : null;   // a pin works even for an On Hold activity
  if (D.pin && !pinned) { D.pin = null; save(); }
  const first = pinned || list[0] || null;
  const second = list.find((x) => first && x.a.id !== first.a.id) || null;
  return { first, second, pinned: !!pinned, count: list.length, urgentNext: false };
}

// ---------- projects ----------
function projectStats(p) {
  const acts = D.activities.filter((a) => a.projectId === p.id && !a.archived);
  const open = acts.filter((a) => a.status !== 'Completed');
  const tracked = acts.filter((a) => typeof a.pct === 'number');
  const avg = tracked.length ? Math.round(tracked.reduce((t, a) => t + a.pct, 0) / tracked.length) : null;
  const last = acts.reduce((m, a) => Math.max(m, a.updatedAt || 0), 0) || p.createdAt || 0;
  const neglect = !p.archived && open.length > 0 && staleDays(last) > D.settings.neglectDays;
  return { acts, open, done: acts.length - open.length, avg, last, neglect, stale: staleDays(last) };
}

// ---------- seed: the 19–25 Oct 2026 report ----------
function seedFromReport() {
  const at = new Date(2026, 9, 25, 18, 0).getTime();
  const P = (name, role, prio, color) => { const p = { id: uid(), name, role, priority: prio, color: color || ROLE_COLOR[role], archived: false, createdAt: at }; D.projects.push(p); return p; };
  const A = (p, title, objective, status, pct, remarks, extra = {}) => {
    const a = { id: uid(), projectId: p.id, title, objective, status, pct, remarks: remarks || '', due: null, deps: '', unplanned: false, urgent: false, createdAt: at, updatedAt: at, completedAt: status === 'Completed' ? at : null, ...extra };
    D.activities.push(a);
    if (remarks) D.log.push({ id: uid(), activityId: a.id, at, pctFrom: null, pctTo: pct, statusFrom: null, statusTo: status, remark: remarks });
    return a;
  };
  const sah = P('SAHAYAK AI', 'Developer', 'High');
  const hmis = P('HMIS Arunachal', 'PMU', 'High');
  const gr = P('GCP-GraphRAG++', 'PhD', 'Medium');
  const pml = P('PGCPAI-PML Course', 'Faculty', 'Medium');
  const cicd = A(sah, 'CI/CD Pipeline Automation', 'Automate the application deployment workflow via a CI/CD pipeline.', 'In Progress', null, 'Implemented CI/CD automation; production implementation planned next.');
  A(sah, 'Agentic AI Workflow & Intern Mentoring', 'Guide the intern on Agentic AI workflow design.', 'In Progress', null, 'Guided the intern on leave-approval conflict detection; advised sharing the complete context in a Markdown file.');
  const vapt = A(sah, 'VAPT Hardening', 'Close the VAPT observations for SAHAYAK AI.', 'Not Started', 0, '');
  A(hmis, 'Page-Loading Issue', 'Resolve the HMIS Arunachal page-loading issue.', 'In Progress', 95, 'Progress holds at 95%; no new work was recorded this week.');
  A(hmis, 'ABDM Data Requirements Coordination', 'Complete ABDM data-requirements coordination.', 'Completed', 100, '');
  A(hmis, 'Payment & Extension Matters', 'Resolve payment and extension matters.', 'Completed', 100, '');
  A(hmis, 'OPD/IPD Service Procedures Uploading', 'Upload OPD/IPD service procedures.', 'Completed', 100, '');
  A(hmis, '503 Service Issue Resolution', 'Resolve the HMIS 503 service issue.', 'Completed', 100, '');
  A(hmis, 'Offline Registration Application', 'Resolve the offline registration application issue across Arunachal Pradesh district hospitals.', 'Completed', 100, 'Marked complete in the tracker.');
  A(hmis, 'Ayush & Homoeopathy EDL', 'Add Ayush and Homoeopathy medicines to the HMIS Essential Drug List.', 'In Progress', 10, '');
  A(hmis, 'NHCX Implementation', 'Implement NHCX functionality for HMIS Arunachal.', 'In Progress', 10, 'Attended online NHCX training; discussed implementation status with the PMU and C-DAC Noida teams.', { deps: 'C-DAC Noida team' });
  A(hmis, 'eSushrut Clinic Integration', 'Integrate eSushrut Clinic module with HMIS Arunachal.', 'Not Started', null, 'Remains under consideration; no progress recorded this week.');
  A(hmis, 'Post-AMC Services Report', 'Prepare the report on services rendered after the AMC period.', 'In Progress', 100, 'Report itself is at 100%, while the overall item remains open.');
  A(gr, 'TKDE Journal Manuscript', 'Progress the TKDE journal manuscript in line with the newly proposed optimization approach.', 'In Progress', null, 'Draft copy submitted to the Guide.', { deps: 'Guide' });
  const grdev = A(gr, 'Application Development', 'Align the application with the newly proposed optimization approach for the TKDE paper.', 'In Progress', 50, 'Progress increased to 50%.');
  A(gr, 'Harness Runs for Empirical Results', 'Run the Harness to generate empirical results for the manuscript.', 'Not Started', 0, '');
  const teach = A(pml, 'Teaching Delivery & Test Preparation', 'Deliver planned syllabus coverage and prepare course assessment material.', 'In Progress', 90, 'Prepared the Chapters 1–7 test paper; delivered Recommendation Systems incl. Apriori.');
  // commitments made in that report, for the ensuing week (26 Oct – 1 Nov)
  const wk = '2026-10-26';
  const C = (activityId, text, deliverable) => D.commitments.push({ id: uid(), activityId, text: activityId ? '' : text, deliverable, target: '2026-10-30', deps: '', forWeek: wk, madeWeek: '2026-10-19', madeAt: at, status: 'pending', reason: null, note: '', carry: 0, origin: null, carriedFrom: null, resolvedAt: null, touchedAt: null });
  C(teach.id, '', 'Final week of classes with code execution and practical examples');
  C(vapt.id, '', 'Address as many remaining VAPT points as possible');
  C(grdev.id, '', 'Harness runs → empirical results → manuscript update');
  C(cicd.id, '', 'CI/CD automation moved toward production');
  save();
}

// ---------- hours logged per day (target: 8 h on working days, Mon–Fri) ----------
const DAY_TARGET_MIN = 480;
function dayMins(date) {   // date: 'YYYY-MM-DD'
  let m = 0;
  for (const l of D.log) if (l.mins && ymd(new Date(l.at)) === date) m += l.mins;
  const x = D.wl && D.wl.extraMins; if (x && x[date]) m += x[date];   // Work Log entries not tied to a Pulse activity (e.g. general notes)
  return m;
}
function isWorkDay(date) { const d = parseYmd(date).getDay(); return d >= 1 && d <= 5; }
function fmtHM(m) { m = Math.round(m || 0); const h = Math.floor(m / 60), r = m % 60; return h ? `${h}h${r ? ' ' + pad(r) + 'm' : ''}` : `${r}m`; }
function dayLevel(m, date) { return 'dm-' + (!isWorkDay(date) ? 'off' : m >= DAY_TARGET_MIN ? 'ok' : m >= DAY_TARGET_MIN / 2 ? 'mid' : 'low'); }
