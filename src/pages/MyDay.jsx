import { useEffect, useMemo, useState } from 'react';
import { useDb, useDbRange } from '../lib/useDb';
import { addDailyLog, editDailyLog, deleteDailyLog, dailyLogEffect } from '../lib/db';
import {
  isoDate, addDays, mondayOf, fmtMins, fmtDay, entriesOf, dayMinutes, meter, entryError, DAY_TARGET_MIN
} from '../lib/daylog';
import { activeList, myActivities, nowThen } from '../lib/weekly';
import { Chip, ConfirmDialog, Empty } from '../components/ui';

const LEVEL_COLOR = { ok: '#1F8A4C', mid: '#E8801A', low: '#D93025', off: '#5A7391' };
const TAGS = [['achievement', 'Key achievement'], ['other', 'Other matter']];
const QUICK = [15, 30, 60, 120];

/**
 * The 8-hour meter for a day, with the working week beside it. Shared with the
 * team view, which renders the same meter for each person.
 */
export function DayMeter({ week, date, onPick, compact = false }) {
  const mins = dayMinutes(week?.[date]);
  const m = meter(mins, date);
  const today = isoDate();
  const mon = mondayOf(date);
  return (
    <div className={`flex flex-wrap items-end gap-4 ${compact ? '' : 'card p-4'}`}>
      <div className="min-w-[14rem] flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <span className="eyebrow">{date === today ? 'Logged today' : `Logged on ${fmtDay(date)}`}</span>
          <span className="font-mono text-sm">
            <b>{fmtMins(mins)}</b>{m.work && <span className="text-muted"> of {DAY_TARGET_MIN / 60} h</span>}
          </span>
        </div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-blue/[.09]">
          <div className="h-full rounded-full transition-all" style={{ width: `${m.fill}%`, background: LEVEL_COLOR[m.level] }} />
        </div>
        <p className="mt-1.5 text-xs" style={{ color: m.level === 'ok' ? LEVEL_COLOR.ok : undefined }}>
          {m.level === 'ok' ? '✓ ' : ''}{m.message}
        </p>
      </div>
      <div className="flex gap-1.5" title="Hours logged each working day this week (target 8 h)">
        {[0, 1, 2, 3, 4].map((i) => {
          const d = addDays(mon, i), dm = dayMinutes(week?.[d]), fut = d > today;
          const lv = fut ? 'off' : meter(dm, d).level;
          return (
            <button key={d} type="button" onClick={() => onPick?.(d)} disabled={!onPick}
                    title={`${fmtDay(d)}: ${fmtMins(dm)}`}
                    className={`flex w-9 flex-col items-center gap-1 rounded-lg p-1 ${d === date ? 'bg-sky ring-1 ring-blue/40' : 'hover:bg-sky'}`}>
              <span className="relative h-10 w-2.5 overflow-hidden rounded-full bg-blue/[.09]">
                <span className="absolute inset-x-0 bottom-0 rounded-full"
                      style={{ height: `${Math.min(100, (dm / DAY_TARGET_MIN) * 100)}%`, background: LEVEL_COLOR[lv] }} />
              </span>
              <span className="font-mono text-[10px] text-muted">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri'][i]}</span>
              <span className="font-mono text-[10px]">{fut && !dm ? '–' : `${Math.round(dm / 6) / 10}h`}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Minutes input with quick-add buttons. */
function Minutes({ value, onChange }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <input className="field !w-24 font-mono" type="number" min="0" max="1440" step="5" value={value}
             onChange={(e) => onChange(e.target.value)} aria-label="Minutes" />
      <span className="text-xs text-muted">min</span>
      {QUICK.map((q) => (
        <button key={q} type="button" className="btn-ghost !px-2 !py-1 text-[11px]"
                onClick={() => onChange(String((Number(value) || 0) + q))}>+{q >= 60 ? `${q / 60} h` : q}</button>
      ))}
    </div>
  );
}

function StarToggle({ on, onChange }) {
  return (
    <button type="button" onClick={() => onChange(!on)} aria-pressed={on}
            className={`btn-ghost !px-2.5 !py-1.5 text-xs ${on ? '!border-warn !text-warn' : ''}`}
            title="Mark as a key achievement for the weekly report">
      {on ? '★' : '☆'} Key achievement
    </button>
  );
}

/** Tasks this person may log against: accepted, not cancelled. */
function myTaskOptions(tasks, me) {
  return Object.entries(tasks || {})
    .filter(([, t]) => t?.members?.[me.empId]?.state === 'accepted' && t.status !== 'cancelled')
    .map(([id, t]) => ({ id, ...t }))
    .sort((a, b) => (a.title || '').localeCompare(b.title || ''));
}

function LogForm({ me, date, tasks, start }) {
  const options = useMemo(() => myTaskOptions(tasks, me), [tasks, me]);
  const [general, setGeneral] = useState(false);
  const [taskId, setTaskId] = useState('');
  const [actId, setActId] = useState('');
  const [pct, setPct] = useState(null);
  const [minutes, setMinutes] = useState('');
  const [note, setNote] = useState('');
  const [star, setStar] = useState(false);
  const [tag, setTag] = useState('achievement');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ kind: '', text: '' });

  const task = options.find((t) => t.id === taskId);
  const acts = Object.entries(task?.activities || {})
    .sort((a, b) => (a[1].order ?? 0) - (b[1].order ?? 0));
  const current = Number(task?.activities?.[actId]?.progress) || 0;
  const shown = pct ?? current;

  // This Week's "Log" button, or your NOW activity, picks the task and activity.
  useEffect(() => {
    if (start?.taskId && options.some((t) => t.id === start.taskId)) {
      setGeneral(false); setTaskId(start.taskId); setActId(start.actId);
    }
  }, [start?.taskId, start?.actId, start?.at, options.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // A new task or activity starts the slider at where the activity stands.
  useEffect(() => { setPct(null); }, [taskId, actId]);
  useEffect(() => { if (taskId && acts.length && !acts.some(([id]) => id === actId)) setActId(acts[0]?.[0] || ''); }, [taskId, acts, actId]);

  const reset = () => { setMinutes(''); setNote(''); setStar(false); setPct(null); };
  const save = async () => {
    const input = general
      ? { general: true, tag, minutes: Number(minutes) || 0, note }
      : { taskId, actId, pct: shown, from: current, minutes: Number(minutes) || 0, note, star };
    const err = entryError(input);
    if (err) { setMsg({ kind: 'bad', text: err }); return; }
    setBusy(true); setMsg({ kind: '', text: '' });
    try {
      await addDailyLog(me, date, input);
      reset();
      setMsg({ kind: 'ok', text: general ? 'Logged.' : shown !== current ? `Logged, and progress moved to ${shown}%.` : 'Logged.' });
    } catch {
      setMsg({ kind: 'bad', text: 'Could not save that entry. Check that you have accepted this task.' });
    } finally { setBusy(false); }
  };

  return (
    <div className="card space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display font-semibold">Log work</h3>
        <div className="inline-flex gap-1 rounded-xl bg-blue/[.07] p-1">
          <button type="button" className={`tab !py-1.5 text-xs ${!general ? 'tab-on' : ''}`} onClick={() => setGeneral(false)}>Task work</button>
          <button type="button" className={`tab !py-1.5 text-xs ${general ? 'tab-on' : ''}`} onClick={() => setGeneral(true)}>General</button>
        </div>
      </div>

      {general ? (
        <>
          <p className="text-xs text-muted">Meetings, admin work, interviews: anything not tied to a task. It goes into section 10 or 11 of your weekly report.</p>
          <label className="block space-y-1.5">
            <span className="eyebrow">Goes in the report under</span>
            <select className="field" value={tag} onChange={(e) => setTag(e.target.value)}>
              {TAGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        </>
      ) : options.length === 0 ? (
        <p className="rounded-lg bg-sky px-3 py-2.5 text-xs text-muted">
          You can log against tasks you have accepted. You have none yet, so use <b>General</b> for now.
        </p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="eyebrow">Task</span>
              <select className="field" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
                <option value="">Choose a task…</option>
                {options.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="eyebrow">Activity</span>
              <select className="field" value={actId} disabled={!task} onChange={(e) => setActId(e.target.value)}>
                {acts.map(([id, a]) => <option key={id} value={id}>{a.title} ({Number(a.progress) || 0}%)</option>)}
              </select>
            </label>
          </div>
          {task && actId && (
            <div>
              <div className="flex items-baseline justify-between">
                <span className="eyebrow">Progress</span>
                <span className="font-mono text-sm">
                  {shown !== current && <span className="text-muted">{current}% → </span>}<b>{shown}%</b>
                </span>
              </div>
              <input type="range" min="0" max="100" step="5" value={shown} className="mt-1 w-full accent-blue"
                     onChange={(e) => setPct(Math.max(current, Number(e.target.value)))} />
              <p className="text-[11px] text-muted">
                Starts at where the activity stands now. A log can only move it forward; use the task's slider to lower it.
                {shown >= 100 && current < 100 && (task.createdBy === me.empId
                  ? ' This is your own task, so 100% is approved straight away.'
                  : ' 100% is sent to the task owner for approval.')}
              </p>
            </div>
          )}
        </>
      )}

      {(general || options.length > 0) && (
        <>
          <div className="space-y-1.5"><span className="eyebrow">Time spent</span><Minutes value={minutes} onChange={setMinutes} /></div>
          <label className="block space-y-1.5">
            <span className="eyebrow">Note</span>
            <textarea className="field min-h-[4.5rem]" maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)}
                      placeholder={general ? 'e.g. Attended the technical review with the vendor' : 'What did you do?'} />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {!general && <StarToggle on={star} onChange={setStar} />}
            <button className="btn-primary ml-auto" disabled={busy || (!general && !(taskId && actId))} onClick={save}>
              {busy ? 'Saving…' : 'Save entry'}
            </button>
          </div>
          {msg.text && (
            <p className={`rounded-lg px-3 py-2 text-xs ${msg.kind === 'ok' ? 'bg-ok/10 text-ok' : 'bg-bad/10 text-bad'}`}>{msg.text}</p>
          )}
        </>
      )}
    </div>
  );
}

/** One logged entry, read-only or editable. Exported for the team view. */
export function EntryRow({ e, tasks, onEdit, onDelete }) {
  const t = e.taskId ? tasks?.[e.taskId] : null;
  const a = t?.activities?.[e.actId];
  const moved = e.taskId && Number(e.pct) !== Number(e.from);
  return (
    <div className="flex flex-wrap items-start gap-3 border-b border-line py-3 last:border-0">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium leading-snug">
          {e.taskId
            ? <>{t?.title || 'A task'} <span className="text-muted">›</span> {a?.title || 'an activity'}</>
            : <Chip color="#0B4E8C">{e.tag === 'achievement' ? 'General · Key achievement' : 'General · Other matter'}</Chip>}
          {e.star && <span className="ml-1.5 text-warn" title="Key achievement">★</span>}
        </p>
        {e.note && <p className="mt-0.5 whitespace-pre-line text-xs leading-relaxed text-muted">{e.note}</p>}
      </div>
      <div className="flex items-center gap-3 font-mono text-xs">
        {moved && <span title="Progress moved by this entry">{e.from}% → {e.pct}%</span>}
        <span>{fmtMins(e.minutes)}</span>
        {onEdit && <button className="btn-ghost !px-2 !py-1 text-[11px]" onClick={onEdit}>Edit</button>}
        {onDelete && <button className="btn-ghost !px-2 !py-1 text-[11px] !text-bad" onClick={onDelete}>Delete</button>}
      </div>
    </div>
  );
}

function EditEntry({ me, date, entry, tasks, onDone }) {
  const [minutes, setMinutes] = useState(String(entry.minutes ?? ''));
  const [note, setNote] = useState(entry.note || '');
  const [star, setStar] = useState(!!entry.star);
  const [tag, setTag] = useState(entry.tag || 'achievement');
  const [pct, setPct] = useState(Number(entry.pct) || 0);
  const [canPct, setCanPct] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const t = entry.taskId ? tasks?.[entry.taskId] : null;
  const act = t?.activities?.[entry.actId];

  // The % is editable only while this entry's move is still the latest (C3),
  // or the entry moved nothing and the activity still stands where it left it.
  useEffect(() => {
    let live = true;
    if (!entry.taskId) return;
    if (entry.updId) dailyLogEffect(me, entry).then((r) => live && setCanPct(r === 'revert'));
    else setCanPct(t?.members?.[me.empId]?.state === 'accepted' && (Number(act?.progress) || 0) === Number(entry.pct));
    return () => { live = false; };
  }, [entry, me, t, act]);

  const save = async () => {
    // An edit may leave a task entry with no minutes or note (it still records
    // the move), so only the general-entry and range checks apply here.
    const e = entryError({ general: !entry.taskId, tag, taskId: entry.taskId, actId: entry.actId,
                           minutes: Number(minutes) || 0, note, pct: 0, from: 1 });
    if (e) { setErr(e); return; }
    setBusy(true); setErr('');
    try {
      await editDailyLog(me, date, entry, {
        minutes: Number(minutes) || 0, note, star, tag, pct: canPct ? pct : undefined
      });
      onDone();
    } catch (x) { setErr(x?.message?.includes('moved') ? x.message : 'Could not save those changes.'); setBusy(false); }
  };

  return (
    <div className="space-y-3 rounded-lg border border-blue/30 bg-blue/[.03] p-3">
      <p className="text-sm font-medium">
        {entry.taskId ? <>{t?.title} <span className="text-muted">›</span> {act?.title}</> : 'General entry'}
      </p>
      {entry.taskId ? (
        canPct ? (
          <div>
            <div className="flex items-baseline justify-between"><span className="eyebrow">Progress</span>
              <span className="font-mono text-sm">{entry.from}% → <b>{pct}%</b></span></div>
            <input type="range" min="0" max="100" step="5" value={pct} className="mt-1 w-full accent-blue"
                   onChange={(e) => setPct(Math.max(Number(entry.from) || 0, Number(e.target.value)))} />
          </div>
        ) : (
          <p className="text-[11px] text-muted">
            The % on this entry can't change any more, because the activity has moved since or you're no longer on the task.
            You can still correct the time and note.
          </p>
        )
      ) : (
        <select className="field" value={tag} onChange={(e) => setTag(e.target.value)}>
          {TAGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      )}
      <Minutes value={minutes} onChange={setMinutes} />
      <textarea className="field min-h-[4rem]" maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="flex flex-wrap items-center gap-2">
        {entry.taskId && <StarToggle on={star} onChange={setStar} />}
        <button className="btn-ghost ml-auto text-xs" onClick={onDone} disabled={busy}>Cancel</button>
        <button className="btn-primary text-xs" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </div>
      {err && <p className="rounded-lg bg-bad/10 px-3 py-2 text-xs text-bad">{err}</p>}
    </div>
  );
}

export default function MyDay({ me, logTarget }) {
  const today = isoDate();
  const [date, setDate] = useState(today);
  const mon = mondayOf(date);
  const week = useDbRange(`dailyLogs/${me.empId}`, mon, addDays(mon, 6));
  const tasks = useDb('tasks');
  const plan = useDb(`plans/${me.empId}`);
  const [editing, setEditing] = useState(null);
  const [del, setDel] = useState(null);        // { entry, effect }
  const entries = entriesOf(week?.[date]);

  useEffect(() => { setEditing(null); }, [date]);

  // Start on the activity you came here to log, else on your NOW activity from This Week.
  const start = useMemo(() => {
    if (logTarget?.taskId) return logTarget;
    if (!plan || !tasks) return null;
    const list = activeList(myActivities(tasks, me.empId, plan), plan, [], isoDate());
    const { now } = nowThen(list, plan);
    return now ? { taskId: now.taskId, actId: now.actId, at: 0 } : null;
  }, [logTarget, plan === null, tasks === null]); // eslint-disable-line react-hooks/exhaustive-deps

  const askDelete = async (entry) => {
    const effect = entry.taskId && entry.updId ? await dailyLogEffect(me, entry).catch(() => 'logOnly') : 'logOnly';
    setDel({ entry, effect });
  };
  const delBody = (() => {
    if (!del) return '';
    const { entry: e, effect } = del;
    const a = tasks?.[e.taskId]?.activities?.[e.actId]?.title || 'the activity';
    if (effect === 'revert') return `This also puts "${a}" back from ${e.pct}% to ${e.from}%, and your credit for that move is removed.`;
    if (e.updId) return `"${a}" stays at its current %, because it has moved since this entry or you're no longer on the task. Only the log entry is removed.`;
    return 'The entry is removed. No progress changes.';
  })();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div>
          <h2 className="font-display text-lg font-semibold">My Day</h2>
          <p className="text-xs text-muted">{fmtDay(date)}{date === today ? ' · today' : ''}</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <button className="btn-ghost !px-2.5 text-xs" onClick={() => setDate(addDays(date, -1))}>‹ Prev day</button>
          <input type="date" className="field !w-auto !py-1.5 text-xs" value={date} max={today}
                 onChange={(e) => e.target.value && setDate(e.target.value > today ? today : e.target.value)} />
          <button className="btn-ghost !px-2.5 text-xs" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}>Next day ›</button>
          <button className="btn-ghost !px-2.5 text-xs" disabled={date === today} onClick={() => setDate(today)}>Today</button>
        </div>
      </div>

      <DayMeter week={week} date={date} onPick={(d) => setDate(d > today ? today : d)} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <LogForm me={me} date={date} tasks={tasks} start={start} />
        <div className="card p-4">
          <h3 className="font-display font-semibold">Entries <span className="font-mono text-xs text-muted">{entries.length}</span></h3>
          {entries.length === 0 ? (
            <div className="mt-3"><Empty title="Nothing logged for this day yet." /></div>
          ) : (
            <div className="mt-1">
              {entries.map((e) => editing === e.id
                ? <EditEntry key={e.id} me={me} date={date} entry={e} tasks={tasks} onDone={() => setEditing(null)} />
                : <EntryRow key={e.id} e={e} tasks={tasks} onEdit={() => setEditing(e.id)} onDelete={() => askDelete(e)} />)}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog open={!!del} onClose={() => setDel(null)} danger title="Delete this entry?"
                     body={delBody} confirmLabel="Delete entry"
                     onConfirm={async () => { await deleteDailyLog(me, date, del.entry); }} />
    </div>
  );
}
