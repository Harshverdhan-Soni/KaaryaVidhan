/**
 * Writes for This Week (/plans/{empId}) and the weekly wrap-up
 * (/wrapups/{empId}/{monday}). Both are private to their owner by the rules.
 */
import { ref, push, update, set } from 'firebase/database';
import { db } from './firebase';
import { newCommit, carryOver, dueFlagPatch, srcKey } from './weekly';
import { notify } from './notify';

const planRef = (me, path = '') => ref(db, `plans/${me.empId}${path ? `/${path}` : ''}`);

/** ★ / ⚡ on an activity. Unmarking active also drops urgent and a NOW pin on it. */
export async function setFlag(me, plan, key, { focus, urgent }) {
  const patch = {};
  if (focus !== undefined) patch[`flags/${key}/focus`] = focus || null;
  if (urgent !== undefined) {
    patch[`flags/${key}/urgent`] = urgent || null;
    patch[`flags/${key}/urgentAt`] = urgent ? Date.now() : null;
    if (urgent) patch[`flags/${key}/focus`] = true;
  }
  if (focus === false) {
    patch[`flags/${key}/urgent`] = null; patch[`flags/${key}/urgentAt`] = null;
    if (plan?.pin === key) patch.pin = null;
  }
  await update(planRef(me), patch);
}

export async function setOrder(me, order) {
  await update(planRef(me), { order, orderAt: Date.now() });
}

export async function setPin(me, key) {
  await update(planRef(me), { pin: key || null, ...(key ? { [`flags/${key}/focus`]: true } : {}) });
}

/** Your own target date on an activity that has no due date from its assigner. */
export async function setMyDue(me, key, flag, due) {
  const p = dueFlagPatch(flag, due);
  if (!p) return;
  const patch = {};
  for (const [k, v] of Object.entries(p)) patch[`flags/${key}/${k}`] = v;
  await update(planRef(me), patch);
}

export async function addCommit(me, input) {
  const c = newCommit(input);
  const r = push(planRef(me, 'commitments'));
  const patch = { [`commitments/${r.key}`]: c };
  if (c.taskId) patch[`flags/${c.taskId}~${c.actId}/focus`] = true;   // committing puts it on your list
  await update(planRef(me), patch);
  return r.key;
}

/**
 * Done / partly / missed / deferred / back to pending. Anything not done rolls
 * into next week once, as a carry-over. Undoing removes a carry-over that has
 * not been worked on yet.
 */
export async function resolveCommit(me, plan, c, status, note = '') {
  const patch = {
    [`commitments/${c.id}/status`]: status,
    [`commitments/${c.id}/resolvedAt`]: status === 'pending' ? null : Date.now(),
    [`commitments/${c.id}/note`]: note || null
  };
  if (status === 'pending') {
    for (const [id, x] of Object.entries(plan?.commitments || {}))
      if (x.carriedFrom === c.id && x.status === 'pending') patch[`commitments/${id}`] = null;
  } else {
    const next = carryOver({ ...c, status }, plan);
    if (next) patch[`commitments/${push(planRef(me, 'commitments')).key}`] = next;
  }
  await update(planRef(me), patch);
}

export async function deleteCommit(me, id) {
  await set(planRef(me, `commitments/${id}`), null);
}

/* -------------------------------- wrap-up -------------------------------- */

const wrapRef = (me, monday, path) => ref(db, `wrapups/${me.empId}/${monday}/${path}`);
const clean = (r) => Object.fromEntries(Object.entries(r).filter(([k, v]) => k !== '_auto' && v !== undefined && v !== null));

/** Saves a whole section (rows in display order). Automatic rows you edited are kept by their _src. */
export async function saveSection(me, monday, key, rows) {
  await set(wrapRef(me, monday, `sections/${key}`), rows.map(clean));
}

/** Removing an automatic row remembers it, so it does not come back. */
export async function dismissAuto(me, monday, key, src) {
  await set(wrapRef(me, monday, `dismissed/${key}/${srcKey(src)}`), true);
}

export async function restoreAuto(me, monday, key) {
  await set(wrapRef(me, monday, `dismissed/${key}`), null);
}

export async function saveWrapFields(me, monday, path, value) {
  await set(wrapRef(me, monday, path), value === '' ? null : value);
}

/** "Waiting on…" for an activity. Shared with everyone on the task; any accepted member may set it. */
export async function setActivityDeps(me, taskId, actId, deps) {
  await update(ref(db, `tasks/${taskId}/activities/${actId}`), { deps: deps || null });
}

/* --------------------------------- report --------------------------------- */
/* The draft stays in /wrapups (private). Submitting copies a fixed version into
   /reports/{empId}/{monday}, which the manager, the Centre Head and admins can
   read. Until it is approved the employee may keep editing and resubmit. */

export async function saveReportDraft(me, monday, model) {
  await set(wrapRef(me, monday, 'report'), { json: JSON.stringify(model), at: Date.now() });
}

export async function deleteReportDraft(me, monday) {
  await set(wrapRef(me, monday, 'report'), null);
}

export async function submitReport(me, monday, model) {
  const base = `reports/${me.empId}/${monday}`;
  const vid = push(ref(db, `${base}/versions`)).key;
  const at = Date.now();
  await update(ref(db, base), {
    [`versions/${vid}`]: { json: JSON.stringify(model), at },
    current: vid, submittedAt: at, status: 'submitted'
  });
  if (me.managerId) {
    notify(me.managerId, { type: 'report', title: `${me.name} submitted the weekly report`,
                           body: `Week of ${model.from}. Open Team, then Weekly reports, to review it.` });
  }
}

/** Approve, or send back with a remark. Reviewers only (rules). */
export async function reviewReport(me, empId, monday, status, remark = '') {
  await update(ref(db, `reports/${empId}/${monday}`), {
    status, review: { by: me.empId, at: Date.now(), ...(remark.trim() ? { remark: remark.trim() } : {}) }
  });
  notify(empId, status === 'approved'
    ? { type: 'report', title: 'Your weekly report was approved', body: `Approved by ${me.name}.` }
    : { type: 'report', title: 'Your weekly report was sent back', body: remark.trim() || `Sent back by ${me.name}.` });
}
