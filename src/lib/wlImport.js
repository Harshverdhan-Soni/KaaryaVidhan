/**
 * Importing one person's Work Log into KaaryaVidhan (decision C6). Pure logic,
 * no Firebase imports, so it can be unit-tested with node.
 *
 * Input: the file the Work Log's "Export for KaaryaVidhan" button downloads:
 *   { format: 'kaaryavidhan-worklog-export', version: 1, email, exportedAt, state }
 *   state: { projects[{id,name,group,active,activities[{id,name,objective,pct,due,deps,urgent,urgentAt,focus,dueHistory[]}]}],
 *            dailyLogs[{id,date,projectId,activityId,pct,hours,note,starAchievement}], generalNotes[{id,date,text,tag}],
 *            weekData{monday:{...sections, resourceRequirements, summary, reportingFrom, reportingTo, effective}},
 *            plan{order,pin}, commitments[] }
 *
 * The person decides, per Work Log project: a KaaryaVidhan task it belongs to, a new task of their own, or skip;
 * and per activity: an activity of that task, a new one, or skip. buildImport then makes two multi-path patches:
 *   structure — new own tasks and new activities (with their progress banked in /updates)
 *   content   — daily log entries, notes, commitments, This Week flags, past wrap-ups
 * (two, because the rules check new log entries against tasks and activities that must already exist).
 *
 * Every key is derived from the Work Log's own ids, so importing again updates what the last import wrote and never
 * duplicates. Matched tasks keep their KaaryaVidhan progress; only new activities bring their Work Log %.
 */
import { SECTIONS, RESOURCE_TYPES, actKey } from './weekly.js';

export const FORMAT = 'kaaryavidhan-worklog-export';

/** Parses the export file. Throws an Error with a readable message. */
export function parseExport(text) {
  let f;
  try { f = JSON.parse(text); } catch { throw new Error('That file is not a Work Log export (it is not JSON).'); }
  if (!f || f.format !== FORMAT || !f.state) throw new Error('That file is not a Work Log export. Use “Export for KaaryaVidhan” in the Work Log.');
  const s = f.state;
  return {
    email: f.email || '', exportedAt: f.exportedAt || '',
    state: {
      projects: Array.isArray(s.projects) ? s.projects : [],
      dailyLogs: Array.isArray(s.dailyLogs) ? s.dailyLogs : [],
      generalNotes: Array.isArray(s.generalNotes) ? s.generalNotes : [],
      weekData: s.weekData && typeof s.weekData === 'object' ? s.weekData : {},
      plan: s.plan || null,
      commitments: Array.isArray(s.commitments) ? s.commitments : []
    }
  };
}

/** A database key made from a Work Log id. */
export const wlKey = (id) => `wl_${String(id).replace(/[.#$[\]/~]/g, '_')}`;

/* ------------------------------ name matching ------------------------------ */

const STOP = new Set(['and', 'the', 'for', 'of', 'with', 'to', 'in', 'on', 'a', 'an', 'via', 'from', 'by']);
const toks = (s) => new Set(String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w.length > 1 && !STOP.has(w)));
/** 0..1 — how alike two names are (shared words, prefixes of longer words count). */
export function sim(a, b) {
  const A = toks(a), B = toks(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const x of A) if (B.has(x) || [...B].some((y) => y.length > 3 && x.length > 3 && (y.startsWith(x) || x.startsWith(y)))) n++;
  return (n / Math.min(A.size, B.size)) * 0.7 + (n / new Set([...A, ...B]).size) * 0.3;
}
const MATCH = 0.5;

/** Tasks this person has accepted (not cancelled): the ones a Work Log project can join. */
export function myTasks(tasks, empId) {
  return Object.entries(tasks || {})
    .filter(([, t]) => t?.members?.[empId]?.state === 'accepted' && t.status !== 'cancelled')
    .map(([id, t]) => ({ id, ...t }))
    .sort((a, b) => String(a.title).localeCompare(String(b.title)));
}

/** May this person add activities to the task? (same test as the rules) */
export const canAddActivities = (t, me) => !!t && (me.role === 'admin' || t.createdBy === me.empId || t.allowMemberActivities === true);

/** Best activity of a task for a Work Log activity name, or null. */
export function bestActivity(task, name) {
  let best = null;
  for (const [id, a] of Object.entries(task?.activities || {})) {
    const s = sim(name, a.title);
    if (s >= MATCH && (!best || s > best.s)) best = { id, s };
  }
  return best?.id || null;
}

/**
 * The starting decisions: each project to its most alike task (or a new own task when none is alike,
 * or skip when it is archived and has nothing logged), each activity to its most alike activity there.
 */
export function suggest(state, tasks, me) {
  const mine = myTasks(tasks, me.empId);
  const logs = countBy(state.dailyLogs, 'projectId');
  const out = {};
  for (const p of state.projects) {
    let best = null;
    for (const t of mine) {
      const s = sim(p.name, t.title);
      if (s >= MATCH && (!best || s > best.s)) best = { t, s };
    }
    const archived = p.active === false || !!p.archivedAt;
    const d = best ? { mode: 'task', taskId: best.t.id } : { mode: archived && !logs[p.id] ? 'skip' : 'new' };
    d.acts = {};
    for (const a of p.activities || []) {
      if (d.mode !== 'task') { d.acts[a.id] = d.mode === 'new' ? 'new' : 'skip'; continue; }
      d.acts[a.id] = bestActivity(best.t, a.name) || (canAddActivities(best.t, me) ? 'new' : 'skip');
    }
    out[p.id] = d;
  }
  return out;
}
function countBy(list, k) { const m = {}; for (const x of list || []) m[x[k]] = (m[x[k]] || 0) + 1; return m; }

/* --------------------------------- import ---------------------------------- */

const iso = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const noonOf = (date) => { const [y, m, d] = String(date).split('-').map(Number); return new Date(y, m - 1, d, 12).getTime(); };
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const clampPct = (v) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
const str = (v, n) => String(v ?? '').slice(0, n);

/**
 * ctx: { tasks, groups, plan (yours), wrapMondays (Set of weeks you already have a wrap-up for), me {empId,name,department,role}, now }
 * Returns { structure, content, counts, problems[] }.
 */
export function buildImport(state, decisions, ctx) {
  const { me } = ctx, now = ctx.now || Date.now();
  const tasks = ctx.tasks || {}, plan = ctx.plan || {};
  const structure = {}, content = {}, problems = [];
  const counts = { tasks: 0, activities: 0, logs: 0, notes: 0, commitments: 0, weeks: 0, skippedLogs: 0 };
  const where = {};                       // Work Log activity id → { taskId, actId, task, isNew }
  const stepOf = {};                      // Work Log log id → the /updates row it banked
  const groupId = (name) => {
    const n = String(name || '').trim().toLowerCase();
    const g = n && n !== 'other' && Object.entries(ctx.groups || {}).find(([, x]) => String(x.name || '').trim().toLowerCase() === n);
    return g ? g[0] : null;
  };
  const logsOf = {};
  for (const l of state.dailyLogs) if (isDate(l.date)) (logsOf[l.activityId] = logsOf[l.activityId] || []).push(l);
  for (const k of Object.keys(logsOf)) logsOf[k].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  // a new activity carries its Work Log %, banked in /updates like any move
  const newActivity = (T, taskId, task, a, order, creator) => {
    const actId = wlKey(a.id), pct = clampPct(a.pct);
    const A = `tasks/${taskId}/activities/${actId}`;
    const act = { title: str(a.name || 'Untitled', 300), order, progress: pct, blocked: false, addedBy: me.empId };
    if (a.objective) act.objective = str(a.objective, 1000);
    if (pct) { act.updatedBy = me.empId; act.updatedAt = now; }
    if (pct >= 100 && creator) { act.approvedAt = now; act.approvedBy = me.empId; }   // C1: your own task
    if (T) T.activities[actId] = act; else structure[A] = act;
    // bank the % the way it grew in the Work Log (so the Pace Bar and past weeks' figures are right):
    // its starting % at the task's start, each logged step on its day, and whatever is left today
    const step = (key, from, to, at) => { if (to > from) structure[`updates/${taskId}/${key}`] = { actId, empId: me.empId, from, to, delta: to - from, at }; };
    let prev = 0;
    const base = Math.min(clampPct(a.baselinePct), pct);
    step(wlKey(`${a.id}_base`), 0, base, task.startDate || now); prev = base;
    for (const l of logsOf[a.id] || []) { const v = Math.min(clampPct(l.pct), pct); if (v > prev) { step(wlKey(l.id), prev, v, noonOf(l.date)); stepOf[l.id] = wlKey(l.id); prev = v; } }
    step(wlKey(`${a.id}_end`), prev, pct, now);
    counts.activities++;
    return actId;
  };

  for (const p of state.projects) {
    const d = decisions[p.id];
    if (!d || d.mode === 'skip') continue;
    if (d.mode === 'new') {
      const taskId = wlKey(p.id), existing = tasks[taskId];
      const acts = (p.activities || []).filter((a) => (d.acts?.[a.id] ?? 'new') !== 'skip');
      if (existing) {
        if (existing.createdBy !== me.empId) { problems.push(`“${p.name}”: a task with its import id belongs to someone else; skipped.`); continue; }
        let order = Object.values(existing.activities || {}).reduce((m, a) => Math.max(m, a.order ?? 0), -1) + 1;
        for (const a of acts) {
          const actId = existing.activities?.[wlKey(a.id)] ? wlKey(a.id) : newActivity(null, taskId, existing, a, order++, true);
          where[a.id] = { taskId, actId, task: existing };
        }
        continue;
      }
      const dates = acts.flatMap((a) => (logsOf[a.id] || []).map((l) => l.date)).sort();
      const dues = acts.map((a) => a.due).filter(isDate).sort();
      const start = dates[0] || iso(now);
      const end = dues[dues.length - 1] && dues[dues.length - 1] >= iso(now) ? dues[dues.length - 1] : iso(new Date(now).setMonth(new Date(now).getMonth() + 3));
      const T = {
        id: taskId, title: str(p.name || 'Untitled', 300), description: '',
        department: me.department || '', origin: 'self',
        startDate: new Date(`${start}T00:00:00`).getTime(), deadline: new Date(`${end}T23:59:59`).getTime(),
        status: 'active', members: { [me.empId]: { state: 'accepted', at: now } }, createdBy: me.empId, createdAt: now,
        activities: {}, lastActivityAt: now
      };
      const gid = groupId(p.group); if (gid) T.groupId = gid;
      acts.forEach((a, i) => { where[a.id] = { taskId, actId: newActivity(T, taskId, T, a, i, true), task: T }; });
      const all = Object.values(T.activities);
      if (all.length && all.every((a) => a.progress >= 100)) { T.status = 'completed'; T.completedAt = now; }
      structure[`tasks/${taskId}`] = T;
      structure[`audit/${taskId}/${wlKey('import')}`] = { empId: me.empId, action: 'created', detail: `${T.title} (imported from the Work Log)`, at: now };
      counts.tasks++;
      continue;
    }
    // into an existing task
    const t = tasks[d.taskId];
    if (!t) { problems.push(`“${p.name}”: the chosen task no longer exists; skipped.`); continue; }
    const task = { id: d.taskId, ...t };
    let order = Object.values(t.activities || {}).reduce((m, a) => Math.max(m, a.order ?? 0), -1) + 1;
    let reopened = false;
    for (const a of p.activities || []) {
      const pick = d.acts?.[a.id] || 'skip';
      if (pick === 'skip') continue;
      if (pick === 'new') {
        if (t.activities?.[wlKey(a.id)]) { where[a.id] = { taskId: d.taskId, actId: wlKey(a.id), task }; continue; }
        if (!canAddActivities(t, me)) { problems.push(`“${a.name}”: only the task's creator can add activities to “${t.title}”; skipped.`); continue; }
        where[a.id] = { taskId: d.taskId, actId: newActivity(null, d.taskId, task, a, order++, t.createdBy === me.empId), task };
        if (t.completedAt && !reopened && clampPct(a.pct) < 100) {
          structure[`tasks/${d.taskId}/completedAt`] = null; structure[`tasks/${d.taskId}/status`] = 'active'; reopened = true;
        }
        continue;
      }
      if (!t.activities?.[pick]) { problems.push(`“${a.name}”: the chosen activity no longer exists; skipped.`); continue; }
      where[a.id] = { taskId: d.taskId, actId: pick, task };
    }
  }

  // ---- daily log entries (they record what happened; they don't move progress) ----
  const actWl = {};
  for (const p of state.projects) for (const a of p.activities || []) actWl[a.id] = { p, a };
  for (const [wlAid, list] of Object.entries(logsOf)) {
    const w = where[wlAid];
    if (!w) { counts.skippedLogs += list.length; continue; }
    let prev = clampPct(actWl[wlAid]?.a?.baselinePct);
    for (const l of list) {
      const pct = clampPct(l.pct);
      const e = { taskId: w.taskId, actId: w.actId, from: Math.min(prev, pct), pct, minutes: Math.max(0, Math.min(1440, Math.round((Number(l.hours) || 0) * 60))),
                  note: str(l.note, 2000), star: !!l.starAchievement, at: noonOf(l.date), src: 'worklog', srcId: str(l.id, 100) };
      if (stepOf[l.id]) e.updId = stepOf[l.id];
      content[`dailyLogs/${me.empId}/${l.date}/${wlKey(l.id)}`] = e;
      prev = Math.max(prev, pct);
      counts.logs++;
    }
  }
  for (const n of state.generalNotes) {
    if (!isDate(n.date) || !String(n.text || '').trim()) continue;
    content[`dailyLogs/${me.empId}/${n.date}/${wlKey(n.id)}`] = { tag: n.tag === 'achievement' ? 'achievement' : 'other', minutes: 0, note: str(n.text, 2000), at: noonOf(n.date), src: 'worklog', srcId: str(n.id, 100) };
    counts.notes++;
  }

  // ---- This Week: flags, waiting-on, order and NOW (yours unless you already set them in KaaryaVidhan) ----
  const P = `plans/${me.empId}`;
  for (const [wlAid, w] of Object.entries(where)) {
    const a = actWl[wlAid]?.a; if (!a) continue;
    const key = actKey(w.taskId, w.actId), kvAct = w.task.activities?.[w.actId] || {};
    const open = clampPct(kvAct.progress ?? a.pct) < 100;
    if (open && a.focus) content[`${P}/flags/${key}/focus`] = true;
    if (open && a.urgent) { content[`${P}/flags/${key}/urgent`] = true; content[`${P}/flags/${key}/urgentAt`] = Number(a.urgentAt) || now; content[`${P}/flags/${key}/focus`] = true; }
    if (isDate(a.due) && !kvAct.due && !plan.flags?.[key]?.due) content[`${P}/flags/${key}/due`] = a.due;
    for (const h of a.dueHistory || []) if (isDate(h.from) && isDate(h.to)) content[`${P}/flags/${key}/dueHistory/${Number(h.at) || noonOf(h.to)}`] = { from: h.from, to: h.to };
    if (a.deps && !kvAct.deps) content[`tasks/${w.taskId}/activities/${w.actId}/deps`] = str(a.deps, 500);
  }
  const keyOf = (wlAid) => (where[wlAid] ? actKey(where[wlAid].taskId, where[wlAid].actId) : null);
  if (state.plan && !(plan.order || []).length) {
    const order = (state.plan.order || []).map(keyOf).filter(Boolean);
    if (order.length) { content[`${P}/order`] = order; content[`${P}/orderAt`] = now; }
  }
  if (state.plan?.pin && !plan.pin && keyOf(state.plan.pin)) content[`${P}/pin`] = keyOf(state.plan.pin);

  // ---- commitments ----
  const C = ['deliverable', 'target', 'deps', 'forWeek', 'madeWeek', 'madeAt', 'status', 'reason', 'note', 'carry', 'origin', 'carriedFrom', 'resolvedAt', 'touchedAt', 'autoClosed'];
  for (const c of state.commitments) {
    if (!c?.id || !isDate(c.forWeek)) continue;
    const o = {};
    const w = c.activityId && where[c.activityId];
    if (w) { o.taskId = w.taskId; o.actId = w.actId; }
    else {
      const src = c.activityId && actWl[c.activityId];
      o.text = str(c.text || (src ? `${src.p.name} - ${src.a.name}` : ''), 500) || '(untitled)';
    }
    for (const k of C) if (c[k] !== null && c[k] !== undefined && c[k] !== '') o[k] = c[k];
    if (!o.status) o.status = 'pending';
    if (o.carriedFrom) o.carriedFrom = String(o.carriedFrom).replace(/[.#$[\]/]/g, '_');
    content[`${P}/commitments/${String(c.id).replace(/[.#$[\]/]/g, '_')}`] = o;
    counts.commitments++;
  }

  // ---- past wrap-ups: as the Work Log showed them, for weeks you have no KaaryaVidhan wrap-up for ----
  for (const [mon, wk] of Object.entries(state.weekData)) {
    if (!isDate(mon) || ctx.wrapMondays?.has(mon) || !wk) continue;
    const out = { imported: true, sections: {} };
    let any = false;
    for (const [key, sec] of Object.entries(SECTIONS)) {
      const src = (wk.effective && Array.isArray(wk.effective[key]) ? wk.effective[key] : wk[key]) || [];
      const rows = src.map((r) => {
        const row = {};
        for (const [c] of sec.cols) if (r?.[c] != null && String(r[c]).trim()) row[c] = str(r[c], 2000);
        return row;
      }).filter((r) => Object.keys(r).length);
      if (rows.length) { out.sections[key] = rows; any = true; }
    }
    const res = {};
    for (const cat of RESOURCE_TYPES) {
      const r = wk.resourceRequirements?.[cat] || {};
      const v = {};
      for (const k of ['details', 'justification', 'priority']) if (String(r[k] || '').trim()) v[k] = str(r[k], 2000);
      if (Object.keys(v).length) { res[cat.replace('/', '-')] = v; any = true; }
    }
    if (Object.keys(res).length) out.resources = res;
    const sum = {};
    for (const [k, v] of Object.entries(wk.summary || {})) if (String(v || '').trim()) sum[k] = str(v, 2000);
    if (Object.keys(sum).length) { out.summary = sum; any = true; }
    if (!any) continue;
    if (isDate(wk.reportingFrom) && wk.reportingFrom !== mon) out.from = wk.reportingFrom;
    if (isDate(wk.reportingTo) && wk.reportingTo !== addDaysIso(mon, 6)) out.to = wk.reportingTo;
    content[`wrapups/${me.empId}/${mon}`] = out;
    counts.weeks++;
  }
  return { structure, content, counts, problems };
}
function addDaysIso(isoDate, n) { const [y, m, d] = isoDate.split('-').map(Number); return iso(new Date(y, m - 1, d + n).getTime()); }
