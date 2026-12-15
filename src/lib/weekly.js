/**
 * Pure logic for This Week planning and the weekly wrap-up (Phase 3). No
 * Firebase imports, so it can be unit-tested with node.
 *
 * Plans live at /plans/{empId}:
 *   order:       [actKey]                 your ▲▼ order of the active list
 *   pin:         actKey | null            the activity pinned as NOW
 *   flags/{actKey}: { focus, urgent, urgentAt, due, dueHistory }
 *     `due` (YYYY-MM-DD) is your own target, used only when the activity has
 *     no official `due` from its assigner (only they may write that one).
 *   commitments/{id}: { taskId, actId | text, deliverable, target, deps,
 *                       forWeek, madeAt, status, note, carry, carriedFrom, resolvedAt }
 * An actKey is `${taskId}~${actId}` ('~' never occurs in Firebase push ids).
 */
import { addDays, mondayOf, fromIso, isoDate } from './daylog.js';

export const actKey = (taskId, actId) => `${taskId}~${actId}`;
export const splitKey = (key) => { const [taskId, actId] = String(key).split('~'); return { taskId, actId }; };
const DAY = 86400000;
const days = (a, b) => Math.round((fromIso(b) - fromIso(a)) / DAY);
export const toIso = (ms) => (ms ? isoDate(new Date(ms)) : '');
export const fromIsoMs = (iso) => (iso ? fromIso(iso).getTime() : null);
const fmtShort = (iso) => fromIso(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const fmtLong = (iso) => fromIso(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/* ------------------------------- activities ------------------------------- */

/** Every activity on a task this person has accepted (not cancelled), with your plan flags. */
export function myActivities(tasks, empId, plan) {
  const out = [];
  for (const [taskId, t] of Object.entries(tasks || {})) {
    if (t?.members?.[empId]?.state !== 'accepted' || t.status === 'cancelled') continue;
    for (const [actId, a] of Object.entries(t.activities || {})) {
      const key = actKey(taskId, actId);
      out.push({ key, taskId, actId, task: t, act: a, pct: Number(a.progress) || 0, flag: plan?.flags?.[key] || {} });
    }
  }
  return out;
}
export const isOpen = (x) => x.pct < 100;

/**
 * Logs flattened from /dailyLogs/{empId} ({date: {id: entry}}) into a list
 * with `date`, oldest first.
 */
export function flattenLogs(byDate) {
  const out = [];
  for (const [date, day] of Object.entries(byDate || {}))
    for (const [id, e] of Object.entries(day || {})) out.push({ id, date, ...e });
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.at || 0) - (b.at || 0)));
}

/** Date of the last log entry per actKey. */
export function lastLogged(logs) {
  const m = {};
  for (const l of logs) if (l.taskId) m[actKey(l.taskId, l.actId)] = l.date;
  return m;
}

/** % per day over the last 14 days, from your own log entries. null if none. */
export function paceOf(x, logs, today) {
  const since = addDays(today, -14);
  const mine = logs.filter((l) => l.taskId === x.taskId && l.actId === x.actId && l.date >= since);
  if (!mine.length) return null;
  const from = Number(mine[0].from ?? mine[0].pct) || 0;
  return Math.max(0, (x.pct - from) / Math.max(1, days(mine[0].date, today)));
}

/**
 * Due-date state, as in Work Log: 'none', 'over', 'risk' (on the last two
 * weeks' pace it would finish late), 'soon' (within 2 days), 'ok' or 'done'.
 */
/** The due date that counts: the assigner's, else your own target. */
export function dueOf(x) {
  if (x.act?.due) return { due: toIso(x.act.due), mine: false };
  if (x.flag?.due) return { due: x.flag.due, mine: true };
  return { due: toIso(x.task?.deadline), mine: false };
}

export function dueInfo(x, logs, today) {
  const slips = Object.keys(x.flag?.dueHistory || {}).length;
  if (!isOpen(x)) return { kind: 'done', slips };
  const { due, mine } = dueOf(x);
  if (!due) return { kind: 'none', slips };
  const d = days(today, due);
  if (d < 0) return { kind: 'over', label: `overdue ${-d}d`, slips, due, mine };
  const v = paceOf(x, logs, today);
  const eta = v > 0 ? addDays(today, Math.ceil((100 - x.pct) / v)) : null;
  if ((eta && eta > due && d <= 21) || (!v && d <= 5 && x.pct < 60))
    return { kind: 'risk', eta, label: eta ? `at risk · ~${fmtShort(eta)}` : 'at risk · no progress lately', slips, due, mine };
  if (d <= 2) return { kind: 'soon', label: d === 0 ? 'due today' : d === 1 ? 'due tomorrow' : `due ${fmtShort(due)}`, slips, due, mine };
  return { kind: 'ok', label: `due ${fmtShort(due)}`, slips, due, mine };
}

/**
 * Plan patch for setting your own target on an activity. A change from one
 * date to another is remembered, so repeated slips show up.
 */
export function dueFlagPatch(flag, due, now = Date.now()) {
  const old = flag?.due || '';
  due = due || '';
  if (old === due) return null;
  const patch = { due: due || null };
  if (old && due) patch[`dueHistory/${now}`] = { from: old, to: due };
  return patch;
}

/** Date chips for setting a due date: this Friday, next Friday, month end. */
export function dueChips(today) {
  const fri = addDays(mondayOf(today), 4);
  const d = fromIso(today);
  const eom = isoDate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  const out = [];
  if (fri >= today) out.push(['Fri', fri]);
  out.push(['Next Fri', addDays(fri, 7)]);
  if (!out.some(([, v]) => v === eom)) out.push(['Month end', eom]);
  return out;
}

/* ------------------------------ the active list ---------------------------- */

const commitsOf = (plan) => Object.entries(plan?.commitments || {}).map(([id, c]) => ({ id, ...c }));
export const weekCommits = (plan, mon) => commitsOf(plan).filter((c) => c.forWeek === mon);

function score(x, plan, logs, last, today) {
  let s = 0;
  const di = dueInfo(x, logs, today);
  if (di.due) s += Math.max(0, 30 - days(today, di.due)) * 2;
  if (di.kind === 'over') s += 30;
  if (weekCommits(plan, mondayOf(today)).some((c) => c.taskId === x.taskId && c.actId === x.actId && c.status === 'pending')) s += 20;
  if (last[x.key]) s += Math.min(20, days(last[x.key], today));
  return s;
}

/**
 * The This Week list: open activities marked active (★) or urgent. Urgent ones
 * stay on top, newest first; the rest follow your ▲▼ order, and anything not
 * yet ordered is placed by a simple score (due soon, overdue, committed, stale).
 */
export function activeList(acts, plan, logs, today) {
  const flags = plan?.flags || {};
  const last = lastLogged(logs);
  const list = acts.filter((x) => isOpen(x) && (flags[x.key]?.focus || flags[x.key]?.urgent));
  const urgent = list.filter((x) => flags[x.key]?.urgent).sort((a, b) => (flags[b.key].urgentAt || 0) - (flags[a.key].urgentAt || 0));
  const rest = list.filter((x) => !flags[x.key]?.urgent);
  const order = Array.isArray(plan?.order) ? plan.order : Object.values(plan?.order || {});
  const pos = Object.fromEntries(order.map((k, i) => [k, i]));
  const byScore = (a, b) => score(b, plan, logs, last, today) - score(a, plan, logs, last, today);
  const placed = rest.filter((x) => pos[x.key] != null).sort((a, b) => pos[a.key] - pos[b.key]);
  const other = rest.filter((x) => pos[x.key] == null).sort(byScore);
  return [...urgent, ...placed, ...other];
}

/** NOW is the pinned activity if it is still on the list, else the first non-urgent one. */
export function nowThen(list, plan) {
  const pin = plan?.pin;
  let now = pin ? list.find((x) => x.key === pin) : null;
  if (!now) now = list.find((x) => !plan?.flags?.[x.key]?.urgent) || list[0] || null;
  const then = now ? list.find((x) => x.key !== now.key) || null : null;
  return { now, then, pinned: !!(pin && now && now.key === pin) };
}

/** The ▲▼ order after moving `key` one step (dir -1 up, +1 down) among non-urgent rows. */
export function moved(list, plan, key, dir) {
  const keys = list.filter((x) => !plan?.flags?.[x.key]?.urgent).map((x) => x.key);
  const i = keys.indexOf(key), j = i + dir;
  if (i < 0 || j < 0 || j >= keys.length) return keys;
  [keys[i], keys[j]] = [keys[j], keys[i]];
  return keys;
}

/* ------------------------------- commitments ------------------------------- */

/** A new commitment for the week of `forWeek` (target defaults to that Friday). */
export function newCommit({ taskId, actId, text, deliverable, target, deps, forWeek, carry = 0, carriedFrom = null }, now = Date.now()) {
  const c = {
    deliverable: String(deliverable || '').trim(), target: target || addDays(forWeek, 4),
    deps: String(deps || '').trim(), forWeek, madeAt: now, status: 'pending', carry
  };
  if (taskId && actId) Object.assign(c, { taskId, actId }); else c.text = String(text || '').trim();
  if (carriedFrom) c.carriedFrom = carriedFrom;
  return c;
}

/**
 * Resolving a commitment. Anything not done (partly, missed, deferred) rolls
 * into next week once, counted as a carry-over. Returns the carry-over to add,
 * or null.
 */
export function carryOver(c, plan, now = Date.now()) {
  if (c.status === 'done' || c.status === 'pending') return null;
  if (commitsOf(plan).some((x) => x.carriedFrom === c.id)) return null;
  const next = addDays(c.forWeek, 7);
  return newCommit({ taskId: c.taskId, actId: c.actId, text: c.text, deliverable: c.deliverable, deps: c.deps,
                     forWeek: next, carry: (Number(c.carry) || 0) + 1, carriedFrom: c.id }, now);
}

export function commitTitle(c, tasks) {
  if (c.taskId) {
    const t = tasks?.[c.taskId], a = t?.activities?.[c.actId];
    return t && a ? `${t.title} - ${a.title}` : '(activity removed)';
  }
  return c.text || '';
}

/** Was the committed activity logged since the commitment was made? */
export function touched(c, logs) {
  if (!c.taskId) return true;
  const since = c.madeAt ? isoDate(new Date(c.madeAt)) : c.forWeek;
  return logs.some((l) => l.taskId === c.taskId && l.actId === c.actId && l.date >= since);
}

export function commitCounts(list) {
  const k = { total: 0, done: 0, partial: 0, missed: 0, pending: 0, deferred: 0 };
  for (const c of list) { if (c.status === 'deferred') { k.deferred++; continue; } k.total++; k[c.status] = (k[c.status] || 0) + 1; }
  return k;
}

/* ---------------------------- the weekly wrap-up --------------------------- */

/**
 * What a report row is about (decision C7): tasks in the same group of kind
 * 'project' share a row under the group's name; any other task is its own row.
 */
export function projectOf(taskId, task, groups) {
  const g = task?.groupId && groups?.[task.groupId];
  if (g && g.kind === 'project') return { key: `g:${task.groupId}`, label: g.name };
  return { key: `t:${taskId}`, label: task?.title || 'A task' };
}

/** An activity's % at a moment, from the /updates ledger (falls back to now). */
export function progressAt(updates, actId, at, current) {
  const rows = Object.values(updates || {}).filter((u) => u.actId === actId);
  if (!rows.length) return Number(current) || 0;
  const before = rows.filter((u) => (u.at || 0) <= at).sort((a, b) => (a.at || 0) - (b.at || 0));
  return before.length ? Number(before[before.length - 1].to) || 0 : Number(rows.sort((a, b) => a.at - b.at)[0].from) || 0;
}

export const statusFor = (pct) => (pct >= 100 ? 'Completed' : pct > 0 ? 'In Progress' : 'Not Started');

/** End of the reporting period (local), as ms. */
export const periodEnd = (toIsoDate) => fromIso(addDays(toIsoDate, 1)).getTime() - 1;

/**
 * Section 1, Ongoing Activities: one row per project you logged against in the
 * period. % is the mean of the project's activities on your accepted tasks at
 * the end of the period; remarks are the week's notes.
 *   ctx: { tasks, groups, updates: {taskId: ledger}, empId, from, to }
 */
export function ongoingRows(logs, ctx) {
  const inWeek = logs.filter((l) => l.taskId && l.date >= ctx.from && l.date <= ctx.to);
  const end = periodEnd(ctx.to);
  const rows = new Map();
  for (const l of inWeek) {
    const t = ctx.tasks?.[l.taskId];
    if (!t) continue;
    const p = projectOf(l.taskId, t, ctx.groups);
    const r = rows.get(p.key) || { key: p.key, label: p.label, taskIds: new Set(), acts: new Set(), notes: [], minutes: 0 };
    r.taskIds.add(l.taskId);
    r.acts.add(t.activities?.[l.actId]?.title || '');
    if (l.note) r.notes.push(l.note);
    r.minutes += Number(l.minutes) || 0;
    rows.set(p.key, r);
  }
  // A project's % covers every task of yours in it, not only the ones logged this week.
  return [...rows.values()].map((r) => {
    const taskIds = Object.entries(ctx.tasks || {})
      .filter(([id, t]) => projectOf(id, t, ctx.groups).key === r.key && t.members?.[ctx.empId]?.state === 'accepted')
      .map(([id]) => id);
    const pcts = [];
    for (const id of taskIds)
      for (const [actId, a] of Object.entries(ctx.tasks[id].activities || {}))
        pcts.push(progressAt(ctx.updates?.[id], actId, end, a.progress));
    const pct = pcts.length ? Math.round(pcts.reduce((s, v) => s + v, 0) / pcts.length) : 0;
    const objective = taskIds.map((id) => ctx.tasks[id].description).filter(Boolean).join('; ');
    return {
      _src: `ong:${r.key}`, activity: r.label, objective, status: statusFor(pct), pct: `${pct}%`,
      remarks: r.notes.join('; ') || `Worked on ${[...r.acts].filter(Boolean).join(', ')}`
    };
  }).sort((a, b) => a.activity.localeCompare(b.activity));
}

/**
 * Section 2, Deliverables: one row per project, listing the activities you
 * logged to 100% in the period. Not yet approved ones say so (decision C1).
 */
export function deliverableRows(logs, ctx) {
  const done = logs.filter((l) => l.taskId && Number(l.pct) >= 100 && Number(l.from) < 100 && l.date >= ctx.from && l.date <= ctx.to);
  const rows = new Map();
  for (const l of done) {
    const t = ctx.tasks?.[l.taskId], a = t?.activities?.[l.actId];
    if (!t || !a || (Number(a.progress) || 0) < 100) continue;   // reopened since
    const p = projectOf(l.taskId, t, ctx.groups);
    const r = rows.get(p.key) || { key: p.key, label: p.label, items: [], date: '', notes: [] };
    r.items.push(`${a.title}${a.approvedAt ? '' : ' (awaiting approval)'}`);
    if (l.date > r.date) r.date = l.date;
    if (l.note) r.notes.push(l.note);
    rows.set(p.key, r);
  }
  return [...rows.values()].map((r) => ({
    _src: `del:${r.key}`, deliverable: r.label, description: [...new Set(r.items)].join('; '),
    completion_date: r.date, outcome: r.notes.join('; ') || 'Completed (100%).'
  }));
}

/** Section 3, Targets: the commitments made for this week, checked against what happened. */
export function targetRows(plan, logs, ctx) {
  const asOf = ctx.to < ctx.today ? ctx.to : ctx.today;
  return weekCommits(plan, ctx.from && mondayOf(ctx.from)).filter((c) => c.status !== 'deferred').map((c) => {
    const a = c.taskId && ctx.tasks?.[c.taskId]?.activities?.[c.actId];
    const pct = a ? Number(a.progress) || 0 : null;
    const doneLog = c.taskId && logs.find((l) => l.taskId === c.taskId && l.actId === c.actId && Number(l.pct) >= 100);
    const status = c.status === 'done' ? 'Completed' : c.status === 'partial' ? 'Partly done'
      : c.status === 'missed' ? 'Missed' : a ? `${statusFor(pct)} (${pct}%)` : 'Open';
    let onSched = '', delay = '';
    if (c.status === 'missed') onSched = 'No';
    else if (c.target) {
      if ((c.status === 'done' || pct >= 100) && doneLog) {
        const late = days(c.target, doneLog.date);
        onSched = late > 0 ? 'No' : 'Yes'; delay = late > 0 ? `${late} day${late === 1 ? '' : 's'}` : '';
      } else if (c.target < asOf) {
        const over = days(c.target, asOf);
        onSched = 'No'; delay = `${over} day${over === 1 ? '' : 's'} (still open)`;
      } else onSched = 'Yes';
    }
    const notes = logs.filter((l) => c.taskId && l.taskId === c.taskId && l.actId === c.actId && l.date >= ctx.from && l.date <= ctx.to)
      .map((l) => l.note).filter(Boolean);
    return {
      _src: `tgt:${c.id}`, target: [commitTitle(c, ctx.tasks), c.deliverable].filter(Boolean).join(' – '),
      planned_date: c.target, status, on_schedule: onSched, delay,
      remarks: c.note || notes.join('; ') || (c.taskId ? 'No work logged this week.' : '')
    };
  });
}

/** Section 6, Planned for the ensuing week: next week's commitments. */
export function plannedRows(plan, ctx) {
  const next = addDays(mondayOf(ctx.from), 7);
  return weekCommits(plan, next).filter((c) => c.status !== 'deferred')
    .sort((a, b) => (a.target || '').localeCompare(b.target || '') || (a.madeAt || 0) - (b.madeAt || 0))
    .map((c) => ({
      _src: `pln:${c.id}`, activity: commitTitle(c, ctx.tasks), deliverable: c.deliverable || '',
      target_date: c.target || '', dependencies: c.deps || (c.taskId && ctx.tasks?.[c.taskId]?.activities?.[c.actId]?.deps) || ''
    }));
}

/** Section 8, Risks (current week only): overdue or at-risk activities, one row per project. */
export function riskRows(acts, logs, ctx, ownerName) {
  if (mondayOf(ctx.today) !== mondayOf(ctx.from)) return [];
  const rows = new Map();
  for (const x of acts) {
    const di = dueInfo(x, logs, ctx.today);
    if (!(di.kind === 'over' || di.kind === 'risk' || di.slips >= 2)) continue;
    const p = projectOf(x.taskId, x.task, ctx.groups);
    const what = di.kind === 'over' ? `${x.act.title}: overdue since ${fmtLong(di.due)} (${x.pct}% done)`
      : di.kind === 'risk' ? `${x.act.title}: may miss ${fmtLong(di.due)}${di.eta ? ` (on current pace ~${fmtLong(di.eta)})` : ' (no recent progress)'}`
      : `${x.act.title}: due date has moved ${di.slips} times`;
    const r = rows.get(p.key) || { key: p.key, label: p.label, items: [], high: false, deps: [] };
    r.items.push(what); if (di.kind === 'over') r.high = true; if (x.act.deps) r.deps.push(x.act.deps);
    rows.set(p.key, r);
  }
  return [...rows.values()].map((r) => ({
    _src: `risk:${r.key}`, risk: `${r.label}: ${r.items.join('; ')}`, probability: r.high ? 'High' : 'Medium',
    impact: `Delay in ${r.label}`,
    mitigation: r.deps.length ? `Follow up on dependency: ${r.deps.join('; ')}` : 'Re-plan and prioritise it in the coming week',
    owner: ownerName || ''
  }));
}

/** Sections 10 and 11: general entries by tag, plus ★ task entries as achievements. */
export function notesFor(logs, ctx) {
  const wk = logs.filter((l) => l.date >= ctx.from && l.date <= ctx.to);
  const achievements = [
    ...wk.filter((l) => !l.taskId && l.tag === 'achievement').map((l) => l.note),
    ...wk.filter((l) => l.taskId && l.star).map((l) => {
      const a = ctx.tasks?.[l.taskId]?.activities?.[l.actId];
      return `${a ? `${a.title}: ` : ''}${l.note || ''}`.trim();
    })
  ].filter(Boolean);
  const other = wk.filter((l) => !l.taskId && l.tag === 'other').map((l) => l.note).filter(Boolean);
  return { achievements, other };
}

/**
 * Rows shown for a section: your own stored rows, then automatic rows that you
 * have neither edited (a stored row with the same _src) nor removed.
 */
export function effRows(stored, auto, dismissed) {
  const list = Array.isArray(stored) ? stored : Object.values(stored || {});
  const have = new Set(list.filter((r) => r?._src).map((r) => r._src));
  const gone = new Set(Object.keys(dismissed || {}).map(srcFromKey));
  return [
    ...list.filter(Boolean),
    ...auto.filter((r) => !have.has(r._src) && !gone.has(r._src)).map((r) => ({ ...r, _auto: true }))
  ];
}

/** _src values become database keys for "removed" marks; keys may not hold . $ # [ ] / */
export const srcKey = (src) => String(src).replace(/[.$#[\]/%]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
export const srcFromKey = (k) => String(k).replace(/%([0-9a-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

export const RESOURCE_TYPES = ['Manpower', 'Hardware', 'Software/Licenses', 'Data', 'Infrastructure', 'Other'];
export const SECTIONS = {
  deliverables: { num: '2', title: 'Deliverables completed during the week',
    cols: [['deliverable', 'Deliverable'], ['description', 'Description'], ['completion_date', 'Completion date'], ['outcome', 'Outcome / remarks']] },
  progressTargets: { num: '3', title: 'Progress against assigned targets & timelines',
    cols: [['target', 'Target / milestone'], ['planned_date', 'Planned date'], ['status', 'Status'], ['on_schedule', 'On schedule?'], ['delay', 'Delay'], ['remarks', 'Remarks']] },
  challenges: { num: '4', title: 'Challenges / bottlenecks',
    cols: [['issue', 'Issue'], ['impact', 'Impact on project'], ['root_cause', 'Root cause'], ['resolution', 'Proposed resolution'], ['support', 'Support required']] },
  plannedNextWeek: { num: '6', title: 'Activities planned for the ensuing week',
    cols: [['activity', 'Planned activity'], ['deliverable', 'Expected deliverable'], ['target_date', 'Target date'], ['dependencies', 'Dependencies']] },
  intergroupCoordination: { num: '7', title: 'Inter-group coordination requirements',
    cols: [['concern', 'Concern / dependency'], ['group', 'Group / division'], ['purpose', 'Purpose'], ['action', 'Required action'], ['timeline', 'Expected timeline']] },
  risks: { num: '8', title: 'Risks and mitigation',
    cols: [['risk', 'Identified risk'], ['probability', 'Probability'], ['impact', 'Impact'], ['mitigation', 'Mitigation plan'], ['owner', 'Owner']] },
  approvalsRequired: { num: '9', title: 'Decisions / approvals required',
    cols: [['requirement', 'Requirement'], ['reason', 'Reason'], ['from', 'Required from'], ['by', 'Required by']] }
};
