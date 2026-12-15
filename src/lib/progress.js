export const DAY = 86400000;

/** Actual completion: the mean of every activity's own 0–100 slider. */
export function actualPct(task) {
  const acts = Object.values(task?.activities || {});
  if (!acts.length) return 0;
  return acts.reduce((s, a) => s + (Number(a.progress) || 0), 0) / acts.length;
}

/** Where the task *should* be today: days elapsed ÷ days allotted. */
export function expectedPct(task, now = Date.now()) {
  const { startDate: s, deadline: d } = task || {};
  if (!s || !d || d <= s) return 0;
  if (now <= s) return 0;
  if (now >= d) return 100;
  return ((now - s) / (d - s)) * 100;
}

export function daysLeft(task, now = Date.now()) {
  return Math.ceil((task.deadline - now) / DAY);
}


/* ---------------------- activity completion validation --------------------- */

/**
 * An activity's completion state.
 *   'open'     — below 100%, still being worked on
 *   'awaiting' — at 100%, waiting for the task owner (or an admin) to validate
 *   'approved' — at 100% and signed off
 * Reaching 100% is a claim by the person doing the work; it only counts once
 * whoever assigned the task has confirmed it.
 */
export function activityState(act) {
  const pct = Number(act?.progress) || 0;
  if (pct < 99.5) return 'open';
  return act?.approvedAt ? 'approved' : 'awaiting';
}

export const ACTIVITY_LABEL = {
  open: '',
  awaiting: 'Awaiting approval',
  approved: 'Approved'
};

/** Activities at 100% still waiting to be validated. */
export function activitiesAwaiting(task) {
  return Object.entries(task?.activities || {}).filter(([, a]) => activityState(a) === 'awaiting');
}

/** True only when every activity is at 100% AND validated. */
export function allActivitiesApproved(task) {
  const acts = Object.values(task?.activities || {});
  if (!acts.length) return false;
  return acts.every((a) => activityState(a) === 'approved');
}

/**
 * May this person validate a completed activity? The task's creator or any
 * admin — never the person who merely recorded the progress.
 */
export function canValidate(task, me, isAdmin) {
  return !!(isAdmin || task?.createdBy === me?.empId);
}

/**
 * Status drives every colour in the app. Order matters: finished and breached
 * are facts, everything else is a judgement about pace.
 */
export function statusOf(task, now = Date.now()) {
  const actual = actualPct(task), expected = expectedPct(task, now);
  const left = daysLeft(task, now);

  if (task.status === 'cancelled') return { key: 'cancelled', label: 'Cancelled', color: '#5A7391', actual, expected, left };
  if (actual >= 99.5) {
    // All the work is claimed done — but the task is only genuinely complete
    // once every activity has been validated by the task owner or an admin.
    if (!allActivitiesApproved(task)) {
      return { key: 'validating', label: 'Awaiting approval', color: '#0B4E8C', actual, expected, left };
    }
    const late = task.completedAt && task.completedAt > task.deadline;
    return { key: 'completed', label: late ? 'Completed late' : 'Completed', color: late ? '#E8801A' : '#1F8A4C', actual, expected, left };
  }
  if (now > task.deadline) return { key: 'breached', label: 'Deadline breached', color: '#D93025', actual, expected, left, alert: true };

  const gap = actual - expected;
  if (gap < -15 && left <= 7)  return { key: 'critical', label: 'Slow — deadline near', color: '#D93025', actual, expected, left, alert: true };
  if (gap < -15)               return { key: 'behind',   label: 'Behind pace',        color: '#E8801A', actual, expected, left };
  if (gap < -5)                return { key: 'watch',    label: 'Slipping',           color: '#E8801A', actual, expected, left };
  return { key: 'ontrack', label: 'On track', color: '#1F8A4C', actual, expected, left };
}

export const NEEDS_ATTENTION = new Set(['critical', 'breached']);

/**
 * Roll-up progress for a set of tasks — the project / functional-area analog of
 * a task's mean-of-activities. Each task is weighted by its number of activities,
 * so a 12-activity task counts more than a 2-activity one (a task with none
 * counts as weight 1 so it isn't lost). `actual` and `expected` are the weighted
 * means of each task's own pace; cancelled tasks are ignored.
 */
export function groupProgress(tasks, now = Date.now()) {
  const live = (tasks || []).filter((t) => t.status !== 'cancelled');
  if (!live.length) return { actual: 0, expected: 0, count: 0, done: 0 };
  let wSum = 0, aSum = 0, eSum = 0;
  for (const t of live) {
    const w = Object.keys(t.activities || {}).length || 1;
    wSum += w;
    aSum += actualPct(t) * w;
    eSum += expectedPct(t, now) * w;
  }
  const done = live.filter((t) => isCompleted(t)).length;
  return { actual: wSum ? aSum / wSum : 0, expected: wSum ? eSum / wSum : 0, count: live.length, done };
}

/** Pace status for an aggregate, mirroring statusOf's gap bands. */
export function paceStatus({ actual, expected, count, done }) {
  if (count && done === count) return { key: 'completed', label: 'All completed', color: '#1F8A4C' };
  const gap = actual - expected;
  if (gap < -15) return { key: 'behind', label: 'Behind pace', color: '#E8801A' };
  if (gap < -5)  return { key: 'watch',  label: 'Slipping',    color: '#E8801A' };
  return { key: 'ontrack', label: 'On track', color: '#1F8A4C' };
}

/**
 * Who actually moved this task. Every slider change is banked as a delta in
 * /updates/{taskId}; a person's share is their positive movement over all
 * positive movement. Pulling a slider back does not buy anyone credit, and a
 * correction row (`corrects`) removes credit that was given by mistake.
 */
export function contributions(updates, task) {
  const gained = {};
  let total = 0;
  // A task with no slider moves has no /updates node at all, and Firebase
  // returns null for a missing path — not undefined — so a default arg of {}
  // does not catch it. Normalise here.
  const rows = Object.values(updates || {});
  for (const u of rows) {
    const d = Number(u.delta) || 0;
    if (d <= 0 || u.corrects) continue;
    gained[u.empId] = (gained[u.empId] || 0) + d;
    total += d;
  }
  // A correction (a deleted or edited Daily Log entry) takes back credit the
  // person was given for a move that turned out to be a mistake. An ordinary
  // slider pull-back does not: that is still "no credit, no penalty".
  for (const u of rows) {
    if (!u.corrects) continue;
    const back = Math.min(-(Number(u.delta) || 0), gained[u.empId] || 0);
    if (back <= 0) continue;
    gained[u.empId] -= back;
    total -= back;
  }
  for (const id of Object.keys(gained)) if (gained[id] <= 0) delete gained[id];
  const actual = actualPct(task);
  return Object.entries(gained)
    .map(([empId, amount]) => ({
      empId,
      amount,
      share: total ? amount / total : 0,
      pctOfTask: total ? (amount / total) * actual : 0
    }))
    .sort((a, b) => b.amount - a.amount);
}

export const fmtDate = (ms) =>
  ms ? new Date(ms).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export const fmtDateTime = (ms) =>
  ms ? new Date(ms).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

export const toDateInput = (ms) => (ms ? new Date(ms).toISOString().slice(0, 10) : '');

/**
 * The gate rule, in one place. Decides what state a newly-assigned member
 * starts in, given who is assigning and who the assignee reports to.
 *
 *   - self-assigning yourself            → accepted (nothing to accept)
 *   - assigned by your own manager       → pending  (you still accept/decline)
 *   - assigned by admin, you report to   → awaiting_manager (your manager must
 *       a DIFFERENT manager                 approve before it reaches you)
 *   - assigned by admin, no manager      → pending  (admin is your top; no gate)
 *   - anything else                      → pending
 *
 * assigner: { empId, role }.  assignee: the employee record (has managerId).
 */
export function initialMemberState(assigner, assignee) {
  const now = Date.now();
  if (assignee.empId === assigner.empId) return { state: 'accepted', at: now };

  if (assigner.role === 'admin') {
    const mgr = assignee.managerId;
    // Admin assigns someone who reports to an actual manager (not the admin) →
    // that manager must approve first.
    if (mgr && mgr !== assigner.empId) {
      return { state: 'awaiting_manager', approver: mgr, at: now };
    }
    return { state: 'pending', at: now };   // no manager, or reports to admin
  }

  // Manager (or anyone else) assigning: straight to the employee.
  return { state: 'pending', at: now };
}

/**
 * A broken reporting link: the employee names a Reporting Authority, but that
 * name never resolved to a real account at import, so `managerId` is empty.
 * initialMemberState treats such a person as managerless, which means an admin
 * assignment reaches them straight away — the manager-approval gate is silently
 * skipped. Someone with no reportingTo at all (a top-level admin/manager) is NOT
 * flagged; only a named-but-unresolved authority is a problem.
 */
export function hasUnresolvedManager(emp) {
  return !emp?.managerId && !!String(emp?.reportingTo || '').trim();
}

/** Every employee whose Reporting Authority failed to resolve, by name. */
export function unresolvedReports(employees) {
  return Object.values(employees || {})
    .filter(hasUnresolvedManager)
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
}

/* --------------------------------- groups --------------------------------- */

/** The two families a group can belong to, in display order: [value, label]. */
export const GROUP_KINDS = [
  ['functional', 'Functional areas'],
  ['project', 'Projects']
];

/**
 * Client-scoped group visibility — the same shape of scoping the dashboard
 * already applies to task streams. The database lets any signed-in user read
 * /groups; who actually SEES a group as a category or filter is decided here:
 *
 *   - an admin sees every group
 *   - an 'org' group (created by an admin) is visible to everyone
 *   - a 'team' group (created by a manager) is visible to its creator and to the
 *     people who report directly to that creator — "the team under the manager"
 *
 * Note this is a display boundary, not a hard one: like task reads, /groups is
 * readable at the database level. It mirrors how the rest of the app scopes.
 */
export function canSeeGroup(group, me, role) {
  if (!group) return false;
  if (role === 'admin') return true;
  if (group.scope === 'org') return true;
  if (group.createdBy && group.createdBy === me?.empId) return true;   // its creator
  if (me?.managerId && me.managerId === group.createdBy) return true;  // a direct report
  return false;
}

/** Groups this person may see, sorted by kind then name. */
export function visibleGroups(groups, me, role) {
  return Object.values(groups || {})
    .filter((g) => canSeeGroup(g, me, role))
    .sort((a, b) =>
      (a.kind || 'functional').localeCompare(b.kind || 'functional') ||
      (a.name || '').localeCompare(b.name || ''));
}

/** Member states that mean "not yet actionable by the employee". */
export const PRE_EMPLOYEE = new Set(['awaiting_manager']);

/** True if this task has any member still waiting on a manager's approval. */
export function awaitingApproval(task) {
  return Object.values(task?.members || {}).some((m) => m.state === 'awaiting_manager');
}

/** True when the task is finished. */
export function isCompleted(task) {
  return !!task?.completedAt || task?.status === 'completed';
}

/**
 * Members still genuinely awaiting a given manager's approval. A COMPLETED task
 * has no live approvals — its pending requests are moot and must disappear from
 * the manager's Approvals panel even though the member rows still exist in the
 * database (a non-admin completer can't delete them). Pass approverId to filter
 * to one manager; omit it for "any".
 */
export function livePendingApprovals(task, approverId) {
  if (isCompleted(task)) return [];
  return Object.entries(task?.members || {}).filter(([, m]) =>
    m.state === 'awaiting_manager' && (!approverId || m.approver === approverId));
}

/**
 * C1: reaching 100% is a claim that the task's owner must approve — except when
 * the person claiming it IS the task's creator, who could only approve it
 * themselves anyway. Then it is approved in the same write.
 */
export function autoApproves(task, me, value) {
  return (Number(value) || 0) >= 99.5 && !!me?.empId && task?.createdBy === me.empId;
}
