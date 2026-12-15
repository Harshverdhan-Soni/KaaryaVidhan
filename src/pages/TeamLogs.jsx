import { useMemo, useState } from 'react';
import { useDb, useDbRange } from '../lib/useDb';
import { isoDate, addDays, mondayOf, fmtMins, fmtDay, entriesOf, dayMinutes, meter, DAY_TARGET_MIN } from '../lib/daylog';
import { Avatar, Empty } from '../components/ui';
import { DayMeter, EntryRow } from './MyDay';

const LEVEL_COLOR = { ok: '#1F8A4C', mid: '#E8801A', low: '#D93025', off: '#5A7391' };

/**
 * Whose logs this person may read, matching the /dailyLogs read rule: an admin
 * or someone with "view all" (the Centre Head) sees everyone; a manager sees
 * their direct reports. Inactive staff are left out.
 */
export function visiblePeople(employees, me, role) {
  const all = Object.values(employees || {}).filter((e) => e.active !== false && e.empId !== me.empId);
  const list = role === 'admin' || me.viewAll === true ? all : all.filter((e) => e.managerId === me.empId);
  return list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
}

/** One person's row: hours per working day, read live for this week only. */
function PersonWeek({ emp, mon, today, sel, onPick }) {
  const week = useDbRange(`dailyLogs/${emp.empId}`, mon, addDays(mon, 6));
  const days = [0, 1, 2, 3, 4].map((i) => addDays(mon, i));
  const total = days.reduce((s, d) => s + dayMinutes(week?.[d]), 0);
  return (
    <tr className="border-b border-line last:border-0">
      <td className="py-2 pr-3">
        <span className="flex items-center gap-2">
          <Avatar emp={emp} size={26} />
          <span className="min-w-0">
            <span className="block truncate text-sm">{emp.name}</span>
            <span className="block font-mono text-[10px] text-muted">{emp.empId}{emp.designation ? ` · ${emp.designation}` : ''}</span>
          </span>
        </span>
      </td>
      {days.map((d) => {
        const m = dayMinutes(week?.[d]), fut = d > today;
        const lv = fut ? 'off' : meter(m, d).level;
        const on = sel?.empId === emp.empId && sel?.date === d;
        return (
          <td key={d} className="px-1 py-2 text-center">
            <button type="button" onClick={() => onPick(emp, d)} disabled={fut}
                    className={`w-full rounded-lg px-1 py-1.5 font-mono text-xs ${on ? 'bg-sky ring-1 ring-blue/40' : 'hover:bg-sky'}`}
                    title={`${emp.name}, ${fmtDay(d)}: ${fmtMins(m)}`}>
              <span style={{ color: fut ? undefined : LEVEL_COLOR[lv] }}>{fut && !m ? '–' : `${Math.round(m / 6) / 10}h`}</span>
            </button>
          </td>
        );
      })}
      <td className="py-2 pl-2 text-right font-mono text-xs">
        {fmtMins(total)}
        <span className="block text-[10px] text-muted">of {(DAY_TARGET_MIN * 5) / 60} h</span>
      </td>
    </tr>
  );
}

/** Read-only view of one person's day. */
function PersonDay({ emp, date, tasks }) {
  const mon = mondayOf(date);
  const week = useDbRange(`dailyLogs/${emp.empId}`, mon, addDays(mon, 6));
  const entries = entriesOf(week?.[date]);
  return (
    <div className="card space-y-3 p-4">
      <div className="flex items-center gap-2">
        <Avatar emp={emp} size={30} />
        <div>
          <p className="font-display font-semibold">{emp.name}</p>
          <p className="text-xs text-muted">{fmtDay(date)} · read only</p>
        </div>
      </div>
      <DayMeter week={week} date={date} compact />
      {entries.length === 0
        ? <p className="text-xs text-muted">Nothing logged for this day.</p>
        : <div>{entries.map((e) => <EntryRow key={e.id} e={e} tasks={tasks} />)}</div>}
    </div>
  );
}

export default function TeamLogs({ me, role, employees }) {
  const today = isoDate();
  const [mon, setMon] = useState(mondayOf(today));
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(null);            // { empId, date }
  const tasks = useDb('tasks');
  const people = useMemo(() => visiblePeople(employees, me, role), [employees, me, role]);
  const shown = people.filter((e) => !q || `${e.name} ${e.empId} ${e.department || ''}`.toLowerCase().includes(q.toLowerCase()));
  const selEmp = sel && employees?.[sel.empId];
  const scope = role === 'admin' || me.viewAll === true ? 'Everyone' : 'Your direct reports';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div>
          <h2 className="font-display text-lg font-semibold">Team logs</h2>
          <p className="text-xs text-muted">{scope} · week of {fmtDay(mon)} · read only</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <input className="field !w-48 !py-1.5 text-xs" placeholder="Search people" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn-ghost !px-2.5 text-xs" onClick={() => { setMon(addDays(mon, -7)); setSel(null); }}>‹ Prev week</button>
          <button className="btn-ghost !px-2.5 text-xs" disabled={mon >= mondayOf(today)} onClick={() => { setMon(addDays(mon, 7)); setSel(null); }}>Next week ›</button>
          <button className="btn-ghost !px-2.5 text-xs" disabled={mon === mondayOf(today)} onClick={() => { setMon(mondayOf(today)); setSel(null); }}>This week</button>
        </div>
      </div>

      {people.length === 0 ? (
        <Empty title="Nobody reports to you, so there are no logs to show here." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="card overflow-x-auto p-4">
            <table className="w-full min-w-[34rem] text-left">
              <thead>
                <tr className="border-b border-line">
                  <th className="eyebrow py-2 font-normal">Person</th>
                  {[0, 1, 2, 3, 4].map((i) => (
                    <th key={i} className="eyebrow py-2 text-center font-normal">{fmtDay(addDays(mon, i)).split(' ')[0]}</th>
                  ))}
                  <th className="eyebrow py-2 text-right font-normal">Week</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((e) => (
                  <PersonWeek key={e.empId} emp={e} mon={mon} today={today} sel={sel}
                              onPick={(emp, d) => setSel({ empId: emp.empId, date: d })} />
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[11px] text-muted">Click a day to read that person's entries. Green is a full 8-hour day, orange at least 4 hours.</p>
          </div>
          {selEmp
            ? <PersonDay emp={selEmp} date={sel.date} tasks={tasks} />
            : <Empty title="Pick a person and a day to see what they logged." />}
        </div>
      )}
    </div>
  );
}
