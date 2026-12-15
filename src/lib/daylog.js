/**
 * Pure Daily Log logic: dates, the 8-hour meter, and the rule for what deleting
 * or editing an entry may do to an activity's progress (decision C3). No
 * Firebase imports, so it can be unit-tested with node.
 *
 * A Daily Log entry lives at /dailyLogs/{empId}/{YYYY-MM-DD}/{id}:
 *   task entry:    { taskId, actId, from, pct, updId?, minutes, note, star, at }
 *   general entry: { tag: 'achievement' | 'other', minutes, note, at }
 * `from`/`pct` are the activity's % before and after the entry; `updId` links to
 * the /updates row the entry wrote, and is absent when the % did not move.
 */

export const DAY_TARGET_MIN = 480;   // an 8-hour working day, Mon–Fri

const pad = (n) => String(n).padStart(2, '0');

/** Local calendar date as YYYY-MM-DD (not UTC: a 9 am IST log is "today"). */
export function isoDate(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function fromIso(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(iso, n) {
  const d = fromIso(iso);
  d.setDate(d.getDate() + n);
  return isoDate(d);
}
export function mondayOf(iso) {
  const day = fromIso(iso).getDay();             // 0 Sun … 6 Sat
  return addDays(iso, day === 0 ? -6 : 1 - day);
}
export function isWorkDay(iso) {
  const day = fromIso(iso).getDay();
  return day >= 1 && day <= 5;
}

/** "2 h 15 m", "45 m", "0 m". */
export function fmtMins(m) {
  const t = Math.max(0, Math.round(Number(m) || 0));
  const h = Math.floor(t / 60), r = t % 60;
  return h ? `${h} h${r ? ` ${r} m` : ''}` : `${r} m`;
}
/** "Mon 15 Dec". */
export function fmtDay(iso) {
  return fromIso(iso).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' });
}

/** Entries of one day (the value at /dailyLogs/{empId}/{date}) as a sorted list. */
export function entriesOf(dayNode) {
  return Object.entries(dayNode || {})
    .map(([id, e]) => ({ id, ...e }))
    .sort((a, b) => (a.at || 0) - (b.at || 0));
}

/** Total minutes logged in one day's entries. */
export function dayMinutes(dayNode) {
  return Object.values(dayNode || {}).reduce((s, e) => s + (Number(e?.minutes) || 0), 0);
}

/**
 * The 8-hour meter for a date. level: 'off' (weekend), 'ok' (≥ 8 h),
 * 'mid' (≥ 4 h) or 'low'. fill is 0–100.
 */
export function meter(minutes, iso) {
  const work = isWorkDay(iso);
  const m = Number(minutes) || 0;
  const level = !work ? 'off' : m >= DAY_TARGET_MIN ? 'ok' : m >= DAY_TARGET_MIN / 2 ? 'mid' : 'low';
  const fill = work ? Math.min(100, Math.round((m / DAY_TARGET_MIN) * 100)) : (m ? 100 : 0);
  const left = DAY_TARGET_MIN - m;
  const message = !work ? 'Weekend: no daily target' : left <= 0 ? '8-hour day complete' : `${fmtMins(left)} to go`;
  return { work, level, fill, left, message };
}

/**
 * The latest /updates row that still stands for an activity: correction rows,
 * and the rows they corrected, are skipped. This is "the latest progress change"
 * in decision C3.
 */
export function latestStandingMove(updates, actId) {
  const rows = Object.entries(updates || {}).map(([id, u]) => ({ id, ...u }));
  const corrected = new Set(rows.filter((u) => u.corrects).map((u) => u.corrects));
  return rows
    .filter((u) => u.actId === actId && !u.corrects && !corrected.has(u.id))
    .sort((a, b) => (b.at || 0) - (a.at || 0) || (b.id < a.id ? -1 : b.id > a.id ? 1 : 0))[0] || null;
}

/**
 * What deleting (or editing the % of) a task entry may do to progress.
 *   'revert'   — the entry's move is still the latest one on the activity and
 *                you may still edit progress: the % goes back to `from`.
 *   'logOnly'  — only the log entry changes; the % stays (someone moved it since,
 *                you no longer belong to the task, or the entry moved nothing).
 */
export function deleteEffect(entry, { task, updates, myState }) {
  if (!entry?.taskId || !entry.updId) return 'logOnly';
  if (myState !== 'accepted') return 'logOnly';
  const act = task?.activities?.[entry.actId];
  if (!act) return 'logOnly';
  const latest = latestStandingMove(updates, entry.actId);
  if (!latest || latest.id !== entry.updId) return 'logOnly';
  if ((Number(act.progress) || 0) !== (Number(entry.pct) || 0)) return 'logOnly';
  return 'revert';
}

/** Validate a new or edited entry before it is written. Returns an error or ''. */
export function entryError(e) {
  const mins = Number(e.minutes);
  if (!Number.isFinite(mins) || mins < 0 || mins > 1440) return 'Minutes must be between 0 and 1440.';
  if (String(e.note || '').length > 2000) return 'The note is too long (2000 characters at most).';
  if (e.general) {
    if (!['achievement', 'other'].includes(e.tag)) return 'Choose where this goes in the report.';
    if (!String(e.note || '').trim()) return 'Write a short note for a general entry.';
    return '';
  }
  if (!e.taskId || !e.actId) return 'Choose a task and an activity.';
  if (!mins && !String(e.note || '').trim() && Number(e.pct) === Number(e.from))
    return 'Add minutes, a note, or a progress change.';
  return '';
}
