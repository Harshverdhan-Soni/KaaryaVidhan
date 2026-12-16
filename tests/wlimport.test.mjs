// Importing a Work Log export (src/lib/wlImport.js). Pure logic, no emulator.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseExport, suggest, buildImport, sim, wlKey, FORMAT } from '../src/lib/wlImport.js';

const me = { empId: 'EMP01', name: 'Test One', department: 'CINE', role: 'employee' };
const NOW = new Date(2026, 11, 16, 10).getTime();
const tasks = {
  T1: { title: 'Speech pipeline for Anuvaad', createdBy: 'FLA01', members: { EMP01: { state: 'accepted' } },
        activities: { A1: { title: 'Collect speech data', progress: 40 }, A2: { title: 'Train ASR model', progress: 0 } } },
  T2: { title: 'Speech pipeline (not mine)', createdBy: 'FLA01', members: { EMP02: { state: 'accepted' } }, activities: {} },
  T3: { title: 'Own notes task', createdBy: 'EMP01', members: { EMP01: { state: 'accepted' } }, activities: { X: { title: 'Something', progress: 10 } } }
};
const state = {
  projects: [
    { id: 'p1', name: 'Anuvaad speech pipeline', group: 'Other', activities: [
      { id: 'a1', name: 'Collect data (speech)', pct: 70, focus: true, urgent: true, urgentAt: 5, due: '2027-01-08', dueHistory: [{ from: '2027-01-01', to: '2027-01-08', at: 99 }], deps: 'GPU' },
      { id: 'a2', name: 'Write the paper', pct: 20 }] },
    { id: 'p2', name: 'GraphRAG research', designation: 'PhD', activities: [
      { id: 'b1', name: 'Literature review', pct: 100 }, { id: 'b2', name: 'Prototype', pct: 30, due: '2027-03-31' }] },
    { id: 'p3', name: 'Old archived thing', active: false, activities: [{ id: 'c1', name: 'x', pct: 0 }] }
  ],
  dailyLogs: [
    { id: 'l1', date: '2026-12-01', projectId: 'p1', activityId: 'a1', pct: 50, hours: 1.5, note: 'first', starAchievement: true },
    { id: 'l2', date: '2026-12-08', projectId: 'p1', activityId: 'a1', pct: 70, hours: 2, note: 'second' },
    { id: 'l3', date: '2026-12-09', projectId: 'p2', activityId: 'b2', pct: 30, hours: 3, note: 'proto' },
    { id: 'l4', date: '2026-12-09', projectId: 'p1', activityId: 'a2', pct: 20, hours: 1, note: 'paper' }
  ],
  generalNotes: [{ id: 'n1', date: '2026-12-02', text: 'Award received', tag: 'achievement' }, { id: 'n2', date: '2026-12-03', text: '  ', tag: 'other' }],
  weekData: {
    '2026-12-07': { reportingFrom: '2026-12-07', reportingTo: '2026-12-13', deliverables: [{ deliverable: 'typed', _src: 'x' }],
      effective: { deliverables: [{ deliverable: 'Data set v1', description: 'clean', completion_date: '08 Dec 2026', junk: 'no' }] },
      risks: [], resourceRequirements: { 'Software/Licenses': { details: 'MATLAB', justification: '', priority: 'High' }, Manpower: {} },
      summary: { overall_progress: 'On Track', key_risks: '' } },
    '2026-11-30': { deliverables: [], summary: {} },
    '2026-11-23': { deliverables: [{ deliverable: 'kept in KV already' }] }
  },
  plan: { order: ['a1', 'b2'], pin: 'b2' },
  commitments: [
    { id: 'c1', activityId: 'a1', projectId: 'p1', deliverable: 'Data v2', target: '2026-12-19', forWeek: '2026-12-14', status: 'pending', carry: 0, reason: null, text: '' },
    { id: 'c2', activityId: 'zz', projectId: null, text: 'Free text item', forWeek: '2026-12-14', status: 'done' }
  ]
};
const file = (s = state) => JSON.stringify({ format: FORMAT, version: 1, email: 'x@y', state: s });

test('parseExport accepts the export and refuses anything else', () => {
  assert.equal(parseExport(file()).state.projects.length, 3);
  assert.throws(() => parseExport('nope'), /not JSON/);
  assert.throws(() => parseExport('{"a":1}'), /Export for KaaryaVidhan/);
});

test('names are compared by shared words', () => {
  assert.ok(sim('Anuvaad speech pipeline', 'Speech pipeline for Anuvaad') > 0.9);
  assert.ok(sim('GraphRAG research', 'Speech pipeline for Anuvaad') < 0.2);
});

test('suggest: alike task and activities; new own task; skip archived with no logs', () => {
  const d = suggest(state, tasks, me);
  assert.equal(d.p1.mode, 'task'); assert.equal(d.p1.taskId, 'T1');
  assert.equal(d.p1.acts.a1, 'A1');
  assert.equal(d.p1.acts.a2, 'skip', 'no alike activity, and only the creator may add one');
  assert.equal(d.p2.mode, 'new'); assert.equal(d.p2.acts.b1, 'new');
  assert.equal(d.p3.mode, 'skip');
});

test('buildImport: own task with activities, progress banked, completed one approved', () => {
  const d = suggest(state, tasks, me);
  const { structure, counts } = buildImport(state, d, { tasks, me, now: NOW, wrapMondays: new Set(['2026-11-23']) });
  const T = structure[`tasks/${wlKey('p2')}`];
  assert.equal(T.origin, 'self'); assert.equal(T.createdBy, 'EMP01'); assert.equal(T.members.EMP01.state, 'accepted');
  assert.equal(new Date(T.deadline).getFullYear(), 2027, 'deadline = latest due date');
  const b1 = T.activities[wlKey('b1')], b2 = T.activities[wlKey('b2')];
  assert.equal(b1.progress, 100); assert.ok(b1.approvedAt, 'own task at 100% is approved (C1)');
  assert.equal(b2.progress, 30); assert.equal(b2.approvedAt, undefined);
  const up = structure[`updates/${wlKey('p2')}/${wlKey('l3')}`];
  assert.deepEqual([up.from, up.to, up.at], [0, 30, new Date(2026, 11, 9, 12).getTime()], 'banked on the day it was logged');
  assert.equal(structure[`updates/${wlKey('p2')}/${wlKey('b1_end')}`].to, 100, 'unlogged progress banked at import');
  assert.equal(counts.tasks, 1); assert.equal(counts.activities, 2);
  assert.ok(!Object.keys(structure).some((k) => k.startsWith('tasks/T1')), 'a matched task keeps its own progress');
});

test('buildImport: log entries, notes, flags, plan, commitments', () => {
  const d = suggest(state, tasks, me);
  const { content, counts } = buildImport(state, d, { tasks, me, now: NOW, plan: {}, wrapMondays: new Set() });
  const l1 = content[`dailyLogs/EMP01/2026-12-01/${wlKey('l1')}`], l2 = content[`dailyLogs/EMP01/2026-12-08/${wlKey('l2')}`];
  assert.deepEqual([l1.taskId, l1.actId, l1.from, l1.pct, l1.minutes, l1.star, l1.src, l1.srcId], ['T1', 'A1', 0, 50, 90, true, 'worklog', 'l1']);
  assert.equal(l2.from, 50); assert.equal(l2.pct, 70);
  assert.equal(content[`dailyLogs/EMP01/2026-12-09/${wlKey('l4')}`], undefined, 'skipped activity: its log is left out');
  assert.equal(counts.skippedLogs, 1);
  assert.equal(content[`dailyLogs/EMP01/2026-12-02/${wlKey('n1')}`].tag, 'achievement');
  assert.equal(counts.notes, 1, 'empty note dropped');
  assert.equal(content['plans/EMP01/flags/T1~A1/urgent'], true);
  assert.equal(content['plans/EMP01/flags/T1~A1/due'], '2027-01-08');
  assert.deepEqual(content['plans/EMP01/flags/T1~A1/dueHistory/99'], { from: '2027-01-01', to: '2027-01-08' });
  assert.equal(content['tasks/T1/activities/A1/deps'], 'GPU');
  assert.deepEqual(content['plans/EMP01/order'], ['T1~A1', `${wlKey('p2')}~${wlKey('b2')}`]);
  assert.equal(content['plans/EMP01/pin'], `${wlKey('p2')}~${wlKey('b2')}`);
  const c1 = content['plans/EMP01/commitments/c1'], c2 = content['plans/EMP01/commitments/c2'];
  assert.equal(c1.taskId, 'T1'); assert.equal(c1.actId, 'A1'); assert.equal(c1.text, undefined); assert.equal(c1.reason, undefined);
  assert.equal(c2.text, 'Free text item'); assert.equal(c2.status, 'done');
});

test('buildImport: your own KaaryaVidhan order and NOW are kept', () => {
  const d = suggest(state, tasks, me);
  const { content } = buildImport(state, d, { tasks, me, now: NOW, plan: { order: ['T1~A2'], pin: 'T1~A2' } });
  assert.equal(content['plans/EMP01/order'], undefined);
  assert.equal(content['plans/EMP01/pin'], undefined);
});

test('buildImport: wrap-ups as shown, only for weeks without a KaaryaVidhan one, and marked imported', () => {
  const d = suggest(state, tasks, me);
  const { content, counts } = buildImport(state, d, { tasks, me, now: NOW, wrapMondays: new Set(['2026-11-23']) });
  const w = content['wrapups/EMP01/2026-12-07'];
  assert.equal(w.imported, true);
  assert.deepEqual(w.sections.deliverables, [{ deliverable: 'Data set v1', description: 'clean', completion_date: '08 Dec 2026' }]);
  assert.deepEqual(w.resources, { 'Software-Licenses': { details: 'MATLAB', priority: 'High' } });
  assert.deepEqual(w.summary, { overall_progress: 'On Track' });
  assert.equal(w.from, undefined);
  assert.equal(content['wrapups/EMP01/2026-11-30'], undefined, 'empty week left out');
  assert.equal(content['wrapups/EMP01/2026-11-23'], undefined, 'never overwrites a KaaryaVidhan wrap-up');
  assert.equal(counts.weeks, 1);
});

test('re-import: existing own task gets only missing activities, no repeated /updates rows', () => {
  const d = suggest(state, tasks, me);
  const first = buildImport(state, d, { tasks, me, now: NOW });
  const T = first.structure[`tasks/${wlKey('p2')}`];
  delete T.activities[wlKey('b2')];                       // as if b2 were new in the Work Log since
  const tasks2 = { ...tasks, [wlKey('p2')]: T };
  const again = buildImport(state, d, { tasks: tasks2, me, now: NOW });
  assert.equal(again.structure[`tasks/${wlKey('p2')}`], undefined);
  assert.ok(again.structure[`tasks/${wlKey('p2')}/activities/${wlKey('b2')}`]);
  assert.ok(!Object.keys(again.structure).some((k) => k.includes('b1')), 'b1 already there: nothing for it again');
  assert.equal(again.counts.tasks, 0); assert.equal(again.counts.activities, 1);
  assert.deepEqual(Object.keys(again.content).filter((k) => k.includes('dailyLogs')).sort(), Object.keys(first.content).filter((k) => k.includes('dailyLogs')).sort(), 'same keys: updates, never duplicates');
});

test('new activity in someone else\'s task needs their permission', () => {
  const d = { p1: { mode: 'task', taskId: 'T1', acts: { a1: 'A1', a2: 'new' } } };
  const r = buildImport(state, d, { tasks, me, now: NOW });
  assert.match(r.problems[0], /only the task's creator/);
  const ok = buildImport(state, d, { tasks: { ...tasks, T1: { ...tasks.T1, allowMemberActivities: true } }, me, now: NOW });
  assert.equal(ok.structure[`tasks/T1/activities/${wlKey('a2')}`].progress, 20);
  assert.equal(ok.structure[`tasks/T1/activities/${wlKey('a2')}`].approvedAt, undefined, 'not your task: no auto-approval');
  assert.equal(ok.content[`dailyLogs/EMP01/2026-12-09/${wlKey('l4')}`].updId, wlKey('l4'), 'the entry points at its banked step');
});
