/**
 * Unit tests for the pure logic behind the Daily Log (no emulator needed):
 *   npm run test:logic
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays, mondayOf, isWorkDay, fmtMins, dayMinutes, meter, latestStandingMove, deleteEffect, entryError
} from '../src/lib/daylog.js';
import { contributions, autoApproves } from '../src/lib/progress.js';

describe('dates', () => {
  test('Monday of any day in the week', () => {
    assert.equal(mondayOf('2026-12-15'), '2026-12-14');   // Tuesday
    assert.equal(mondayOf('2026-12-14'), '2026-12-14');   // Monday
    assert.equal(mondayOf('2026-12-20'), '2026-12-14');   // Sunday
  });
  test('adding days crosses months and years', () => {
    assert.equal(addDays('2026-12-31', 1), '2027-01-01');
    assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  });
  test('working days are Monday to Friday', () => {
    assert.equal(isWorkDay('2026-12-18'), true);
    assert.equal(isWorkDay('2026-12-19'), false);
  });
});

describe('8-hour meter', () => {
  const day = { a: { minutes: 300 }, b: { minutes: 200 }, c: { note: 'no minutes' } };
  test('sums minutes, ignoring entries without any', () => assert.equal(dayMinutes(day), 500));
  test('levels on a working day', () => {
    assert.equal(meter(480, '2026-12-15').level, 'ok');
    assert.equal(meter(240, '2026-12-15').level, 'mid');
    assert.equal(meter(100, '2026-12-15').level, 'low');
    assert.equal(meter(100, '2026-12-15').message, '6 h 20 m to go');
  });
  test('weekends have no target', () => {
    const m = meter(60, '2026-12-19');
    assert.equal(m.level, 'off');
    assert.equal(m.work, false);
  });
  test('fill never passes 100', () => assert.equal(meter(900, '2026-12-15').fill, 100));
  test('formatting', () => {
    assert.equal(fmtMins(135), '2 h 15 m');
    assert.equal(fmtMins(45), '45 m');
    assert.equal(fmtMins(120), '2 h');
  });
});

describe('C3: what deleting an entry does', () => {
  const task = (progress, state = 'accepted') => ({
    activities: { A1: { progress } }, members: { EMP01: { state } }
  });
  const updates = {
    U1: { actId: 'A1', empId: 'EMP02', from: 20, to: 40, delta: 20, at: 1 },
    U2: { actId: 'A1', empId: 'EMP01', from: 40, to: 60, delta: 20, at: 2 }
  };
  const entry = { taskId: 'T1', actId: 'A1', from: 40, pct: 60, updId: 'U2' };

  test('latest move on the activity: revert', () =>
    assert.equal(deleteEffect(entry, { task: task(60), updates, myState: 'accepted' }), 'revert'));
  test('someone moved it since: log only', () => {
    const later = { ...updates, U3: { actId: 'A1', empId: 'EMP02', from: 60, to: 80, delta: 20, at: 3 } };
    assert.equal(deleteEffect(entry, { task: task(80), updates: later, myState: 'accepted' }), 'logOnly');
  });
  test('no longer on the task: log only', () =>
    assert.equal(deleteEffect(entry, { task: task(60), updates, myState: 'denied' }), 'logOnly'));
  test('entry that moved nothing: log only', () =>
    assert.equal(deleteEffect({ ...entry, updId: undefined }, { task: task(60), updates, myState: 'accepted' }), 'logOnly'));
  test('a move on another activity does not count as "since"', () => {
    const other = { ...updates, U3: { actId: 'A2', empId: 'EMP02', from: 0, to: 10, delta: 10, at: 3 } };
    assert.equal(deleteEffect(entry, { task: task(60), updates: other, myState: 'accepted' }), 'revert');
  });
  test('after a correction, the earlier move becomes the latest standing one', () => {
    const corrected = { ...updates, C1: { actId: 'A1', empId: 'EMP01', from: 60, to: 40, delta: -20, at: 3, corrects: 'U2' } };
    assert.equal(latestStandingMove(corrected, 'A1').id, 'U1');
  });
});

describe('Pace Bar credit with corrections', () => {
  const task = { activities: { A1: { progress: 80 } } };
  test('a correction takes back the mistaken credit', () => {
    // EMP01 logs 0→80 by mistake and deletes it; EMP02 then does the real 0→80.
    const ups = {
      U1: { actId: 'A1', empId: 'EMP01', delta: 80, at: 1 },
      C1: { actId: 'A1', empId: 'EMP01', delta: -80, at: 2, corrects: 'U1' },
      U2: { actId: 'A1', empId: 'EMP02', delta: 80, at: 3 }
    };
    const parts = contributions(ups, task);
    assert.equal(parts.length, 1);
    assert.equal(parts[0].empId, 'EMP02');
    assert.equal(parts[0].share, 1);
  });
  test('an ordinary pull-back still neither earns nor loses credit', () => {
    const ups = {
      U1: { actId: 'A1', empId: 'EMP01', delta: 50, at: 1 },
      U2: { actId: 'A1', empId: 'EMP01', delta: -10, at: 2 },
      U3: { actId: 'A1', empId: 'EMP02', delta: 50, at: 3 }
    };
    const parts = contributions(ups, task);
    assert.deepEqual(parts.map((p) => [p.empId, p.share]), [['EMP01', 0.5], ['EMP02', 0.5]]);
  });
  test('a partial correction keeps the rest of the credit', () => {
    const ups = {
      U1: { actId: 'A1', empId: 'EMP01', delta: 60, at: 1 },
      C1: { actId: 'A1', empId: 'EMP01', delta: -20, at: 2, corrects: 'U1' },
      U2: { actId: 'A1', empId: 'EMP02', delta: 40, at: 3 }
    };
    const parts = contributions(ups, task);
    assert.deepEqual(parts.map((p) => [p.empId, p.amount]), [['EMP01', 40], ['EMP02', 40]]);
  });
  test('missing ledger is fine', () => assert.deepEqual(contributions(null, task), []));
});

describe('C1: who gets 100% approved straight away', () => {
  const task = { createdBy: 'FLA01' };
  test('the task creator at 100%', () => assert.equal(autoApproves(task, { empId: 'FLA01' }, 100), true));
  test('anyone else at 100%', () => assert.equal(autoApproves(task, { empId: 'EMP01' }, 100), false));
  test('the creator below 100%', () => assert.equal(autoApproves(task, { empId: 'FLA01' }, 95), false));
});

describe('entry validation', () => {
  test('general entry needs a tag and a note', () => {
    assert.ok(entryError({ general: true, tag: 'other', minutes: 30, note: '' }));
    assert.equal(entryError({ general: true, tag: 'other', minutes: 30, note: 'Meeting' }), '');
  });
  test('task entry needs something to record', () => {
    assert.ok(entryError({ taskId: 'T1', actId: 'A1', minutes: 0, note: '', pct: 40, from: 40 }));
    assert.equal(entryError({ taskId: 'T1', actId: 'A1', minutes: 30, note: '', pct: 40, from: 40 }), '');
  });
  test('minutes stay within a day', () =>
    assert.ok(entryError({ taskId: 'T1', actId: 'A1', minutes: 1500, pct: 40, from: 40 })));
});
