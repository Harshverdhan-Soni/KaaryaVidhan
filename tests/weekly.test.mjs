/**
 * Unit tests for This Week and the weekly wrap-up (no emulator needed):
 *   npm run test:logic
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  actKey, myActivities, activeList, nowThen, moved, dueInfo, dueFlagPatch, newCommit, carryOver,
  flattenLogs, projectOf, progressAt, ongoingRows, deliverableRows, targetRows, plannedRows, notesFor,
  effRows, srcKey, srcFromKey, commitCounts, touched
} from '../src/lib/weekly.js';

const TODAY = '2026-12-16';            // a Wednesday
const MON = '2026-12-14';
const tasks = {
  T1: { title: 'Speech pipeline', groupId: 'G1', description: 'Build ASR', createdBy: 'FLA01',
        members: { EMP01: { state: 'accepted' } },
        activities: { A1: { title: 'Collect data', progress: 60 }, A2: { title: 'Train model', progress: 100, approvedAt: 1 } } },
  T2: { title: 'Corpus tool', groupId: 'G1', members: { EMP01: { state: 'accepted' } },
        activities: { B1: { title: 'UI', progress: 20 } } },
  T3: { title: 'Lab move', members: { EMP01: { state: 'accepted' } }, activities: { C1: { title: 'Pack', progress: 0 } } },
  T4: { title: 'Not mine', members: { EMP02: { state: 'accepted' } }, activities: { D1: { title: 'X', progress: 0 } } }
};
const groups = { G1: { name: 'Bhashini', kind: 'project' } };

describe('the active list', () => {
  const plan = {
    flags: { [actKey('T1', 'A1')]: { focus: true }, [actKey('T2', 'B1')]: { focus: true },
             [actKey('T3', 'C1')]: { urgent: true, urgentAt: 5, focus: true }, [actKey('T1', 'A2')]: { focus: true } },
    order: [actKey('T2', 'B1'), actKey('T1', 'A1')]
  };
  const acts = myActivities(tasks, 'EMP01', plan);
  test('only my accepted tasks', () => assert.equal(acts.some((x) => x.taskId === 'T4'), false));
  const list = activeList(acts, plan, [], TODAY);
  test('urgent on top, then my order, finished ones left out', () =>
    assert.deepEqual(list.map((x) => x.key), ['T3~C1', 'T2~B1', 'T1~A1']));
  test('NOW is the first non-urgent one unless pinned', () => {
    assert.equal(nowThen(list, plan).now.key, 'T2~B1');
    const pinned = nowThen(list, { ...plan, pin: 'T1~A1' });
    assert.equal(pinned.now.key, 'T1~A1'); assert.equal(pinned.pinned, true);
  });
  test('▲▼ swaps among non-urgent rows', () => assert.deepEqual(moved(list, plan, 'T1~A1', -1), ['T1~A1', 'T2~B1']));
});

describe('due dates', () => {
  const x = (pct, flag = {}, act = {}) => ({ key: 'k', taskId: 'T', actId: 'A', task: {}, act: { title: 'a', ...act }, pct, flag });
  test('overdue', () => assert.equal(dueInfo(x(10, { due: '2026-12-10' }), [], TODAY).kind, 'over'));
  test('the assigner\'s due date wins over mine', () => {
    const d = dueInfo(x(10, { due: '2027-03-01' }, { due: new Date('2026-12-10T00:00').getTime() }), [], TODAY);
    assert.equal(d.kind, 'over'); assert.equal(d.mine, false);
  });
  test('no progress lately and due in a few days is at risk', () => assert.equal(dueInfo(x(10, { due: '2026-12-19' }), [], TODAY).kind, 'risk'));
  test('on the last two weeks\' pace it finishes late', () => {
    const logs = [{ taskId: 'T', actId: 'A', date: '2026-12-06', from: 0, pct: 10 }];
    assert.equal(dueInfo(x(20, { due: '2026-12-30' }), logs, TODAY).kind, 'risk');
  });
  test('moving a target is remembered', () => {
    assert.equal(dueFlagPatch({ due: '2026-12-18' }, '2026-12-18'), null);
    const p = dueFlagPatch({ due: '2026-12-18' }, '2026-12-25', 7);
    assert.deepEqual(p, { due: '2026-12-25', 'dueHistory/7': { from: '2026-12-18', to: '2026-12-25' } });
    assert.deepEqual(dueFlagPatch({}, '2026-12-25', 7), { due: '2026-12-25' });
  });
});

describe('commitments', () => {
  const c = { id: 'c1', ...newCommit({ taskId: 'T1', actId: 'A1', forWeek: MON }, 1) };
  test('target defaults to Friday', () => assert.equal(c.target, '2026-12-18'));
  test('done does not carry over', () => assert.equal(carryOver({ ...c, status: 'done' }, {}), null));
  test('missed carries into next week once', () => {
    const n = carryOver({ ...c, status: 'missed' }, { commitments: {} });
    assert.equal(n.forWeek, '2026-12-21'); assert.equal(n.carry, 1); assert.equal(n.carriedFrom, 'c1');
    assert.equal(carryOver({ ...c, status: 'missed' }, { commitments: { c2: n } }), null);
  });
  test('counts leave deferred out of the total', () =>
    assert.deepEqual(commitCounts([{ status: 'done' }, { status: 'deferred' }, { status: 'pending' }]),
      { total: 2, done: 1, partial: 0, missed: 0, pending: 1, deferred: 1 }));
  test('touched once logged after it was made', () => {
    assert.equal(touched({ ...c, madeAt: new Date('2026-12-14T09:00').getTime() }, []), false);
    assert.equal(touched({ ...c, madeAt: new Date('2026-12-14T09:00').getTime() }, [{ taskId: 'T1', actId: 'A1', date: '2026-12-15' }]), true);
  });
});

describe('wrap-up rows', () => {
  const logs = flattenLogs({
    '2026-12-14': { a: { taskId: 'T1', actId: 'A1', from: 40, pct: 60, minutes: 60, note: 'Batch one', at: 1 } },
    '2026-12-15': { b: { taskId: 'T1', actId: 'A2', from: 80, pct: 100, minutes: 30, note: 'Model ready', star: true, at: 2 },
                    c: { taskId: 'T3', actId: 'C1', from: 0, pct: 0, minutes: 30, at: 3 },
                    d: { tag: 'achievement', note: 'Gave a talk', minutes: 60, at: 4 },
                    e: { tag: 'other', note: 'Interview panel', minutes: 60, at: 5 } },
    '2026-12-07': { f: { taskId: 'T2', actId: 'B1', from: 0, pct: 20, minutes: 60, at: 0 } }
  });
  const ctx = { tasks, groups, updates: {}, empId: 'EMP01', from: MON, to: '2026-12-20', today: TODAY };
  test('a project group shares one row; a lone task is its own row', () => {
    assert.deepEqual(projectOf('T1', tasks.T1, groups), { key: 'g:G1', label: 'Bhashini' });
    assert.deepEqual(projectOf('T3', tasks.T3, groups), { key: 't:T3', label: 'Lab move' });
  });
  test('section 1 is one row per project, % over all my tasks in it', () => {
    const rows = ongoingRows(logs, ctx);
    assert.deepEqual(rows.map((r) => r.activity), ['Bhashini', 'Lab move']);
    assert.equal(rows[0].pct, '60%');                       // (60 + 100 + 20) / 3
    assert.equal(rows[0].remarks, 'Batch one; Model ready');
  });
  test('section 2 lists what reached 100% in the period', () => {
    const rows = deliverableRows(logs, ctx);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].deliverable, 'Bhashini'); assert.equal(rows[0].description, 'Train model');
    assert.equal(rows[0].completion_date, '2026-12-15');
  });
  test('progress at the end of a past period comes from the ledger', () => {
    const upd = { u1: { actId: 'A1', at: 10, from: 0, to: 30 }, u2: { actId: 'A1', at: 20, from: 30, to: 60 } };
    assert.equal(progressAt(upd, 'A1', 15, 60), 30);
    assert.equal(progressAt(upd, 'A1', 5, 60), 0);
    assert.equal(progressAt({}, 'A1', 5, 60), 60);
  });
  test('sections 3 and 6 come from this and next week\'s commitments', () => {
    const plan = { commitments: {
      c1: { taskId: 'T1', actId: 'A2', forWeek: MON, target: '2026-12-15', status: 'done', madeAt: 0 },
      c2: { taskId: 'T3', actId: 'C1', forWeek: MON, target: '2026-12-15', status: 'pending', madeAt: 0 },
      c3: { text: 'Plan the demo', deliverable: 'Slides', forWeek: '2026-12-21', target: '2026-12-24', status: 'pending', madeAt: 0 } } };
    const t = targetRows(plan, logs, ctx);
    assert.equal(t[0].on_schedule, 'Yes'); assert.equal(t[0].status, 'Completed');
    assert.equal(t[1].on_schedule, 'No'); assert.equal(t[1].delay, '1 day (still open)');
    const missed = targetRows({ commitments: { m: { text: 'Later', forWeek: MON, target: '2026-12-18', status: 'missed' } } }, logs, ctx);
    assert.equal(missed[0].on_schedule, 'No');
    assert.deepEqual(plannedRows(plan, ctx).map((r) => [r.activity, r.deliverable]), [['Plan the demo', 'Slides']]);
  });
  test('sections 10 and 11: general entries and ★ task entries', () => {
    const n = notesFor(logs, ctx);
    assert.deepEqual(n.achievements, ['Gave a talk', 'Train model: Model ready']);
    assert.deepEqual(n.other, ['Interview panel']);
  });
  test('an edited or removed automatic row does not come back', () => {
    const auto = [{ _src: 'del:g:G1', a: 1 }, { _src: 'del:t:T3', a: 2 }, { _src: 'x.y/z', a: 3 }];
    const rows = effRows([{ _src: 'del:g:G1', a: 9 }], auto, { [srcKey('x.y/z')]: true });
    assert.deepEqual(rows.map((r) => [r.a, !!r._auto]), [[9, false], [2, true]]);
    assert.equal(srcFromKey(srcKey('a.b$c#d[e]/f%')), 'a.b$c#d[e]/f%');
  });
});
