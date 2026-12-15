import { useMemo, useState } from 'react';
import { useDb } from '../lib/useDb';
import { isoDate, addDays, mondayOf, fmtDay } from '../lib/daylog';
import { STATUS_LABEL } from '../lib/report';
import { reviewReport } from '../lib/weeklyDb';
import { downloadReport } from '../lib/docx';
import { Avatar, Chip, Empty } from '../components/ui';
import TeamLogs, { visiblePeople } from './TeamLogs';
import { ReportView, STATUS_COLOR } from './Report';

const fmtWhen = (ms) => (ms ? new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const parse = (r) => { try { return r?.current ? JSON.parse(r.versions?.[r.current]?.json || 'null') : null; } catch { return null; } };

/** One person's row: the status of their report for the week. Drafts are never visible here. */
function PersonRow({ emp, mon, sel, onPick }) {
  const r = useDb(`reports/${emp.empId}/${mon}`);
  const st = r?.status;
  return (
    <button type="button" onClick={() => r?.current && onPick(emp)} disabled={!r?.current}
            className={`flex w-full items-center gap-2 border-b border-line px-1 py-2 text-left last:border-0 ${sel ? 'bg-sky' : r?.current ? 'hover:bg-sky' : ''}`}>
      <Avatar emp={emp} size={26} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm">{emp.name}</span>
        <span className="block font-mono text-[10px] text-muted">{emp.empId}{emp.designation ? ` · ${emp.designation}` : ''}</span>
      </span>
      {st ? <Chip color={STATUS_COLOR[st]} solid={st !== 'approved'}>{STATUS_LABEL[st]}</Chip>
        : <span className="text-[11px] text-muted">not submitted</span>}
    </button>
  );
}

/** A submitted report, read only, with approve / send back. */
function Review({ me, emp, mon }) {
  const r = useDb(`reports/${emp.empId}/${mon}`);
  const m = parse(r);
  const [remark, setRemark] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!m) return <Empty title="Loading…" />;
  const act = async (status) => {
    if (status === 'returned' && !remark.trim()) { setErr('Say what needs to change, so they can fix it.'); return; }
    setBusy(true); setErr('');
    try { await reviewReport(me, emp.empId, mon, status, remark); setRemark(''); }
    catch { setErr('Could not save that. You may not review this person\'s report.'); }
    finally { setBusy(false); }
  };
  const versions = Object.keys(r.versions || {}).length;
  return (
    <div className="space-y-3">
      <div className="card space-y-2 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-display font-semibold">{emp.name}</h3>
          <Chip color={STATUS_COLOR[r.status]} solid>{STATUS_LABEL[r.status]}</Chip>
          <span className="text-[11px] text-muted">
            submitted {fmtWhen(r.submittedAt)}{versions > 1 ? ` · version ${versions}` : ''}
          </span>
          <button className="btn-ghost ml-auto !px-2 !py-1 text-[11px]" onClick={() => downloadReport(m, emp.name)}>Download Word</button>
        </div>
        {r.review && (
          <p className="text-[11px] text-muted">
            Last review {fmtWhen(r.review.at)} by {r.review.by}{r.review.remark ? `: “${r.review.remark}”` : ''}
          </p>
        )}
        {r.status !== 'returned' && (
          <>
            <textarea className="field min-h-[3rem] text-xs" maxLength={2000} value={remark} onChange={(e) => setRemark(e.target.value)}
                      placeholder="Remark (needed to send it back; optional when approving)" />
            <div className="flex flex-wrap justify-end gap-1.5">
              <button className="btn-ghost text-xs !text-bad" disabled={busy} onClick={() => act('returned')}>Send back for changes</button>
              {r.status !== 'approved' && <button className="btn-primary text-xs" disabled={busy} onClick={() => act('approved')}>Approve</button>}
            </div>
            {r.status === 'approved' && <p className="text-[11px] text-muted">Approved reports are locked for the employee. Sending it back unlocks it.</p>}
          </>
        )}
        {r.status === 'returned' && <p className="text-[11px] text-muted">Waiting for them to make changes and resubmit.</p>}
        {err && <p className="text-xs text-bad">{err}</p>}
      </div>
      <div className="card p-4"><ReportView m={m} /></div>
    </div>
  );
}

function TeamReportsBody({ me, role, employees }) {
  const today = isoDate();
  const [mon, setMon] = useState(mondayOf(today));
  const [sel, setSel] = useState(null);
  const [q, setQ] = useState('');
  const people = useMemo(() => visiblePeople(employees, me, role), [employees, me, role]);
  const shown = people.filter((e) => !q || `${e.name} ${e.empId}`.toLowerCase().includes(q.toLowerCase()));
  const selEmp = sel && employees?.[sel];
  const go = (m) => { setMon(m); setSel(null); };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <p className="text-xs text-muted">Week of {fmtDay(mon)} · reports appear here once submitted</p>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <input className="field !w-44 !py-1.5 text-xs" placeholder="Search people" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn-ghost !px-2.5 text-xs" onClick={() => go(addDays(mon, -7))}>‹ Prev week</button>
          <button className="btn-ghost !px-2.5 text-xs" disabled={mon >= mondayOf(today)} onClick={() => go(addDays(mon, 7))}>Next week ›</button>
          <button className="btn-ghost !px-2.5 text-xs" disabled={mon === mondayOf(today)} onClick={() => go(mondayOf(today))}>This week</button>
        </div>
      </div>
      {people.length === 0 ? <Empty title="Nobody reports to you, so there are no reports to review." /> : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,5fr)]">
          <div className="card self-start p-3">
            {shown.map((e) => <PersonRow key={e.empId} emp={e} mon={mon} sel={sel === e.empId} onPick={(x) => setSel(x.empId)} />)}
          </div>
          <div>{selEmp ? <Review key={`${sel}-${mon}`} me={me} emp={selEmp} mon={mon} /> : <div className="card p-6"><Empty title="Pick a submitted report to read and review it." /></div>}</div>
        </div>
      )}
    </div>
  );
}

/** The "Team" tab: daily logs and weekly reports of the people you may see. */
export default function Team(props) {
  const [mode, setMode] = useState('logs');
  return (
    <div className="space-y-3">
      <div className="inline-flex gap-1 rounded-xl bg-blue/[.07] p-1">
        <button className={`tab !py-1.5 text-xs ${mode === 'logs' ? 'tab-on' : ''}`} onClick={() => setMode('logs')}>Daily logs</button>
        <button className={`tab !py-1.5 text-xs ${mode === 'reports' ? 'tab-on' : ''}`} onClick={() => setMode('reports')}>Weekly reports</button>
      </div>
      {mode === 'logs' ? <TeamLogs {...props} /> : <TeamReportsBody {...props} />}
    </div>
  );
}
