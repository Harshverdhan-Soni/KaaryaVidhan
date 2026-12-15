// Pulse's KaaryaVidhan adapter (pulse/kaarya.js) against KaaryaVidhan's local emulators. Never touches live data.
//
// Needs, in the KaaryaVidhan folder:  npm run emulators   (then, once:  npm run seed:emulator)
// Run:  node --test pulse/tests/kaarya-adapter.test.js
// Test people (emulator seed only): EMP01 accepted on task T1 (created by FLA01), PIN 1111.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createKaarya } = require('../kaarya.js');

process.env.PULSE_KV_TEST = '1';
const DB = 'http://127.0.0.1:9000', NS = 'demo-kaarya';
const owner = (path, opts = {}) => fetch(`${DB}/${path}.json?ns=${NS}`, { ...opts, headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' } }).then((r) => r.json());

function client() {
  let cfg = {};
  return createKaarya({ getCfg: () => cfg, setCfg: (p) => { cfg = { ...cfg, ...p }; }, fetchImpl: (u, o) => fetch(u, o), crypt: { enc: (s) => 'e:' + s, dec: (s) => (s ? s.slice(2) : null) } });
}
const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
let n = 0; const opId = () => `op${Date.now()}${n++}`;
const run = (kv, ...ops) => kv.apply(ops.map((o) => ({ opId: opId(), ...o })));
const act = (state, id) => state.projects.flatMap((p) => p.activities).find((a) => a.id === id);

const kv = client();
const RUN = Date.now().toString(36);

test.before(async () => {
  // a fresh starting point for the activities this test moves
  await owner('tasks/T1/activities/A2', { method: 'PATCH', body: JSON.stringify({ progress: 0, approvedAt: null, approvedBy: null }) });
  await owner('tasks/T1', { method: 'PATCH', body: JSON.stringify({ allowMemberActivities: null }) });
});

test('wrong PIN is refused, the right one signs in', async () => {
  await assert.rejects(kv.signIn('EMP01', '9999'), (e) => e.kind === 'login' && /PIN/.test(e.message));
  await assert.rejects(kv.signIn('NOPE99', '1111'), (e) => e.kind === 'login');
  const r = await kv.signIn('EMP01', '1111');
  assert.equal(r.uid, 'EMP01');
  assert.equal(kv.status().connected, true);
});

test('reads your accepted tasks as projects, with activities and plan', async () => {
  const { state, updateTime } = await kv.fetchDoc();
  assert.ok(updateTime);
  const p = state.projects.find((x) => x.id === 'T1');
  assert.ok(p, 'T1 is shown');
  assert.deepEqual(p.activities.map((a) => a.id).slice(0, 2), ['T1~A1', 'T1~A2']);
  assert.equal(act(state, 'T1~A2').status, 'Not Started');
  const again = await kv.fetchDoc();
  assert.equal(again.updateTime, updateTime, 'nothing changed, same fingerprint');
});

test('a log moves progress, banks it in /updates and lands in the daily log', async () => {
  const id = `log_${RUN}a`, t0 = Date.now();
  const r = await run(kv, { t: 'editActivity', projectId: 'T1', activityId: 'T1~A2', patch: { pct: 30, status: 'In Progress' } },
                          { t: 'log', id, projectId: 'T1', activityId: 'T1~A2', date: today, pct: 30, status: 'In Progress', note: 'Pulse test', hours: 0.5, star: true });
  assert.equal(r.skipped.length, 0);
  assert.equal(act(r.state, 'T1~A2').pct, 30);
  const e = await owner(`dailyLogs/EMP01/${today}/${id}`);
  assert.equal(e.minutes, 30); assert.equal(e.from, 0); assert.equal(e.pct, 30); assert.equal(e.star, true); assert.ok(e.updId);
  const mine = async () => Object.values(await owner('updates/T1')).filter((u) => u.actId === 'A2' && u.at >= t0);
  assert.equal((await mine()).length, 1, 'moved once, not twice');
  const l = r.state.dailyLogs.find((x) => x.id === id);
  assert.equal(l.activityId, 'T1~A2'); assert.equal(l.hours, 0.5);
  // repeating the same op (a retry) changes nothing
  await run(kv, { t: 'log', id, projectId: 'T1', activityId: 'T1~A2', date: today, pct: 30, hours: 0.5 });
  assert.equal((await mine()).length, 1);
});

test('editing the latest entry corrects its move; deleting it reverts', async () => {
  const id = `log_${RUN}a`;
  let r = await run(kv, { t: 'editLog', id, pct: 45, status: 'In Progress', hours: 1, note: 'edited', star: false });
  assert.equal(r.skipped.length, 0, JSON.stringify(r.skipped));
  assert.equal(act(r.state, 'T1~A2').pct, 45);
  const e = await owner(`dailyLogs/EMP01/${today}/${id}`);
  assert.equal(e.pct, 45); assert.equal(e.minutes, 60); assert.equal(e.note, 'edited');
  r = await run(kv, { t: 'delLog', id });
  assert.equal(act(r.state, 'T1~A2').pct, 0, 'back to where the entry started');
  assert.equal(await owner(`dailyLogs/EMP01/${today}/${id}`), null);
});

test('a log never lowers progress', async () => {
  await run(kv, { t: 'log', id: `log_${RUN}b`, activityId: 'T1~A2', date: today, pct: 20, hours: 0 });
  const r = await run(kv, { t: 'log', id: `log_${RUN}c`, activityId: 'T1~A2', date: today, pct: 10, hours: 0.25 });
  assert.equal(act(r.state, 'T1~A2').pct, 20);
  assert.equal((await owner(`dailyLogs/EMP01/${today}/log_${RUN}c`)).pct, 20);
});

test('NOW pin, order, active and urgent go to your plan', async () => {
  await owner('plans/EMP01/flags/T1~A1', { method: 'PATCH', body: JSON.stringify({ urgent: null, urgentAt: null }) });
  const r = await run(kv, { t: 'plan', order: ['T1~A2', 'T1~A1'], pin: 'T1~A2', at: Date.now() },
                          { t: 'editActivity', activityId: 'T1~A1', patch: { urgent: true, urgentAt: 123, focus: true } });
  const plan = await owner('plans/EMP01');
  assert.deepEqual(plan.order, ['T1~A2', 'T1~A1']);
  assert.equal(plan.pin, 'T1~A2');
  assert.equal(plan.flags['T1~A1'].urgent, true);
  assert.equal(r.state.plan.pin, 'T1~A2');
  assert.equal(act(r.state, 'T1~A1').urgent, true);
  assert.equal(act(r.state, 'T1~A1').urgentAt, 123);
});

test('your own due date and its slips; waiting-on text', async () => {
  await owner('plans/EMP01/flags/T1~A2', { method: 'PATCH', body: JSON.stringify({ due: null, dueHistory: null }) });
  await run(kv, { t: 'editActivity', activityId: 'T1~A2', patch: { due: '2027-01-08', deps: 'GPU from IT' } });
  const r = await run(kv, { t: 'editActivity', activityId: 'T1~A2', patch: { due: '2027-01-15' } });
  const a = act(r.state, 'T1~A2');
  assert.equal(a.due, '2027-01-15');
  assert.equal(a.dueHistory.length, 1); assert.equal(a.dueHistory[0].from, '2027-01-08');
  assert.equal(a.deps, 'GPU from IT');
});

test('commitments round-trip, and delete', async () => {
  const id = `c${RUN}`;
  const item = { id, activityId: 'T1~A2', projectId: 'T1', text: '', deliverable: 'Model v1', target: '2027-01-08', deps: '', forWeek: '2027-01-04', madeWeek: '2026-12-14', madeAt: 1, status: 'pending', reason: null, note: '', carry: 0, origin: null, carriedFrom: null, resolvedAt: null, touchedAt: null, autoClosed: null };
  let r = await run(kv, { t: 'putCommit', item });
  const kvC = await owner(`plans/EMP01/commitments/${id}`);
  assert.equal(kvC.taskId, 'T1'); assert.equal(kvC.actId, 'A2'); assert.equal(kvC.status, 'pending'); assert.equal(kvC.text, undefined);
  const back = r.state.commitments.find((c) => c.id === id);
  assert.equal(back.activityId, 'T1~A2'); assert.equal(back.deliverable, 'Model v1'); assert.equal(back.reason, null);
  r = await run(kv, { t: 'delCommit', id });
  assert.ok(!r.state.commitments.some((c) => c.id === id));
});

test('a project made in Pulse becomes your self task; its activity and log work', async () => {
  const pid = `proj_${RUN}`, aid = `act_${RUN}`;
  const r = await run(kv, { t: 'addProject', id: pid, name: 'Pulse made project', designation: 'Developer', group: 'Other' },
                          { t: 'addActivity', projectId: pid, id: aid, name: 'First step', objective: 'Try it', status: 'Not Started', pct: 0 },
                          { t: 'log', id: `log_${RUN}d`, projectId: pid, activityId: aid, date: today, pct: 100, hours: 1, note: 'done' });
  assert.equal(r.skipped.length, 0, JSON.stringify(r.skipped));
  const t = await owner(`tasks/${pid}`);
  assert.equal(t.origin, 'self'); assert.equal(t.createdBy, 'EMP01'); assert.equal(t.members.EMP01.state, 'accepted');
  assert.equal(t.activities[aid].progress, 100);
  assert.ok(t.activities[aid].approvedAt, 'own task at 100% is approved at once (C1)');
  assert.equal(t.status, 'completed');
  const a = act(r.state, aid);
  assert.equal(a.status, 'Completed');
});

test('what the rules refuse is skipped with a reason, not stuck in the queue', async () => {
  const r = await run(kv, { t: 'addActivity', projectId: 'T1', id: `act_${RUN}x`, name: 'Not allowed here' },
                          { t: 'plan', order: ['T1~A1'], pin: null });
  assert.equal(r.applied.length, 2);
  assert.equal(r.skipped.length, 1);
  assert.match(r.skipped[0].why, /Only the person who assigned/);
  assert.equal(await owner(`tasks/T1/activities/act_${RUN}x`), null);
});

test('sign out forgets the session', () => {
  kv.signOut();
  assert.equal(kv.status().connected, false);
});
