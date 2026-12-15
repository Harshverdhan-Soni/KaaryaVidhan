/** Unit tests for the weekly report model (npm run test:logic). */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildReport, reportProblems, applyPolish, parsePolish, polishPrompt, sameReport, fmtDate } from '../src/lib/report.js';
import { srcKey } from '../src/lib/weekly.js';

const auto = {
  ongoing: [{ _src: 'ong:g:G1', activity: 'Bhashini', objective: 'Build ASR', status: 'In Progress', pct: '60%', remarks: 'Batch one' }],
  deliverables: [{ _src: 'del:g:G1', deliverable: 'Bhashini', description: 'Train model', completion_date: '2026-12-15', outcome: 'Done' }],
  progressTargets: [], plannedNextWeek: [{ _src: 'pln:c3', activity: 'Plan the demo', deliverable: 'Slides', target_date: '2026-12-24', dependencies: '' }],
  risks: [{ _src: 'risk:t:T3', risk: 'Lab move late', probability: 'High', impact: 'x', mitigation: 'y', owner: 'Me' }],
  notes: { achievements: ['Gave a talk'], other: [] }
};
const wrap = {
  sections: { challenges: [{ issue: 'GPU queue', impact: 'Slow', root_cause: '', resolution: '', support: '' }] },
  dismissed: { risks: { [srcKey('risk:t:T3')]: true } },
  resources: { 'Software-Licenses': { details: 'IDE', priority: 'Low' } },
  summary: { overall_progress: 'On Track', key_risks: 'None' }
};
const emp = { name: 'Test One', designation: 'Project Engineer' };

describe('building the report', () => {
  const m = buildReport({ wrap, auto, emp, from: '2026-12-14', to: '2026-12-20' });
  test('header', () => { assert.equal(m.from, '14 Dec 2026'); assert.equal(m.project, 'Bhashini'); assert.equal(m.designation, 'Project Engineer'); });
  test('one row per project in section 1', () => assert.deepEqual(m.ongoing, [['Bhashini', 'Build ASR', 'In Progress', '60%', 'Batch one']]));
  test('automatic and own rows, dates written out, removed rows left out', () => {
    assert.deepEqual(m.deliverables, [['Bhashini', 'Train model', '15 Dec 2026', 'Done']]);
    assert.deepEqual(m.challenges, [['GPU queue', 'Slow', '', '', '']]);
    assert.deepEqual(m.planned[0], ['Plan the demo', 'Slides', '24 Dec 2026', '']);
    assert.deepEqual(m.risks, []);
  });
  test('resources by category', () => assert.deepEqual(m.resources['Software/Licenses'], { details: 'IDE', justification: '', priority: 'Low' }));
  test('summary and overall', () => { assert.equal(m.overall, 'On Track'); assert.equal(m.summary.key_risks, 'None'); });
  test('ready to submit', () => assert.deepEqual(reportProblems(m), []));
  test('needs overall progress and something logged', () => {
    assert.equal(reportProblems({ ...m, overall: '' }).length, 1);
    assert.equal(reportProblems({ ...m, ongoing: [] }).length, 1);
  });
  test('the prompt carries only the report and the notes', () => {
    const p = polishPrompt(m, { Bhashini: [{ date: '2026-12-14', note: 'collected', pct: 60 }] });
    assert.match(p, /"project":"Bhashini"/); assert.match(p, /collected/);
  });
});

describe('Gemini polish', () => {
  const m = buildReport({ wrap, auto, emp, from: '2026-12-14', to: '2026-12-20' });
  const out = parsePolish('```json\n{"remarks":[{"i":1,"text":"Collected the first batch."}],"key_achievements":[{"label":"Bhashini","text":"Model trained"}],"major_deliverables":"Model trained.","focus_next_week":"Demo."}\n```');
  const p = applyPolish({ ...m, summary: { ...m.summary, focus_next_week: 'Mine' } }, out, 'gemini-x', 5);
  test('rewrites remarks and achievements', () => {
    assert.equal(p.ongoing[0][4], 'Collected the first batch.');
    assert.deepEqual(p.achievements, ['Bhashini: Model trained']);
  });
  test('fills summary only where empty', () => {
    assert.equal(p.summary.major_deliverables, 'Model trained.');
    assert.equal(p.summary.focus_next_week, 'Mine');
  });
  test('leaves the original alone and records the model', () => {
    assert.equal(m.ongoing[0][4], 'Batch one'); assert.deepEqual(p.polish, { model: 'gemini-x', at: 5 });
  });
  test('rejects a non-JSON answer', () => assert.throws(() => parsePolish('Sure! Here you go')));
  test('same content ignores the polish stamp', () => {
    assert.equal(sameReport(m, { ...m, polish: { model: 'y', at: 1 } }), true);
    assert.equal(sameReport(m, p), false);
  });
  test('dates', () => assert.equal(fmtDate('2026-01-05'), '5 Jan 2026'));
});
