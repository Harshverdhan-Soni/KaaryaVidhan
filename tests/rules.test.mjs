/**
 * Security-rule tests for database.rules.json, run against the local Realtime
 * Database emulator (never the live project):
 *
 *   npm run test:rules
 *
 * Test organisation:
 *   ADM01 admin · CH01 Centre Head ("view all") · FLA01 manager of EMP01, EMP02 ·
 *   EMP03 reports to CH01 · EMP04 inactive · OUT01 a manager of nobody here.
 *   Task T1 (created by FLA01): EMP01 accepted, EMP02 pending.
 */
import { readFileSync } from 'node:fs';
import { test, before, beforeEach, after, describe } from 'node:test';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';

const DAY = '2026-12-15';
const MON = '2026-12-14';
let env;

const emp = (empId, extra = {}) => ({ empId, name: empId, role: 'employee', active: true, ...extra });
const seed = {
  employees: {
    ADM01: emp('ADM01', { role: 'admin' }),
    CH01: emp('CH01', { role: 'manager', viewAll: true }),
    FLA01: emp('FLA01', { role: 'manager', managerId: 'CH01' }),
    EMP01: emp('EMP01', { managerId: 'FLA01' }),
    EMP02: emp('EMP02', { managerId: 'FLA01' }),
    EMP03: emp('EMP03', { managerId: 'CH01' }),
    EMP04: emp('EMP04', { managerId: 'FLA01', active: false }),
    OUT01: emp('OUT01', { role: 'manager' })
  },
  tasks: {
    T1: {
      title: 'T1', createdBy: 'FLA01', startDate: 1, deadline: 2, origin: 'assigned',
      members: { EMP01: { state: 'accepted', at: 1 }, EMP02: { state: 'pending', at: 1 } },
      activities: { A1: { title: 'A1', progress: 40 }, A2: { title: 'A2', progress: 0 } }
    },
    T2: {
      title: 'T2', createdBy: 'FLA01', startDate: 1, deadline: 2, origin: 'assigned',
      members: { EMP02: { state: 'accepted', at: 1 } },
      activities: { B1: { title: 'B1', progress: 0 } }
    }
  },
  updates: {
    T1: {
      U1: { actId: 'A1', empId: 'EMP01', from: 30, to: 40, delta: 10, at: 1 },
      U2: { actId: 'A1', empId: 'EMP02', from: 20, to: 30, delta: 10, at: 1 }
    }
  },
  dailyLogs: {
    EMP01: { [DAY]: { L1: { taskId: 'T1', actId: 'A1', from: 30, pct: 40, updId: 'U1', minutes: 60, note: 'x', at: 1 } } }
  }
};

const role = { ADM01: 'admin', CH01: 'manager', FLA01: 'manager', OUT01: 'manager' };
const as = (uid) => env.authenticatedContext(uid, { role: role[uid] || 'employee' }).database();
const anon = () => env.unauthenticatedContext().database();
const asAdminRaw = (fn) => env.withSecurityRulesDisabled((ctx) => fn(ctx.database()));

const taskEntry = { taskId: 'T1', actId: 'A1', from: 40, pct: 50, minutes: 30, note: 'n', at: 2 };
const general = { tag: 'other', minutes: 120, note: 'Meeting', at: 2 };

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-kaarya-test',
    database: { rules: readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8'), host: '127.0.0.1', port: 9000 }
  });
});
beforeEach(async () => {
  await env.clearDatabase();
  await asAdminRaw((db) => db.ref().set(seed));
});
after(async () => { await env?.cleanup(); });

/* ------------------------------- /dailyLogs ------------------------------- */
describe('dailyLogs: writing', () => {
  test('member who accepted the task can log against it', () =>
    assertSucceeds(as('EMP01').ref(`dailyLogs/EMP01/${DAY}/L2`).set(taskEntry)));
  test('member still pending cannot log against it', () =>
    assertFails(as('EMP02').ref(`dailyLogs/EMP02/${DAY}/L2`).set(taskEntry)));
  test('cannot log against an activity that does not exist', () =>
    assertFails(as('EMP01').ref(`dailyLogs/EMP01/${DAY}/L2`).set({ ...taskEntry, actId: 'NOPE' })));
  test('task entry needs an activity', () =>
    assertFails(as('EMP01').ref(`dailyLogs/EMP01/${DAY}/L2`).set({ taskId: 'T1', minutes: 5, at: 2 })));
  test('anyone active can write a general entry with a tag', () =>
    assertSucceeds(as('EMP02').ref(`dailyLogs/EMP02/${DAY}/G1`).set(general)));
  test('general entry needs a tag', () =>
    assertFails(as('EMP01').ref(`dailyLogs/EMP01/${DAY}/G1`).set({ minutes: 10, at: 2 })));
  test('general entry cannot carry a progress %', () =>
    assertFails(as('EMP01').ref(`dailyLogs/EMP01/${DAY}/G1`).set({ ...general, pct: 50 })));
  test('tag must be achievement or other', () =>
    assertFails(as('EMP01').ref(`dailyLogs/EMP01/${DAY}/G1`).set({ ...general, tag: 'misc' })));
  test('minutes above a full day are rejected', () =>
    assertFails(as('EMP01').ref(`dailyLogs/EMP01/${DAY}/G1`).set({ ...general, minutes: 2000 })));
  test('unknown fields are rejected', () =>
    assertFails(as('EMP01').ref(`dailyLogs/EMP01/${DAY}/G1`).set({ ...general, hacked: true })));
  test('date key must be YYYY-MM-DD', () =>
    assertFails(as('EMP01').ref('dailyLogs/EMP01/15-12-2026/G1').set(general)));
  test('cannot write into someone else\'s log', () =>
    assertFails(as('EMP01').ref(`dailyLogs/EMP02/${DAY}/G1`).set(general)));
  test('manager cannot write a report\'s log', () =>
    assertFails(as('FLA01').ref(`dailyLogs/EMP01/${DAY}/G1`).set(general)));
  test('Centre Head cannot change or delete anyone\'s log', async () => {
    await assertFails(as('CH01').ref(`dailyLogs/EMP01/${DAY}/L1/note`).set('changed'));
    await assertFails(as('CH01').ref(`dailyLogs/EMP01/${DAY}/L1`).remove());
  });
  test('admin cannot change or delete anyone\'s log', async () => {
    await assertFails(as('ADM01').ref(`dailyLogs/EMP01/${DAY}/L1/note`).set('changed'));
    await assertFails(as('ADM01').ref(`dailyLogs/EMP01/${DAY}/L1`).remove());
  });
  test('inactive employee cannot log', () =>
    assertFails(as('EMP04').ref(`dailyLogs/EMP04/${DAY}/G1`).set(general)));
  test('deleted employee (no record) cannot log', () =>
    assertFails(as('GONE1').ref(`dailyLogs/GONE1/${DAY}/G1`).set(general)));
  test('owner can delete own entry', () =>
    assertSucceeds(as('EMP01').ref(`dailyLogs/EMP01/${DAY}/L1`).remove()));
  test('after leaving the task, own entry note and minutes stay editable', async () => {
    await asAdminRaw((db) => db.ref('tasks/T1/members/EMP01/state').set('denied'));
    await assertSucceeds(as('EMP01').ref(`dailyLogs/EMP01/${DAY}/L1`).update({ note: 'fixed', minutes: 45, editedAt: 3 }));
  });
  test('cannot move an entry to a task you have not accepted', () =>
    assertFails(as('EMP01').ref(`dailyLogs/EMP01/${DAY}/L1`).update({ taskId: 'T2', actId: 'B1' })));
});

describe('dailyLogs: reading', () => {
  const path = 'dailyLogs/EMP01';
  test('owner', () => assertSucceeds(as('EMP01').ref(path).get()));
  test('direct manager', () => assertSucceeds(as('FLA01').ref(path).get()));
  test('Centre Head with view all', () => assertSucceeds(as('CH01').ref(path).get()));
  test('admin', () => assertSucceeds(as('ADM01').ref(path).get()));
  test('not a colleague', () => assertFails(as('EMP02').ref(path).get()));
  test('not an unrelated manager', () => assertFails(as('OUT01').ref(path).get()));
  test('not signed out', () => assertFails(anon().ref(path).get()));
  test('Centre Head loses access when view all is switched off', async () => {
    await asAdminRaw((db) => db.ref('employees/CH01/viewAll').set(false));
    await assertFails(as('CH01').ref(path).get());
  });
  test('inactive manager loses access', async () => {
    await asAdminRaw((db) => db.ref('employees/FLA01/active').set(false));
    await assertFails(as('FLA01').ref(path).get());
  });
});

/* -------------------------- /plans and /wrapups --------------------------- */
describe('plans and wrapups are private', () => {
  for (const node of ['plans', 'wrapups']) {
    const path = node === 'plans' ? 'plans/EMP01' : `wrapups/EMP01/${MON}`;
    test(`${node}: owner can write and read`, async () => {
      await assertSucceeds(as('EMP01').ref(path).set({ order: ['T1_A1'] }));
      await assertSucceeds(as('EMP01').ref(path).get());
    });
    test(`${node}: manager, Centre Head and admin cannot read`, async () => {
      await assertFails(as('FLA01').ref(path).get());
      await assertFails(as('CH01').ref(path).get());
      await assertFails(as('ADM01').ref(path).get());
    });
    test(`${node}: others cannot write`, () =>
      assertFails(as('EMP02').ref(path).set({ order: [] })));
  }
});

/* -------------------------------- /reports -------------------------------- */
const R = `reports/EMP01/${MON}`;
const submit = (uid, vid, at = 5) => as(uid).ref(R).update({
  [`versions/${vid}`]: { json: '{"rows":[]}', at }, current: vid, status: 'submitted', submittedAt: at
});
const review = (uid, status, remark) => as(uid).ref(R).update({
  status, review: { by: uid, at: 6, ...(remark ? { remark } : {}) }
});

describe('reports: submit and review', () => {
  test('employee submits a report', () => assertSucceeds(submit('EMP01', 'v1')));
  test('submitted status needs a version', () =>
    assertFails(as('EMP01').ref(`${R}/status`).set('submitted')));
  test('cannot submit for someone else', () => assertFails(submit('EMP02', 'v1')));
  test('manager, Centre Head and admin can read it; colleague cannot', async () => {
    await assertSucceeds(submit('EMP01', 'v1'));
    await assertSucceeds(as('FLA01').ref(R).get());
    await assertSucceeds(as('CH01').ref(R).get());
    await assertSucceeds(as('ADM01').ref(R).get());
    await assertFails(as('EMP02').ref(R).get());
    await assertFails(as('OUT01').ref(R).get());
  });
  test('nothing to review before submission', () => assertFails(review('FLA01', 'approved')));
  test('employee cannot approve own report or write a review', async () => {
    await assertSucceeds(submit('EMP01', 'v1'));
    await assertFails(as('EMP01').ref(`${R}/status`).set('approved'));
    await assertFails(review('EMP01', 'returned', 'self'));
  });
  test('manager sends back with a remark, employee resubmits, Centre Head approves', async () => {
    await assertSucceeds(submit('EMP01', 'v1'));
    await assertSucceeds(review('FLA01', 'returned', 'Please add the dates'));
    await assertSucceeds(submit('EMP01', 'v2', 7));
    await assertSucceeds(review('CH01', 'approved'));
  });
  test('employee can resubmit while still under review', async () => {
    await assertSucceeds(submit('EMP01', 'v1'));
    await assertSucceeds(submit('EMP01', 'v2', 7));
  });
  test('approved report is locked for the employee', async () => {
    await assertSucceeds(submit('EMP01', 'v1'));
    await assertSucceeds(review('FLA01', 'approved'));
    await assertFails(submit('EMP01', 'v2', 7));
    await assertFails(as('EMP01').ref(`${R}/status`).set('submitted'));
    await assertFails(as('EMP01').ref(`${R}/current`).set('v1'));
    await assertFails(as('EMP01').ref(`${R}/versions/v9`).set({ json: '{}', at: 9 }));
  });
  test('reviewer can reopen an approved report with a remark', async () => {
    await assertSucceeds(submit('EMP01', 'v1'));
    await assertSucceeds(review('FLA01', 'approved'));
    await assertSucceeds(review('CH01', 'returned', 'Reopened: wrong week'));
    await assertSucceeds(submit('EMP01', 'v2', 7));
  });
  test('submitted versions cannot be overwritten or deleted', async () => {
    await assertSucceeds(submit('EMP01', 'v1'));
    await assertFails(as('EMP01').ref(`${R}/versions/v1`).set({ json: '{"x":1}', at: 9 }));
    await assertFails(as('EMP01').ref(`${R}/versions/v1`).remove());
    await assertFails(as('EMP01').ref(R).remove());
  });
  test('a review must be signed by the reviewer', async () => {
    await assertSucceeds(submit('EMP01', 'v1'));
    await assertFails(as('FLA01').ref(R).update({ status: 'approved', review: { by: 'CH01', at: 6 } }));
  });
  test('unrelated manager cannot review', async () => {
    await assertSucceeds(submit('EMP01', 'v1'));
    await assertFails(review('OUT01', 'approved'));
  });
  test('admin can review', async () => {
    await assertSucceeds(submit('EMP01', 'v1'));
    await assertSucceeds(review('ADM01', 'approved'));
  });
  test('Centre Head cannot approve their own report', async () => {
    const own = `reports/CH01/${MON}`;
    await assertSucceeds(as('CH01').ref(own).update({ 'versions/v1': { json: '{}', at: 5 }, current: 'v1', status: 'submitted', submittedAt: 5 }));
    await assertFails(as('CH01').ref(own).update({ status: 'approved', review: { by: 'CH01', at: 6 } }));
  });
  test('unknown fields are rejected', () =>
    assertFails(as('EMP01').ref(`${R}/extra`).set('x')));
});

/* ------------------------ existing nodes: new fields ----------------------- */
describe('employees: view all permission', () => {
  test('employee cannot give themselves view all', () =>
    assertFails(as('EMP01').ref('employees/EMP01/viewAll').set(true)));
  test('admin can switch it on', () =>
    assertSucceeds(as('ADM01').ref('employees/EMP03/viewAll').set(true)));
  test('must be true or false', () =>
    assertFails(as('ADM01').ref('employees/EMP03/viewAll').set('yes')));
});

describe('activities: objective, due date and dependencies', () => {
  const A = 'tasks/T1/activities/A1';
  test('task creator sets objective and due date', async () => {
    await assertSucceeds(as('FLA01').ref(`${A}/objective`).set('Collect 10 hours of audio'));
    await assertSucceeds(as('FLA01').ref(`${A}/due`).set(1767225600000));
  });
  test('accepted member cannot change objective or due date', async () => {
    await assertFails(as('EMP01').ref(`${A}/objective`).set('mine now'));
    await assertFails(as('EMP01').ref(`${A}/due`).set(1));
  });
  test('accepted member can edit dependencies', () =>
    assertSucceeds(as('EMP01').ref(`${A}/deps`).set('Waiting on GPU access')));
  test('pending member cannot edit dependencies', () =>
    assertFails(as('EMP02').ref(`${A}/deps`).set('x')));
});

describe('updates: corrections', () => {
  const row = (extra) => ({ actId: 'A1', empId: 'EMP01', from: 40, to: 30, delta: -10, at: 3, ...extra });
  test('correcting your own earlier move', () =>
    assertSucceeds(as('EMP01').ref('updates/T1/C1').set(row({ corrects: 'U1' }))));
  test('cannot correct someone else\'s move', () =>
    assertFails(as('EMP01').ref('updates/T1/C1').set(row({ corrects: 'U2' }))));
  test('a correction must lower progress', () =>
    assertFails(as('EMP01').ref('updates/T1/C1').set(row({ corrects: 'U1', from: 30, to: 40, delta: 10 }))));
  test('cannot point at a row that does not exist', () =>
    assertFails(as('EMP01').ref('updates/T1/C1').set(row({ corrects: 'NOPE' }))));
});

/* -------------------- existing behaviour stays the same -------------------- */
describe('existing rules are unchanged', () => {
  test('accepted member moves progress', () =>
    assertSucceeds(as('EMP01').ref('tasks/T1/activities/A1/progress').set(50)));
  test('pending member cannot move progress', () =>
    assertFails(as('EMP02').ref('tasks/T1/activities/A1/progress').set(50)));
  test('PINs stay unreadable, even to admins', () =>
    assertFails(as('ADM01').ref('pins').get()));
});
