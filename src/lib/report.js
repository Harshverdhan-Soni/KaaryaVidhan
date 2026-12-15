/**
 * The weekly report (Phase 3b): a fixed snapshot built from the wrap-up, which
 * the employee can polish and edit, then submit. No Firebase or DOM imports,
 * so it can be unit-tested with node.
 *
 * A report model:
 *   { v, from, to, project, member, designation,
 *     ongoing:      [[activity, objective, status, pct, remarks]]
 *     deliverables: [[deliverable, description, completion_date, outcome]]
 *     targets:      [[target, planned_date, status, on_schedule, delay, remarks]]
 *     challenges:   [[issue, impact, root_cause, resolution, support]]
 *     resources:    { Manpower: {details, justification, priority}, ... }
 *     planned:      [[activity, deliverable, target_date, dependencies]]
 *     coordination: [[concern, group, purpose, action, timeline]]
 *     risks:        [[risk, probability, impact, mitigation, owner]]
 *     approvals:    [[requirement, reason, from, by]]
 *     achievements: [text], other: [text],
 *     overall: 'On Track' | 'Minor Delay' | 'Critical Delay' | '',
 *     summary: { major_deliverables, key_risks, support_required, focus_next_week },
 *     submitted, date, polish: { model, at } | null }
 */
import { effRows, SECTIONS, RESOURCE_TYPES } from './weekly.js';
import { fromIso } from './daylog.js';

const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmtDate = (iso) => {
  if (!iso) return '';
  const d = fromIso(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : `${d.getDate()} ${MON3[d.getMonth()]} ${d.getFullYear()}`;
};
const maybeDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? fmtDate(v) : v || '');

export const OVERALL = ['On Track', 'Minor Delay', 'Critical Delay'];
export const resKey = (cat) => cat.replace('/', '-');

/** Table layout of each repeating report section: model key, heading, columns, numbered? */
export const TABLES = [
  ['ongoing', '1', 'Ongoing Activities', ['Activity', 'Objective', 'Status', '% Complete', 'Remarks'], true],
  ['deliverables', '2', 'Deliverables Completed During the Week', ['Deliverable', 'Description', 'Completion Date', 'Outcome / Remarks'], true],
  ['targets', '3', 'Progress Against Assigned Targets & Timelines', ['Target / Milestone', 'Planned Date', 'Status', 'On Schedule?', 'Delay', 'Remarks'], false],
  ['challenges', '4', 'Challenges / Bottlenecks', ['Issue', 'Impact on Project', 'Root Cause', 'Proposed Resolution', 'Support Required'], false],
  ['planned', '6', 'Activities Planned for the Ensuing Week', ['Planned Activity', 'Expected Deliverable', 'Target Date', 'Dependencies'], true],
  ['coordination', '7', 'Inter-Group Coordination Requirements', ['Concern / Dependency', 'Concerned Group', 'Purpose', 'Required Action', 'Expected Timeline'], false],
  ['risks', '8', 'Risks and Mitigation', ['Identified Risk', 'Probability', 'Impact', 'Mitigation Plan', 'Owner'], false],
  ['approvals', '9', 'Decisions / Approvals Required', ['Requirement', 'Reason', 'Required From', 'Required By'], false]
];
export const SUMMARY_ROWS = [
  ['major_deliverables', 'Major Deliverables Completed'],
  ['key_risks', 'Key Risks'],
  ['support_required', 'Support Required'],
  ['focus_next_week', 'Focus Areas for Next Week']
];

const rowsOf = (list, keys) => (list || [])
  .filter((r) => keys.some((k) => String(r?.[k] || '').trim()))
  .map((r) => keys.map((k) => maybeDate(String(r[k] || '').trim())));
const colKeys = (skey) => SECTIONS[skey].cols.map(([k]) => k);

/**
 * Builds the report from the wrap-up of a week.
 *   wrap: /wrapups/{empId}/{monday};  auto: the automatic rows WrapUp shows
 *   (ongoing, deliverables, progressTargets, plannedNextWeek, risks, notes)
 */
export function buildReport({ wrap = {}, auto, emp, from, to }) {
  const s = wrap.sections || {}, dis = wrap.dismissed || {};
  const eff = (k) => effRows(s[k], auto[k] || [], dis[k]);
  const resources = {};
  for (const cat of RESOURCE_TYPES) {
    const r = wrap.resources?.[resKey(cat)] || {};
    resources[cat] = { details: r.details || '', justification: r.justification || '', priority: r.priority || '' };
  }
  const sum = wrap.summary || {};
  const projects = [...new Set(auto.ongoing.map((r) => r.activity))];
  return {
    v: 1,
    from: fmtDate(from), to: fmtDate(to),
    project: projects.join(', '),
    member: emp?.name || '', designation: emp?.designation || '',
    ongoing: auto.ongoing.map((r) => [r.activity, r.objective || '', r.status, r.pct, r.remarks || '']),
    deliverables: rowsOf(eff('deliverables'), colKeys('deliverables')),
    targets: rowsOf(eff('progressTargets'), colKeys('progressTargets')),
    challenges: rowsOf(eff('challenges'), colKeys('challenges')),
    resources,
    planned: rowsOf(eff('plannedNextWeek'), colKeys('plannedNextWeek')),
    coordination: rowsOf(eff('intergroupCoordination'), colKeys('intergroupCoordination')),
    risks: rowsOf(eff('risks'), colKeys('risks')),
    approvals: rowsOf(eff('approvalsRequired'), colKeys('approvalsRequired')),
    achievements: [...auto.notes.achievements],
    other: [...auto.notes.other],
    overall: OVERALL.includes(sum.overall_progress) ? sum.overall_progress : '',
    summary: {
      major_deliverables: sum.major_deliverables || '',
      key_risks: sum.key_risks || '',
      support_required: sum.support_required || '',
      focus_next_week: sum.focus_next_week || ''
    },
    submitted: emp?.name || '', date: fmtDate(to),
    polish: null
  };
}

/** What is missing before it can be submitted. */
export function reportProblems(m) {
  const out = [];
  if (!m) return ['Build the report first.'];
  if (!m.ongoing.length) out.push('Section 1 is empty: nothing was logged against a task in this period.');
  if (!m.overall) out.push('Choose the overall progress in section 12.');
  return out;
}

/* ------------------------------ Gemini polish ------------------------------ */

/**
 * The prompt for Gemini. Only the report's own text and the week's notes per
 * project are sent. `notes`: { [projectLabel]: [{date, note, pct}] }
 */
export function polishPrompt(m, notes) {
  const acts = m.ongoing.map((r, i) => ({ i: i + 1, project: r[0], objective: r[1], status: r[2], pct: r[3], entries: notes[r[0]] || [] }));
  return [
    'You help a C-DAC (Government of India R&D) employee fill the official Weekly Work Report.',
    'Rewrite the raw daily-log notes into formal, concise report wording. Use ONLY facts present in the data; never invent work, numbers, names, meetings or dates.',
    '',
    'Return JSON only, exactly this shape:',
    '{"remarks":[{"i":1,"text":""}],"key_achievements":[{"label":"","text":""}],"major_deliverables":"","focus_next_week":""}',
    '',
    '- remarks: one item per project row (same i). 1-2 sentences in past tense summarising what was done this week from its entries; add "Next step is ..." only if a note states it. If there are no notes, write a neutral line from status and % only.',
    '- key_achievements: 3-6 most significant outcomes of the week (completed items, big progress, anything flagged as an achievement). label = short project/topic name.',
    '- major_deliverables: one sentence listing what was completed this week (empty string if nothing was completed).',
    '- focus_next_week: one sentence from the planned activities for next week, or next steps stated in notes (empty string if none).',
    '',
    'DATA:',
    JSON.stringify({
      reporting_period: `${m.from} to ${m.to}`, activities: acts, completed: m.deliverables,
      flagged_achievements: m.achievements, planned_next_week: m.planned
    })
  ].join('\n');
}

/** Parses Gemini's answer (tolerates a ```json fence). Throws on anything else. */
export function parsePolish(text) {
  const out = JSON.parse(String(text).replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, ''));
  if (!out || typeof out !== 'object') throw new Error('not JSON');
  return out;
}

/**
 * Puts Gemini's wording into the report. It only replaces remarks, and fills
 * achievements, major deliverables and focus only where the employee left
 * them empty or had them drafted earlier.
 */
export function applyPolish(m, out, model, at = Date.now()) {
  const next = structuredClone(m);
  for (const r of out.remarks || []) {
    const row = next.ongoing[(Number(r?.i) || 0) - 1];
    if (row && r.text) row[4] = String(r.text).trim();
  }
  const ach = (out.key_achievements || []).map((a) => `${a?.label ? `${a.label}: ` : ''}${a?.text || ''}`.trim()).filter(Boolean);
  if (ach.length) next.achievements = ach;
  if (out.major_deliverables && !m.summary.major_deliverables) next.summary.major_deliverables = String(out.major_deliverables).trim();
  if (out.focus_next_week && !m.summary.focus_next_week) next.summary.focus_next_week = String(out.focus_next_week).trim();
  next.polish = { model, at };
  return next;
}

/** Same content? (Used to tell whether the draft differs from what was submitted.) */
export const sameReport = (a, b) => JSON.stringify({ ...a, polish: null }) === JSON.stringify({ ...b, polish: null });

export const STATUS_LABEL = { draft: 'Draft', submitted: 'Submitted', returned: 'Sent back', approved: 'Approved' };
