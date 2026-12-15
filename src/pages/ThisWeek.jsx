import { useMemo, useState } from 'react';
import { useDb, useDbRange } from '../lib/useDb';
import { isoDate, addDays, mondayOf, fmtDay } from '../lib/daylog';
import {
  myActivities, isOpen, activeList, nowThen, moved, dueInfo, dueOf, dueChips, flattenLogs, lastLogged,
  weekCommits, commitTitle, touched, commitCounts
} from '../lib/weekly';
import {
  setFlag, setOrder, setPin, setMyDue, addCommit, resolveCommit, deleteCommit, setActivityDeps
} from '../lib/weeklyDb';
import { Chip, ConfirmDialog, Empty } from '../components/ui';

const DUE_COLOR = { over: '#D93025', risk: '#E8801A', soon: '#E8801A', ok: '#5A7391', none: '#5A7391' };
const C_LABEL = { done: 'Done', partial: 'Partly done', missed: 'Missed', deferred: 'Deferred' };
const C_COLOR = { done: '#1F8A4C', partial: '#E8801A', missed: '#D93025', deferred: '#5A7391' };
const fmtShort = (iso) => (iso ? new Date(`${iso}T00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '');
const daysBetween = (a, b) => Math.round((new Date(`${b}T00:00`) - new Date(`${a}T00:00`)) / 86400000);

/** Done / total ring for this week's commitments. */
function Ring({ k }) {
  const r = 26, C = 2 * Math.PI * r;
  const done = k.total ? k.done / k.total : 0, part = k.total ? k.partial / k.total : 0;
  return (
    <svg viewBox="0 0 64 64" className="h-16 w-16" aria-label={`${k.done} of ${k.total} commitments done`}>
      <g transform="rotate(-90 32 32)">
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="7" className="stroke-blue/10" />
        {done + part > 0 && <circle cx="32" cy="32" r={r} fill="none" strokeWidth="7" stroke="#E8801A" strokeDasharray={`${C * (done + part)} ${C}`} />}
        {done > 0 && <circle cx="32" cy="32" r={r} fill="none" strokeWidth="7" stroke="#1F8A4C" strokeDasharray={`${C * done} ${C}`} />}
      </g>
      <text x="32" y="37" textAnchor="middle" className="fill-current font-mono text-[13px]">{k.done}/{k.total}</text>
    </svg>
  );
}

function DuePanel({ me, x, onClose }) {
  const today = isoDate();
  const { due, mine } = dueOf(x);
  const official = !!x.act.due;
  const [deps, setDeps] = useState(x.act.deps || '');
  const pick = async (d) => { await setMyDue(me, x.key, x.flag, d); };
  return (
    <div className="mt-2 space-y-2 rounded-lg bg-sky p-2.5 text-xs">
      {official ? (
        <p className="text-muted">Due {fmtDay(due)}, set by the task owner.</p>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-muted">Your target:</span>
          {dueChips(today).map(([l, d]) => (
            <button key={l} className="btn-ghost !px-2 !py-1 text-[11px]" onClick={() => pick(d)}>{l} · {fmtShort(d)}</button>
          ))}
          <input type="date" className="field !w-auto !py-1 text-[11px]" value={mine ? due : ''} min={today}
                 onChange={(e) => e.target.value && pick(e.target.value)} />
          {mine && <button className="btn-ghost !px-2 !py-1 text-[11px]" onClick={() => pick('')}>Clear</button>}
        </div>
      )}
      <div className="flex gap-1.5">
        <input className="field !py-1 text-[11px]" maxLength={500} placeholder="Waiting on… (dependencies, shared with the task)"
               value={deps} onChange={(e) => setDeps(e.target.value)} />
        <button className="btn-ghost !px-2 !py-1 text-[11px]" disabled={deps === (x.act.deps || '')}
                onClick={async () => { await setActivityDeps(me, x.taskId, x.actId, deps.trim()); }}>Save</button>
        <button className="btn-ghost !px-2 !py-1 text-[11px]" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

function ActiveRow({ me, plan, x, i, n, nt, commit, last, logs, onLog, onCommit, open, setOpen }) {
  const today = isoDate();
  const urgent = !!x.flag.urgent;
  const isNow = nt.now?.key === x.key, isThen = nt.then?.key === x.key;
  const di = dueInfo(x, logs, today);
  const stale = last ? daysBetween(last, today) : null;
  return (
    <div className={`flex flex-wrap items-start gap-3 border-b border-line py-3 last:border-0 ${isNow ? 'rounded-lg bg-blue/[.05] px-2' : ''}`}>
      <div className="flex w-7 flex-col items-center pt-0.5 text-xs">
        {urgent ? <span title="Urgent items stay on top, newest first" className="text-bad">⚡</span>
          : n > 1 && <>
            <button className="text-muted disabled:opacity-30" disabled={i === 0} title="Move up"
                    onClick={() => setOrder(me, moved(nt.list, plan, x.key, -1))}>▲</button>
            <button className="text-muted disabled:opacity-30" disabled={i === n - 1} title="Move down"
                    onClick={() => setOrder(me, moved(nt.list, plan, x.key, 1))}>▼</button>
          </>}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium leading-snug">
          {isNow && <span className="mr-1.5"><Chip color="#0B4E8C" solid>NOW</Chip></span>}
          {isThen && <span className="mr-1.5"><Chip color="#5A7391">THEN</Chip></span>}
          {urgent && <span className="mr-1.5"><Chip color="#D93025" solid>URGENT</Chip></span>}
          <span className="text-muted">{x.task.title} ·</span> {x.act.title}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
          {di.kind !== 'done' && (
            <button onClick={() => setOpen(open ? null : x.key)} title="Set a target date or dependencies"
                    style={{ color: DUE_COLOR[di.kind] }} className="font-medium underline-offset-2 hover:underline">
              {di.kind === 'none' ? '+ due date' : `${di.label}${di.mine ? ' (your target)' : ''}`}
            </button>
          )}
          {di.slips > 0 && <span className={di.slips >= 2 ? 'text-bad' : 'text-muted'}>moved {di.slips}×</span>}
          {x.act.deps && <span className="text-muted">⛓ {x.act.deps}</span>}
          {commit
            ? <span>committed · target {fmtShort(commit.target)}{commit.carry ? <b className="text-warn"> · ↻ {commit.carry}×</b> : null}</span>
            : <span className="text-muted">not committed this week</span>}
          <span className={stale != null && stale >= 7 ? 'text-bad' : 'text-muted'}>
            · {last == null ? 'never logged' : stale <= 0 ? 'logged today' : stale === 1 ? 'logged yesterday' : `not logged in ${stale} days`}
          </span>
        </div>
        {open && <DuePanel me={me} x={x} onClose={() => setOpen(null)} />}
      </div>
      <div className="flex w-28 items-center gap-2">
        <div className="h-1.5 flex-1 rounded-full bg-blue/10"><div className="h-full rounded-full bg-blue" style={{ width: `${x.pct}%` }} /></div>
        <span className="font-mono text-xs">{x.pct}%</span>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {isNow && nt.pinned
          ? <button className="btn-primary !px-2 !py-1 text-[11px]" title="Pinned as NOW. Click to unpin" onClick={() => setPin(me, null)}>📌 NOW</button>
          : <button className="btn-ghost !px-2 !py-1 text-[11px]" title="Pin as the thing you work on now" onClick={() => setPin(me, x.key)}>▶ Work on this</button>}
        <button className="btn-ghost !px-2 !py-1 text-[11px]" onClick={() => onLog(x)}>Log</button>
        {!commit && <button className="btn-ghost !px-2 !py-1 text-[11px]" onClick={() => onCommit(x)}>Commit</button>}
        <button className={`btn-ghost !px-2 !py-1 text-[11px] ${urgent ? '!text-bad' : ''}`} title={urgent ? 'Not urgent any more' : 'Mark urgent: goes to the top'}
                onClick={() => setFlag(me, plan, x.key, { urgent: !urgent })}>⚡</button>
        <button className="btn-ghost !px-2 !py-1 text-[11px] !text-warn" title="Active. Click to take it off this list"
                onClick={() => setFlag(me, plan, x.key, { focus: false })}>★</button>
      </div>
    </div>
  );
}

function CommitRow({ me, plan, c, tasks, logs }) {
  const today = isoDate();
  const [asking, setAsking] = useState(null);   // a status waiting for an optional note
  const [note, setNote] = useState('');
  const [del, setDel] = useState(false);
  const d = c.target ? daysBetween(today, c.target) : null;
  const pending = c.status === 'pending';
  const notTouched = pending && c.forWeek <= mondayOf(today) && !touched(c, logs);
  const resolve = async (st) => { await resolveCommit(me, plan, c, st, note.trim()); setAsking(null); setNote(''); };
  return (
    <div className="border-b border-line py-2.5 last:border-0">
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium leading-snug">
            {commitTitle(c, tasks)}
            {notTouched && <span className="ml-1.5"><Chip color="#E8801A">not touched yet</Chip></span>}
          </p>
          <p className="mt-0.5 text-[11px] text-muted">
            {c.deliverable && <>→ {c.deliverable} · </>}
            {pending
              ? <span className={d < 0 ? 'text-bad' : d <= 1 ? 'text-warn' : ''}>
                  {d < 0 ? `${-d}d overdue` : d === 0 ? 'due today' : d === 1 ? 'due tomorrow' : `target ${fmtDay(c.target)}`}
                </span>
              : <><span style={{ color: C_COLOR[c.status] }} className="font-medium">{C_LABEL[c.status]}</span>{c.note && <> · {c.note}</>}</>}
            {c.carry ? <b className="text-warn"> · ↻ {c.carry}× carried</b> : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          {pending ? (
            <>
              <button className="btn-ghost !px-2 !py-1 text-[11px]" onClick={() => resolve('done')}>✓ Done</button>
              <button className="btn-ghost !px-2 !py-1 text-[11px]" onClick={() => setAsking('partial')}>◐ Partly</button>
              <button className="btn-ghost !px-2 !py-1 text-[11px]" onClick={() => setAsking('missed')}>✕ Missed</button>
              <button className="btn-ghost !px-2 !py-1 text-[11px]" onClick={() => setAsking('deferred')}>Defer</button>
            </>
          ) : <button className="btn-ghost !px-2 !py-1 text-[11px]" title="Mark as still open" onClick={() => resolve('pending')}>Undo</button>}
          <button className="btn-ghost !px-2 !py-1 text-[11px] !text-bad" onClick={() => setDel(true)}>Delete</button>
        </div>
      </div>
      {asking && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          <input className="field flex-1 !py-1 text-xs" maxLength={300} autoFocus value={note} onChange={(e) => setNote(e.target.value)}
                 placeholder={asking === 'deferred' ? 'Why is it deferred? (optional)' : 'What got in the way? (optional)'} />
          <button className="btn-primary !px-2.5 !py-1 text-xs" onClick={() => resolve(asking)}>Mark {C_LABEL[asking].toLowerCase()}</button>
          <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => setAsking(null)}>Cancel</button>
          <p className="w-full text-[11px] text-muted">It rolls into next week as a carry-over.</p>
        </div>
      )}
      <ConfirmDialog open={del} onClose={() => setDel(false)} danger title="Delete this commitment?"
                     body="The commitment is removed. The activity and its progress stay as they are."
                     confirmLabel="Delete" onConfirm={() => deleteCommit(me, c.id)} />
    </div>
  );
}

function CommitForm({ me, acts, preset, onDone }) {
  const today = isoDate();
  const mon = mondayOf(today);
  const [week, setWeek] = useState(preset?.week || mon);
  const [key, setKey] = useState(preset?.key || '');
  const [text, setText] = useState('');
  const [deliverable, setDeliverable] = useState('');
  const [target, setTarget] = useState('');
  const [deps, setDeps] = useState('');
  const [busy, setBusy] = useState(false);
  const x = acts.find((a) => a.key === key);
  const tgt = target || addDays(week, 4);
  const ok = (key || text.trim()) && tgt;
  const save = async () => {
    setBusy(true);
    try {
      await addCommit(me, { taskId: x?.taskId, actId: x?.actId, text, deliverable, target: tgt, deps, forWeek: week });
      onDone();
    } finally { setBusy(false); }
  };
  return (
    <div className="space-y-2.5 rounded-lg border border-line p-3">
      <div className="flex flex-wrap gap-1">
        {[[mon, 'This week'], [addDays(mon, 7), 'Next week']].map(([w, l]) => (
          <button key={w} className={`tab !py-1 text-xs ${week === w ? 'tab-on' : ''}`} onClick={() => setWeek(w)}>{l}</button>
        ))}
      </div>
      <select className="field text-sm" value={key} onChange={(e) => setKey(e.target.value)}>
        <option value="">Something else (type it below)</option>
        {acts.map((a) => <option key={a.key} value={a.key}>{a.task.title} · {a.act.title} ({a.pct}%)</option>)}
      </select>
      {!key && <input className="field text-sm" maxLength={300} value={text} onChange={(e) => setText(e.target.value)} placeholder="What will you get done?" />}
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <input className="field text-sm" maxLength={300} value={deliverable} onChange={(e) => setDeliverable(e.target.value)} placeholder="Expected deliverable (optional)" />
        <input type="date" className="field !w-auto text-sm" value={tgt} min={today} onChange={(e) => setTarget(e.target.value)} title="Target date" />
      </div>
      <input className="field text-sm" maxLength={300} value={deps} onChange={(e) => setDeps(e.target.value)} placeholder="Depends on… (optional)" />
      <div className="flex justify-end gap-1.5">
        <button className="btn-ghost text-xs" onClick={onDone}>Cancel</button>
        <button className="btn-primary text-xs" disabled={!ok || busy} onClick={save}>{busy ? 'Saving…' : 'Commit'}</button>
      </div>
    </div>
  );
}

export default function ThisWeek({ me, onLog }) {
  const today = isoDate();
  const mon = mondayOf(today);
  const tasks = useDb('tasks');
  const plan = useDb(`plans/${me.empId}`);
  const logsRaw = useDbRange(`dailyLogs/${me.empId}`, addDays(today, -42), today);
  const [open, setOpen] = useState(null);
  const [choose, setChoose] = useState(false);
  const [q, setQ] = useState('');
  const [form, setForm] = useState(null);   // null | { key?, week? }

  const logs = useMemo(() => flattenLogs(logsRaw), [logsRaw]);
  const last = useMemo(() => lastLogged(logs), [logs]);
  const acts = useMemo(() => myActivities(tasks, me.empId, plan), [tasks, plan, me.empId]);
  const list = useMemo(() => activeList(acts, plan, logs, today), [acts, plan, logs, today]);
  const nt = { ...nowThen(list, plan), list };
  const ordered = list.filter((x) => !x.flag.urgent);
  const thisWeek = weekCommits(plan, mon).sort((a, b) => (a.target || '').localeCompare(b.target || ''));
  const nextWeek = weekCommits(plan, addDays(mon, 7)).sort((a, b) => (a.target || '').localeCompare(b.target || ''));
  const k = commitCounts(thisWeek);
  const openActs = acts.filter(isOpen);
  const candidates = openActs.filter((x) => !list.some((y) => y.key === x.key))
    .filter((x) => !q || `${x.task.title} ${x.act.title}`.toLowerCase().includes(q.toLowerCase()));
  const commitOf = (x) => thisWeek.find((c) => c.taskId === x.taskId && c.actId === x.actId && c.status === 'pending');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">This Week</h2>
          <p className="text-xs text-muted">Week of {fmtDay(mon)} · private to you</p>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <Ring k={k} />
          <div className="text-xs leading-relaxed text-muted">
            <b className="text-ink">{k.done}</b> of {k.total} commitments done
            {k.partial ? <>, {k.partial} partly</> : null}{k.missed ? <>, {k.missed} missed</> : null}
            {k.deferred ? <><br />{k.deferred} deferred</> : null}
          </div>
        </div>
      </div>

      <div className="card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-display font-semibold">Active <span className="font-mono text-xs text-muted">{list.length}</span></h3>
          <p className="text-[11px] text-muted">Urgent first, then your order (▲▼). NOW is what My Day opens on.</p>
          <button className="btn-ghost ml-auto text-xs" onClick={() => setChoose(!choose)}>{choose ? 'Done adding' : '+ Add activities'}</button>
        </div>
        {choose && (
          <div className="mt-3 rounded-lg bg-sky p-3">
            <input className="field text-sm" placeholder="Search your activities" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="mt-2 max-h-64 space-y-1 overflow-auto">
              {candidates.length === 0 && <p className="text-xs text-muted">Nothing else open on your accepted tasks.</p>}
              {candidates.map((x) => (
                <button key={x.key} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-blue/[.07]"
                        aria-label={`Add ${x.act.title} (${x.task.title}) to this week`} onClick={() => setFlag(me, plan, x.key, { focus: true })}>
                  <span className="text-muted">☆</span>
                  <span className="min-w-0 flex-1 truncate"><span className="text-muted">{x.task.title} ·</span> {x.act.title}</span>
                  <span className="font-mono text-xs text-muted">{x.pct}%</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {list.length === 0 ? (
          <div className="mt-3"><Empty title="Nothing on your list yet. Add the activities you are working on this week." /></div>
        ) : (
          <div className="mt-1">
            {list.map((x) => (
              <ActiveRow key={x.key} me={me} plan={plan} x={x} i={ordered.indexOf(x)} n={ordered.length} nt={nt}
                         commit={commitOf(x)} last={last[x.key] ?? null} logs={logs}
                         onLog={(y) => onLog({ taskId: y.taskId, actId: y.actId, at: Date.now() })}
                         onCommit={(y) => setForm({ key: y.key })}
                         open={open === x.key} setOpen={setOpen} />
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card p-4">
          <div className="flex items-center gap-2">
            <h3 className="font-display font-semibold">Commitments this week</h3>
            {!form && <button className="btn-ghost ml-auto text-xs" onClick={() => setForm({})}>+ Commit</button>}
          </div>
          <p className="text-[11px] text-muted">They become section 3 of this week's report. Anything not done carries into next week.</p>
          {form && <div className="mt-3"><CommitForm me={me} acts={openActs} preset={form} onDone={() => setForm(null)} /></div>}
          <div className="mt-1">
            {thisWeek.length === 0 && !form && <div className="mt-2"><Empty title="No commitments for this week yet." /></div>}
            {thisWeek.map((c) => <CommitRow key={c.id} me={me} plan={plan} c={c} tasks={tasks} logs={logs} />)}
          </div>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-2">
            <h3 className="font-display font-semibold">Planned for next week</h3>
            {!form && <button className="btn-ghost ml-auto text-xs" onClick={() => setForm({ week: addDays(mon, 7) })}>+ Plan</button>}
          </div>
          <p className="text-[11px] text-muted">These fill section 6 of this week's report, and become next week's commitments.</p>
          <div className="mt-1">
            {nextWeek.length === 0 && <div className="mt-2"><Empty title="Nothing planned for next week yet." /></div>}
            {nextWeek.map((c) => <CommitRow key={c.id} me={me} plan={plan} c={c} tasks={tasks} logs={logs} />)}
          </div>
        </div>
      </div>
    </div>
  );
}
