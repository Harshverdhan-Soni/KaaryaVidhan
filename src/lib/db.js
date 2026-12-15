import { ref, push, update, set, serverTimestamp, get } from 'firebase/database';
import { db, fns } from './firebase';
import { initialMemberState, autoApproves } from './progress';
import { deleteEffect } from './daylog';
import { notify } from './notify';
import { httpsCallable } from 'firebase/functions';

/** Nothing changes without leaving a trace. Called by every mutation below. */
export async function audit(taskId, empId, action, detail = '') {
  await push(ref(db, `audit/${taskId}`), { empId, action, detail, at: Date.now() });
}

/**
 * The multi-path patch for moving one activity's progress: sets the value,
 * banks the delta against the mover in /updates, and settles approval and
 * completion. Shared by the slider and the Daily Log so the two can never
 * disagree. Returns null when nothing would change.
 *
 * `corrects` marks the row as taking back an earlier move of the same person
 * (a deleted or edited Daily Log entry); the Pace Bar then removes that credit.
 */
export function progressPatch(task, actId, next, me, { corrects } = {}) {
  const prev = Number(task.activities?.[actId]?.progress) || 0;
  const val = Math.max(0, Math.min(100, Math.round(next)));
  if (val === prev) return null;

  const now = Date.now();
  const updId = push(ref(db, `updates/${task.id}`)).key;
  const row = { actId, empId: me.empId, from: prev, to: val, delta: val - prev, at: now };
  if (corrects) row.corrects = corrects;
  const patch = {
    [`tasks/${task.id}/activities/${actId}/progress`]: val,
    [`tasks/${task.id}/activities/${actId}/updatedBy`]: me.empId,
    [`tasks/${task.id}/activities/${actId}/updatedAt`]: now,
    [`tasks/${task.id}/lastActivityAt`]: now,
    [`updates/${task.id}/${updId}`]: row
  };

  // Any change re-opens validation: an activity that was signed off and then
  // moved again must be approved afresh. The one exception (decision C1): the
  // task's creator reaching 100% on their own task is approved in this write.
  const approved = autoApproves(task, me, val);
  patch[`tasks/${task.id}/activities/${actId}/approvedAt`] = approved ? now : null;
  patch[`tasks/${task.id}/activities/${actId}/approvedBy`] = approved ? me.empId : null;

  const acts = { ...(task.activities || {}) };
  acts[actId] = { ...acts[actId], progress: val, approvedAt: approved ? now : null };
  const all = Object.values(acts);
  const completed = all.length > 0 && all.every((a) => (Number(a.progress) || 0) >= 99.5 && a.approvedAt);
  if (completed) {
    patch[`tasks/${task.id}/completedAt`] = now;
    patch[`tasks/${task.id}/status`] = 'completed';
  } else if (task.completedAt) {
    patch[`tasks/${task.id}/completedAt`] = null;
    patch[`tasks/${task.id}/status`] = 'active';
  }
  return { patch, updId, prev, val, approved, completed };
}

/** After a progress move: the audit line, and the approval request if one is needed. */
async function afterProgress(task, actId, res, me, how = '') {
  const title = task.activities?.[actId]?.title || actId;
  await audit(task.id, me.empId, 'progress', `${title}: ${res.prev}% → ${res.val}%${how}`);
  if (res.approved) {
    await audit(task.id, me.empId, 'approved activity', `${title} (own task)${res.completed ? ' — task complete' : ''}`);
  } else if (res.val >= 100 && res.prev < 100 && task.createdBy !== me.empId) {
    // Hitting 100% is a claim that needs signing off — tell whoever owns the task.
    notify(task.createdBy, { type: 'validate', taskId: task.id,
      title: `Ready for your approval: ${title}`,
      body: `${me.name} marked it complete in "${task.title}".` });
  }
}

/**
 * The one write that matters. Moving a slider sets the new value, banks the
 * delta against the mover, and logs the audit. The delta is what the Pace Bar
 * renders — never re-derive it from the value.
 */
export async function setActivityProgress(task, actId, next, me) {
  const res = progressPatch(task, actId, next, me);
  if (!res) return;
  await update(ref(db), res.patch);
  await afterProgress(task, actId, res, me);
}

/* -------------------------------- Daily Log -------------------------------- */

const dayPath = (empId, date, id) => `dailyLogs/${empId}/${date}${id ? `/${id}` : ''}`;
const fresh = async (path) => (await get(ref(db, path))).val();

/**
 * Log work for a day. A task entry may also move the activity's progress (never
 * below where it stands; use the slider for that), in the same atomic write as
 * the entry. A general entry (no task) carries a report tag instead.
 *   input: { general, tag, taskId, actId, pct, minutes, note, star }
 */
export async function addDailyLog(me, date, input) {
  const id = push(ref(db, dayPath(me.empId, date))).key;
  const entry = { minutes: Math.round(Number(input.minutes) || 0), note: String(input.note || '').trim(), at: Date.now() };
  if (input.general) {
    entry.tag = input.tag;
    await set(ref(db, dayPath(me.empId, date, id)), entry);
    return id;
  }
  const task = { ...(await fresh(`tasks/${input.taskId}`)), id: input.taskId };
  const from = Number(task.activities?.[input.actId]?.progress) || 0;
  const pct = Math.max(from, Math.min(100, Math.round(Number(input.pct ?? from))));
  Object.assign(entry, { taskId: input.taskId, actId: input.actId, from, pct, star: !!input.star });

  const res = progressPatch(task, input.actId, pct, me);
  if (res) entry.updId = res.updId;
  await update(ref(db), { ...(res?.patch || {}), [dayPath(me.empId, date, id)]: entry });
  if (res) await afterProgress(task, input.actId, res, me, ' (Daily Log)');
  return id;
}

/** What deleting this entry would do to progress: 'revert' or 'logOnly'. */
export async function dailyLogEffect(me, entry) {
  if (!entry?.taskId || !entry.updId) return 'logOnly';
  const [task, updates] = await Promise.all([fresh(`tasks/${entry.taskId}`), fresh(`updates/${entry.taskId}`)]);
  return deleteEffect(entry, { task, updates, myState: task?.members?.[me.empId]?.state });
}

/** Take back an entry's progress move (decision C3): a correction row to `from`. */
async function revertPatch(me, entry) {
  const task = { ...(await fresh(`tasks/${entry.taskId}`)), id: entry.taskId };
  const updates = await fresh(`updates/${entry.taskId}`);
  if (deleteEffect(entry, { task, updates, myState: task?.members?.[me.empId]?.state }) !== 'revert') return null;
  const res = progressPatch(task, entry.actId, entry.from, me, { corrects: entry.updId });
  return res && { task, res };
}

/** Delete an entry; its progress move is reverted only when C3 allows it. */
export async function deleteDailyLog(me, date, entry) {
  const r = await revertPatch(me, entry);
  await update(ref(db), { ...(r?.res.patch || {}), [dayPath(me.empId, date, entry.id)]: null });
  if (r) await audit(entry.taskId, me.empId, 'progress',
    `${r.task.activities?.[entry.actId]?.title || entry.actId}: ${r.res.prev}% → ${r.res.val}% (Daily Log entry deleted)`);
  return r ? 'reverted' : 'removed';
}

/**
 * Edit an entry. Minutes, note, ★ and tag can always change. The % can change
 * only while the entry's move is still the latest one (C3): the old move is
 * corrected back to `from`, then the new value is applied as a fresh move.
 *   changes: { minutes, note, star, tag, pct }
 */
export async function editDailyLog(me, date, entry, changes) {
  const next = { ...entry };
  delete next.id;
  if (changes.minutes != null) next.minutes = Math.round(Number(changes.minutes) || 0);
  if (changes.note != null) next.note = String(changes.note).trim();
  if (entry.taskId) { if (changes.star != null) next.star = !!changes.star; }
  else if (changes.tag) next.tag = changes.tag;
  next.editedAt = Date.now();

  let patch = {}, task = null, moves = [];
  const wantPct = entry.taskId && changes.pct != null ? Math.round(Number(changes.pct)) : null;
  if (wantPct != null && wantPct !== Number(entry.pct)) {
    if (wantPct < Number(entry.from)) throw new Error('Progress cannot go below where this entry started.');
    let base;
    if (entry.updId) {
      const r = await revertPatch(me, entry);
      if (!r) throw new Error('Someone has moved this activity since, so this entry\'s % can no longer change.');
      patch = { ...r.res.patch }; moves.push(r.res); base = r.task;
    } else {
      // The entry moved nothing; treat a new % as a fresh move from where it stands.
      base = { ...(await fresh(`tasks/${entry.taskId}`)), id: entry.taskId };
      if ((Number(base.activities?.[entry.actId]?.progress) || 0) !== Number(entry.pct))
        throw new Error('This activity has moved since, so this entry\'s % can no longer change.');
    }
    task = { ...base, activities: { ...base.activities,
      [entry.actId]: { ...base.activities[entry.actId], progress: Number(entry.from), approvedAt: null } } };
    if (!entry.updId) task.activities[entry.actId].progress = Number(entry.pct);
    const res = progressPatch(task, entry.actId, wantPct, me);
    if (res) { Object.assign(patch, res.patch); moves.push(res); }
    next.pct = wantPct;
    if (res) next.updId = res.updId; else delete next.updId;
    if (!entry.updId) next.from = Number(entry.pct);
  }
  await update(ref(db), { ...patch, [dayPath(me.empId, date, entry.id)]: next });
  const last = moves[moves.length - 1];
  if (last && task) await afterProgress(task, entry.actId,
    { ...last, prev: Number(entry.pct) }, me, ' (Daily Log entry edited)');
}

export async function toggleBlocked(task, actId, blocked, me) {
  await update(ref(db, `tasks/${task.id}/activities/${actId}`), { blocked, updatedAt: Date.now() });
  await audit(task.id, me.empId, blocked ? 'blocked' : 'unblocked', task.activities[actId]?.title || '');
}

/**
 * Append a new activity to a running task. The task creator or an admin can
 * always do this; an accepted member can too, but only while the task's
 * `allowMemberActivities` flag is on (enforced by the /activities rule). Adding
 * one to a completed task re-opens it, since the mean progress drops below 100%.
 */
export async function addActivity(task, title, me) {
  const clean = String(title || '').trim();
  if (!clean) return;
  const order = Object.values(task.activities || {}).reduce((m, a) => Math.max(m, a.order ?? 0), -1) + 1;
  const id = push(ref(db, `tasks/${task.id}/activities`)).key;
  const patch = {
    [`tasks/${task.id}/activities/${id}`]: { title: clean, order, progress: 0, blocked: false, addedBy: me.empId },
    [`tasks/${task.id}/lastActivityAt`]: Date.now()
  };
  if (task.completedAt) { patch[`tasks/${task.id}/completedAt`] = null; patch[`tasks/${task.id}/status`] = 'active'; }
  await update(ref(db), patch);
  await audit(task.id, me.empId, 'added activity', clean);
  return id;
}

/** Toggle whether accepted members may add activities to this task. Creator/admin only. */
export async function setMemberActivities(task, allow, me) {
  await update(ref(db, `tasks/${task.id}`), { allowMemberActivities: !!allow });
  await audit(task.id, me.empId, allow ? 'allowed member activities' : 'blocked member activities');
}

/** Bulk-set the flag across a set of tasks (the caller's own). */
export async function setMemberActivitiesAll(taskIds, allow, me) {
  const patch = {};
  for (const id of taskIds) patch[`tasks/${id}/allowMemberActivities`] = !!allow;
  if (Object.keys(patch).length) await update(ref(db), patch);
}

export async function addComment(taskId, actId, me, text) {
  if (!text.trim()) return;
  await push(ref(db, `comments/${taskId}/${actId}`), {
    empId: me.empId, text: text.trim(), at: Date.now()
  });
}

export async function respondToTask(task, me, accepted, reason = '') {
  await update(ref(db, `tasks/${task.id}/members/${me.empId}`), {
    state: accepted ? 'accepted' : 'denied',
    reason: accepted ? null : reason.trim(),
    at: Date.now()
  });
  await audit(task.id, me.empId, accepted ? 'accepted' : 'denied', reason);
  notify(task.createdBy, {
    type: accepted ? 'accepted' : 'rejected', taskId: task.id,
    title: `${me.name} ${accepted ? 'accepted' : 'declined'}: ${task.title}`,
    body: accepted ? 'They can now record progress.' : (reason ? `Reason: ${reason}` : 'You can reassign it.')
  });
}

/**
 * Drop a member from a task — used to remove someone who declined. Only the task
 * creator or an admin can do this (enforced by the $taskId write rule). The task
 * and everyone else on it are untouched.
 */
export async function removeMember(task, empId, me, name = '') {
  await update(ref(db), { [`tasks/${task.id}/members/${empId}`]: null });
  await audit(task.id, me.empId, 'removed member', name || empId);
}

export async function extendDeadline(task, newDeadline, reason, me) {
  await push(ref(db, `tasks/${task.id}/extensions`), {
    from: task.deadline, to: newDeadline, reason, by: me.empId, at: Date.now()
  });
  await update(ref(db, `tasks/${task.id}`), { deadline: newDeadline, status: 'active' });
  await audit(task.id, me.empId, 'extended', reason);
}

/**
 * Reassignment keeps the activity list and its history but hands the work to a
 * new set of people with a fresh clock. The old run is preserved as a round so
 * the record of who was asked, and what came back, is not overwritten.
 */
export async function reassignTask(task, empIds, newDeadline, reason, me, resetProgress, ctx = {}) {
  await push(ref(db, `tasks/${task.id}/rounds`), {
    members: task.members || {}, deadline: task.deadline, reason, by: me.empId, at: Date.now()
  });
  const members = {};
  for (const id of empIds) {
    const assignee = ctx.employees?.[id];
    members[id] = assignee
      ? initialMemberState({ empId: me.empId, role: ctx.role || 'admin' }, assignee)
      : { state: 'pending', at: Date.now() };
  }

  const patch = {
    [`tasks/${task.id}/members`]: members,
    [`tasks/${task.id}/deadline`]: newDeadline,
    [`tasks/${task.id}/startDate`]: Date.now(),
    [`tasks/${task.id}/status`]: 'active',
    [`tasks/${task.id}/completedAt`]: null
  };
  if (resetProgress) {
    for (const actId of Object.keys(task.activities || {})) {
      patch[`tasks/${task.id}/activities/${actId}/progress`] = 0;
    }
    patch[`updates/${task.id}`] = null;
  }
  await update(ref(db), patch);
  await audit(task.id, me.empId, 'reassigned', reason);
}

/**
 * Record an already-completed task. All the sensitive writing (attributing
 * progress to other people, synthesising the /updates ledger, stamping the
 * past completion date) happens server-side in the createCompletedTask
 * function — the client cannot do it under the security rules. Returns the id.
 */
export async function createCompletedTask(payload) {
  const { data } = await httpsCallable(fns, 'createCompletedTask')(payload);
  return data.taskId;
}

export async function createTask(t, me) {
  const id = push(ref(db, 'tasks')).key;
  await set(ref(db, `tasks/${id}`), { ...t, id, createdBy: me.empId, createdAt: Date.now() });
  await audit(id, me.empId, 'created', t.title);
  // Tell each person what the task needs from them: employees are asked to
  // accept, managers are asked to approve on their report's behalf.
  for (const [empId, m] of Object.entries(t.members || {})) {
    if (empId === me.empId) continue;
    if (m.state === 'pending') {
      notify(empId, { type: 'assigned', taskId: id,
        title: `New task: ${t.title}`, body: `Assigned by ${me.name}. Open it to accept or decline.` });
    } else if (m.state === 'awaiting_manager' && m.approver) {
      notify(m.approver, { type: 'approval', taskId: id,
        title: `Approval needed: ${t.title}`, body: `${me.name} assigned this to one of your reports.` });
    }
  }
  return id;
}

/* Admin edits an employee's own details. Role is derived, not set here — the
   only role change an edit can make is promoting to manager when someone starts
   reporting to this person; an admin is never demoted by an edit. */
export async function updateEmployee(empId, fields, me) {
  const reportingTo = fields.reportingTo.trim();
  const clean = {
    name: fields.name.trim(),
    designation: fields.designation.trim(),
    department: fields.department.trim(),
    reportingTo
  };
  if (fields.viewAll !== undefined) clean.viewAll = fields.viewAll === true;

  // Resolve the chosen name to an actual account so the manager's team view
  // links immediately — not only after the next Excel import. Names can repeat,
  // so if more than one person carries this name we can't safely pick; leave the
  // link unresolved (the name is still stored) rather than guess wrong.
  const all = (await get(ref(db, 'employees'))).val() || {};
  const matches = Object.values(all).filter((e) => e.name === reportingTo && e.empId !== empId);
  clean.managerId = matches.length === 1 ? matches[0].empId : null;

  await update(ref(db, `employees/${empId}`), clean);

  // If this person now has reports, they should be a manager (never demote an
  // admin). Promote the newly-chosen manager if they aren't already.
  if (clean.managerId) {
    const mgr = all[clean.managerId];
    if (mgr && mgr.role === 'employee') {
      await update(ref(db, `employees/${clean.managerId}`), { role: 'manager' });
    }
  }
}

/* Admin edits a task's headline fields. Activities, members and progress are
   edited from the task detail screen; this is for the title/description/
   department/deadline that the create form sets. */
export async function updateTaskFields(taskId, fields, me) {
  const patch = {
    title: fields.title.trim(),
    description: (fields.description || '').trim(),
    department: (fields.department || '').trim()
  };
  if (fields.startDate) patch.startDate = fields.startDate;
  if (fields.deadline) patch.deadline = fields.deadline;
  // Only touch the group when the caller passed one (undefined = leave as-is);
  // an empty string clears it.
  if (fields.groupId !== undefined) patch.groupId = fields.groupId || null;
  await update(ref(db, `tasks/${taskId}`), patch);
  await audit(taskId, me.empId, 'edited', 'Task details updated');
}

/* Manager approval gate — these call the server, which verifies the caller is
   the recorded approver before doing anything. */
export async function approveAssignment(taskId, empId, ctx = {}) {
  await httpsCallable(fns, 'approveAssignment')({ taskId, empId });
  notify(empId, { type: 'assigned', taskId,
    title: `New task: ${ctx.taskTitle || 'a task'}`,
    body: 'Your manager approved it. Open it to accept or decline.' });
}
export async function rejectAssignment(taskId, empId, reason) {
  await httpsCallable(fns, 'rejectAssignment')({ taskId, empId, reason });
}

/* -------------------------------- groups ---------------------------------- */

/**
 * Create a task group. Scope follows the creator's role: an admin's group is
 * 'org' (everyone can categorise and filter by it); a manager's group is 'team'
 * (only they, their direct reports and admins see it — the client enforces this
 * via visibleGroups, and the /groups security rule enforces the write side).
 * Employees never reach here: the UI only offers creation to admins and managers.
 * Returns the new group record (with its id) so the caller can select it.
 */
export async function createGroup({ name, kind }, me, role) {
  const clean = String(name || '').trim();
  if (!clean) throw new Error('A group name is required.');
  const id = push(ref(db, 'groups')).key;
  const group = {
    id,
    name: clean,
    kind: kind === 'project' ? 'project' : 'functional',
    createdBy: me.empId,
    scope: role === 'admin' ? 'org' : 'team',
    at: Date.now()
  };
  await set(ref(db, `groups/${id}`), group);
  return group;
}

/** Delete a group. The caller must own it (enforced by the /groups rule), and
 *  the UI only offers this when no task references the group. */
export async function deleteGroup(groupId) {
  await set(ref(db, `groups/${groupId}`), null);
}

/* -------------------------- task templates (private) ---------------------- */

/** Save a reusable template under the current user. Activities is a string[].
 *  A template may also carry a group by name + kind (a recipe, not a groupId):
 *  it is resolved to an actual group — or offered for creation — only when the
 *  template is used, since templates travel across users via Excel.
 *
 *  Pass an `id` to edit an existing template in place (keeping its position via
 *  the original createdAt); omit it to create a new one. "Copy" is just a new
 *  save with a changed name. */
export async function saveTemplate(uid, { title, description, activities, groupName, groupKind, createdAt }, id = null) {
  const name = (groupName || '').trim();
  const tid = id || push(ref(db, `templates/${uid}`)).key;
  await set(ref(db, `templates/${uid}/${tid}`), {
    id: tid,
    title: title.trim(),
    description: (description || '').trim(),
    activities: activities.map((a) => a.trim()).filter(Boolean),
    groupName: name,
    groupKind: name ? (groupKind === 'project' ? 'project' : 'functional') : '',
    createdAt: createdAt || Date.now()
  });
  return tid;
}

export async function deleteTemplate(uid, tid) {
  await set(ref(db, `templates/${uid}/${tid}`), null);
}

/**
 * Add one or more people to a task that is already running, WITHOUT disturbing
 * anyone already on it. Each new person is gated individually by the same rule
 * as first assignment: an admin adding someone who reports to a different
 * manager → awaiting_manager; a manager adding own report, or anyone adding
 * themselves → straight in. Existing members are untouched.
 *
 * @param ctx { employees, role } — assigner context for the gate rule.
 */
export async function addMembers(task, empIds, me, ctx = {}) {
  const existing = task.members || {};
  const patch = {};
  const added = [];
  for (const id of empIds) {
    if (existing[id]) continue;                    // already on the task — skip
    const assignee = ctx.employees?.[id];
    const state = assignee
      ? initialMemberState({ empId: me.empId, role: ctx.role || 'admin' }, assignee)
      : { state: 'pending', at: Date.now() };
    patch[`tasks/${task.id}/members/${id}`] = state;
    added.push({ id, state: state.state, row: state });
  }
  if (!Object.keys(patch).length) return { added: [] };
  await update(ref(db), patch);
  for (const a of added) {
    if (a.id === me.empId) continue;
    if (a.state === 'awaiting_manager') {
      const approver = ctx.employees?.[a.id]?.managerId;
      if (approver) notify(approver, { type: 'approval', taskId: task.id,
        title: `Approval needed: ${task.title}`, body: `${me.name} added one of your reports to this task.` });
    } else {
      notify(a.id, { type: 'assigned', taskId: task.id,
        title: `Added to a task: ${task.title}`, body: `${me.name} added you. Open it to accept or decline.` });
    }
  }
  // The members are already saved at this point. An audit failure must not make
  // the caller think the add failed, so it is logged rather than thrown.
  try {
    await audit(task.id, me.empId, 'added members',
      added.map((a) => `${ctx.employees?.[a.id]?.name || a.id}${a.state === 'awaiting_manager' ? ' (awaiting approval)' : ''}`).join(', '));
  } catch (e) { console.warn('audit not written', e); }
  return { added };
}

/* ------------------- activity completion validation ------------------------ */

/**
 * The task owner (or an admin) signs off an activity that has been marked 100%.
 * If that was the last one outstanding, the whole task becomes complete — this
 * is the ONLY place a task is marked completed, so a task can never be finished
 * on an unvalidated claim.
 */
export async function approveActivity(task, actId, me) {
  const now = Date.now();
  const patch = {
    [`tasks/${task.id}/activities/${actId}/approvedAt`]: now,
    [`tasks/${task.id}/activities/${actId}/approvedBy`]: me.empId
  };

  // Would every activity now be approved?
  const acts = { ...(task.activities || {}) };
  acts[actId] = { ...acts[actId], approvedAt: now };
  const all = Object.values(acts);
  const done = all.length > 0 && all.every(
    (a) => (Number(a.progress) || 0) >= 99.5 && a.approvedAt);

  if (done) {
    patch[`tasks/${task.id}/completedAt`] = now;
    patch[`tasks/${task.id}/status`] = 'completed';
  }
  await update(ref(db), patch);
  await audit(task.id, me.empId, 'approved activity',
    `${task.activities?.[actId]?.title || actId}${done ? ' — task complete' : ''}`);
  const worker = task.activities?.[actId]?.updatedBy;
  if (worker && worker !== me.empId) {
    notify(worker, { type: 'completed', taskId: task.id,
      title: `Approved: ${task.activities?.[actId]?.title || 'activity'}`,
      body: done ? `"${task.title}" is now complete.` : `${me.name} signed off your work.` });
  }
  return { taskCompleted: done };
}

/** Send an activity back for more work: clears the sign-off and the completion. */
export async function rejectActivity(task, actId, me, note = '') {
  await update(ref(db), {
    [`tasks/${task.id}/activities/${actId}/approvedAt`]: null,
    [`tasks/${task.id}/activities/${actId}/approvedBy`]: null,
    [`tasks/${task.id}/activities/${actId}/reworkNote`]: note.trim() || null,
    [`tasks/${task.id}/completedAt`]: null,
    [`tasks/${task.id}/status`]: 'active'
  });
  await audit(task.id, me.empId, 'sent back',
    `${task.activities?.[actId]?.title || actId}${note ? ' — ' + note.trim() : ''}`);
  const w = task.activities?.[actId]?.updatedBy;
  if (w && w !== me.empId) {
    notify(w, { type: 'rejected', taskId: task.id,
      title: `Sent back: ${task.activities?.[actId]?.title || 'activity'}`,
      body: note.trim() || `${me.name} asked for more work on this.` });
  }
}
