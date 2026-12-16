import { useEffect, useMemo, useState } from 'react';
import { useDb, useDbRange } from '../lib/useDb';
import { isoDate, addDays, mondayOf, fmtDay } from '../lib/daylog';
import {
  myActivities, flattenLogs, ongoingRows, deliverableRows, targetRows, plannedRows, riskRows, notesFor,
  effRows, SECTIONS, RESOURCE_TYPES
} from '../lib/weekly';
import { saveSection, dismissAuto, restoreAuto, saveWrapFields } from '../lib/weeklyDb';
import { OVERALL } from '../lib/report';
import { Chip, Empty } from '../components/ui';
import ReportPanel from './Report';
import WorkLogImport from './WlImport';

const SUMMARY = [
  ['major_deliverables', 'Major deliverables'],
  ['key_risks', 'Key risks'],
  ['support_required', 'Support required'],
  ['focus_next_week', 'Focus for next week']
];

/** A text field that saves when you leave it. */
function SaveOnBlur({ value, onSave, area = false, ...rest }) {
  const [v, setV] = useState(value || '');
  useEffect(() => { setV(value || ''); }, [value]);
  const P = area ? 'textarea' : 'input';
  return <P className={`field text-sm ${area ? 'min-h-[3.5rem]' : ''}`} value={v} onChange={(e) => setV(e.target.value)}
            onBlur={() => v !== (value || '') && onSave(v.trim())} {...rest} />;
}

function Head({ num, title, children }) {
  return (
    <div className="flex flex-wrap items-baseline gap-2">
      <span className="grid h-6 w-6 place-items-center rounded-md bg-blue font-mono text-[11px] font-bold text-white">{num}</span>
      <h3 className="font-display font-semibold">{title}</h3>
      {children}
    </div>
  );
}

/** One repeating section: your rows plus automatic ones, each editable or removable. */
function SectionTable({ me, monday, skey, stored, auto, dismissed, hint }) {
  const sec = SECTIONS[skey];
  const rows = effRows(stored, auto, dismissed);
  const [edit, setEdit] = useState(null);       // index being edited, or 'new'
  const [draft, setDraft] = useState({});
  const removed = Object.keys(dismissed || {}).length;
  const own = (Array.isArray(stored) ? stored : Object.values(stored || {})).filter(Boolean);

  const start = (i) => { setEdit(i); setDraft(i === 'new' ? {} : { ...rows[i] }); };
  const save = async () => {
    const row = Object.fromEntries(sec.cols.map(([k]) => [k, String(draft[k] || '').trim()]));
    if (draft._src) row._src = draft._src;
    if (!sec.cols.some(([k]) => row[k])) { setEdit(null); return; }
    let next;
    if (edit === 'new') next = [...own, row];
    else if (rows[edit]._auto) next = [...own, row];                 // keeps your wording of an automatic row
    else next = own.map((r, i) => (i === edit ? row : r));
    await saveSection(me, monday, skey, next);
    setEdit(null);
  };
  const remove = async (i) => {
    const r = rows[i];
    if (r._auto) await dismissAuto(me, monday, skey, r._src);
    else {
      await saveSection(me, monday, skey, own.filter((_, j) => j !== i));
      if (r._src) await dismissAuto(me, monday, skey, r._src);          // an edited automatic row stays gone too
    }
  };

  return (
    <div className="card p-4">
      <Head num={sec.num} title={sec.title}>
        {auto.length > 0 && <span className="text-[11px] text-muted">rows marked Auto come from your logs and plans</span>}
        <div className="ml-auto flex gap-1">
          {removed > 0 && <button className="btn-ghost !px-2 !py-1 text-[11px]" onClick={() => restoreAuto(me, monday, skey)}>Restore {removed} removed</button>}
          <button className="btn-ghost !px-2 !py-1 text-[11px]" onClick={() => start('new')}>+ Add row</button>
        </div>
      </Head>
      {hint && <p className="mt-1 text-[11px] text-muted">{hint}</p>}
      {rows.length === 0 && edit !== 'new' ? (
        <p className="mt-2 text-xs text-muted">Nothing here. The report will say “Nil”.</p>
      ) : (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-xs">
            <thead><tr className="text-muted">
              {sec.cols.map(([k, l]) => <th key={k} className="border-b border-line px-1.5 py-1.5 font-medium">{l}</th>)}
              <th className="w-24 border-b border-line" />
            </tr></thead>
            <tbody>
              {rows.map((r, i) => edit === i ? null : (
                <tr key={r._src || i} className="align-top">
                  {sec.cols.map(([k], ci) => (
                    <td key={k} className="border-b border-line px-1.5 py-1.5 leading-snug">
                      {ci === 0 && r._auto && <span className="mr-1"><Chip color="#1F8A4C">Auto</Chip></span>}
                      {r[k]}
                    </td>
                  ))}
                  <td className="whitespace-nowrap border-b border-line px-1 py-1 text-right">
                    <button className="btn-ghost !px-1.5 !py-0.5 text-[11px]" onClick={() => start(i)}>Edit</button>
                    <button className="btn-ghost !px-1.5 !py-0.5 text-[11px] !text-bad" title="Remove this row" onClick={() => remove(i)}>×</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit !== null && (
        <div className="mt-2 grid gap-2 rounded-lg bg-sky p-3 sm:grid-cols-2">
          {sec.cols.map(([k, l]) => (
            <label key={k} className="block space-y-1">
              <span className="eyebrow">{l}</span>
              <input className="field text-sm" maxLength={1000} value={draft[k] || ''} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
            </label>
          ))}
          <div className="flex items-end justify-end gap-1.5 sm:col-span-2">
            <button className="btn-ghost text-xs" onClick={() => setEdit(null)}>Cancel</button>
            <button className="btn-primary text-xs" onClick={save}>Save row</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Everything a week's wrap-up and report are built from. Shared by both views. */
export function useWeekData(me, monday) {
  const today = isoDate();
  const wrapRaw = useDb(`wrapups/${me.empId}/${monday}`);
  const wrap = wrapRaw || {};
  const from = wrap.from || monday;
  const to = wrap.to || addDays(monday, 6);
  const tasks = useDb('tasks');
  const groups = useDb('groups');
  const updates = useDb('updates');
  const plan = useDb(`plans/${me.empId}`);
  const logsRaw = useDbRange(`dailyLogs/${me.empId}`, addDays(from < monday ? from : monday, -35), to > today ? to : today);
  const logs = useMemo(() => flattenLogs(logsRaw), [logsRaw]);
  const ctx = { tasks: tasks || {}, groups: groups || {}, updates: updates || {}, empId: me.empId, from, to, today };
  const auto = useMemo(() => {
    const acts = myActivities(tasks, me.empId, plan);
    // A week brought over from the Work Log already holds its rows as the Work Log showed them.
    if (wrap.imported) return { ongoing: ongoingRows(logs, ctx), deliverables: [], progressTargets: [], plannedNextWeek: [], risks: [], notes: notesFor(logs, ctx) };
    return {
      ongoing: ongoingRows(logs, ctx),
      deliverables: deliverableRows(logs, ctx),
      progressTargets: targetRows(plan, logs, ctx),
      plannedNextWeek: plannedRows(plan, ctx),
      risks: riskRows(acts, logs, ctx, me.name),
      notes: notesFor(logs, ctx)
    };
  }, [logs, tasks, groups, updates, plan, from, to, wrap.imported]); // eslint-disable-line react-hooks/exhaustive-deps
  return { wrap, from, to, logs, ctx, auto };
}

/** The "Weekly report" tab: one week, two steps (wrap-up notes, then the report). */
export default function WeeklyReport({ me }) {
  const thisMon = mondayOf(isoDate());
  const [monday, setMonday] = useState(thisMon);
  const [mode, setMode] = useState('wrap');
  const [importing, setImporting] = useState(false);
  const week = useWeekData(me, monday);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div>
          <h2 className="font-display text-lg font-semibold">Weekly report</h2>
          <p className="text-xs text-muted">Week of {fmtDay(monday)} · {fmtDay(week.from)} to {fmtDay(week.to)}</p>
        </div>
        <div className="inline-flex gap-1 rounded-xl bg-blue/[.07] p-1">
          <button className={`tab !py-1.5 text-xs ${mode === 'wrap' ? 'tab-on' : ''}`} onClick={() => setMode('wrap')}>1 · Wrap-up</button>
          <button className={`tab !py-1.5 text-xs ${mode === 'report' ? 'tab-on' : ''}`} onClick={() => setMode('report')}>2 · Report</button>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <button className="btn-ghost !px-2.5 text-xs" onClick={() => setMonday(addDays(monday, -7))}>‹ Prev week</button>
          <button className="btn-ghost !px-2.5 text-xs" disabled={monday >= thisMon} onClick={() => setMonday(addDays(monday, 7))}>Next week ›</button>
          <button className="btn-ghost !px-2.5 text-xs" disabled={monday === thisMon} onClick={() => setMonday(thisMon)}>This week</button>
          <button className="btn-ghost !px-2.5 text-xs" onClick={() => setImporting(true)}>Import from Work Log</button>
        </div>
      </div>
      {week.wrap.imported && (
        <p className="rounded-lg bg-blue/[.07] px-3 py-2 text-xs text-muted">This week came from the Work Log: its wrap-up rows are as you left them there.</p>
      )}
      <WorkLogImport me={me} open={importing} onClose={() => setImporting(false)} />
      {mode === 'wrap'
        ? <WrapUp me={me} monday={monday} week={week} />
        : <ReportPanel me={me} monday={monday} week={week} />}
    </div>
  );
}

function WrapUp({ me, monday, week }) {
  const thisMon = mondayOf(isoDate());
  const { wrap, from, to, auto } = week;
  const sections = wrap.sections || {};
  const dismissed = wrap.dismissed || {};
  const table = (skey, hint) => (
    <SectionTable key={`${monday}-${skey}`} me={me} monday={monday} skey={skey} stored={sections[skey]}
                  auto={auto[skey] || []} dismissed={dismissed[skey]} hint={hint} />
  );

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-end gap-3 p-4">
        <label className="space-y-1"><span className="eyebrow">Reporting period from</span>
          <input type="date" className="field !w-auto text-sm" value={from} max={to}
                 onChange={(e) => e.target.value && saveWrapFields(me, monday, 'from', e.target.value === monday ? '' : e.target.value)} />
        </label>
        <label className="space-y-1"><span className="eyebrow">to</span>
          <input type="date" className="field !w-auto text-sm" value={to} min={from}
                 onChange={(e) => e.target.value && saveWrapFields(me, monday, 'to', e.target.value === addDays(monday, 6) ? '' : e.target.value)} />
        </label>
        <p className="min-w-[14rem] flex-1 text-[11px] text-muted">
          Sections 1, 2, 3, 6, 8, 10 and 11 fill in from your Daily Log and This Week. Edit any row to use your own words; × removes it.
          Stretch the period to cover a combined report.
        </p>
      </div>

      <div className="card p-4">
        <Head num="1" title="Ongoing activities"><span className="text-[11px] text-muted">one row per project, from your Daily Log</span></Head>
        {auto.ongoing.length === 0 ? (
          <div className="mt-2"><Empty title="No task work logged in this period yet." /></div>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-xs">
              <thead><tr className="text-muted">
                {['Project / activity', 'Objective', 'Status', '%', 'Remarks'].map((h) => <th key={h} className="border-b border-line px-1.5 py-1.5 font-medium">{h}</th>)}
              </tr></thead>
              <tbody>
                {auto.ongoing.map((r) => (
                  <tr key={r._src} className="align-top">
                    <td className="border-b border-line px-1.5 py-1.5 font-medium">{r.activity}</td>
                    <td className="border-b border-line px-1.5 py-1.5">{r.objective}</td>
                    <td className="border-b border-line px-1.5 py-1.5">{r.status}</td>
                    <td className="border-b border-line px-1.5 py-1.5 font-mono">{r.pct}</td>
                    <td className="border-b border-line px-1.5 py-1.5">{r.remarks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1 text-[11px] text-muted">You can polish this wording in the report itself.</p>
          </div>
        )}
      </div>

      {table('deliverables', 'Activities you logged to 100% in this period, one row per project.')}
      {table('progressTargets', "This week's commitments from This Week, checked against what you logged.")}
      {table('challenges')}

      <div className="card p-4">
        <Head num="5" title="Resource requirements"><span className="text-[11px] text-muted">fill only what you need</span></Head>
        <div className="mt-2 space-y-2">
          {RESOURCE_TYPES.map((cat) => {
            const ck = cat.replace('/', '-');
            const put = (k) => (val) => saveWrapFields(me, monday, `resources/${ck}/${k}`, val);
            const val = wrap.resources?.[ck] || {};
            return (
              <div key={cat} className="grid gap-2 sm:grid-cols-[8rem_1fr_1fr_7rem]">
                <span className="pt-2 text-xs font-medium">{cat}</span>
                <SaveOnBlur value={val.details} onSave={put('details')} placeholder="Details" maxLength={1000} />
                <SaveOnBlur value={val.justification} onSave={put('justification')} placeholder="Justification" maxLength={1000} />
                <select className="field text-sm" value={val.priority || ''} onChange={(e) => put('priority')(e.target.value)}>
                  <option value="">Priority</option>
                  {['High', 'Medium', 'Low'].map((p) => <option key={p}>{p}</option>)}
                </select>
              </div>
            );
          })}
        </div>
      </div>

      {table('plannedNextWeek', "Next week's plans from This Week.")}
      {table('intergroupCoordination')}
      {table('risks', monday === thisMon ? 'Overdue or at-risk activities, one row per project.' : undefined)}
      {table('approvalsRequired')}

      <div className="grid gap-4 lg:grid-cols-2">
        {[['10', 'Key achievements', auto.notes.achievements, 'Log a General entry as a key achievement, or ★ a task entry, in My Day.'],
          ['11', 'Any other matter', auto.notes.other, 'Log a General entry as “Other matter” in My Day.']].map(([n, t, list, hint]) => (
          <div key={n} className="card p-4">
            <Head num={n} title={t} />
            {list.length === 0
              ? <p className="mt-2 text-xs text-muted">{hint}</p>
              : <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed">{list.map((x, i) => <li key={i}>{x}</li>)}</ul>}
          </div>
        ))}
      </div>

      <div className="card p-4">
        <Head num="12" title="Summary for management" />
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1 sm:col-span-2">
            <span className="eyebrow">Overall progress</span>
            <div className="flex flex-wrap gap-1">
              {OVERALL.map((o) => (
                <button key={o} type="button" className={`tab !py-1.5 text-xs ${wrap.summary?.overall_progress === o ? 'tab-on' : ''}`}
                        onClick={() => saveWrapFields(me, monday, 'summary/overall_progress', wrap.summary?.overall_progress === o ? '' : o)}>{o}</button>
              ))}
            </div>
          </label>
          {SUMMARY.map(([k, l]) => (
            <label key={k} className="block space-y-1">
              <span className="eyebrow">{l}</span>
              <SaveOnBlur area value={wrap.summary?.[k]} maxLength={2000} onSave={(v) => saveWrapFields(me, monday, `summary/${k}`, v)} />
            </label>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-muted">Leave major deliverables and focus blank to have Gemini draft them when you polish the report.</p>
      </div>

      <p className="text-center text-[11px] text-muted">Period {fmtDay(from)} to {fmtDay(to)}. Everything here saves as you go.</p>
    </div>
  );
}
