/**
 * "Import from Work Log" (decision C6): open the file the Work Log's "Export for KaaryaVidhan" button gives you,
 * confirm where each Work Log project goes, then import. Importing again updates and never duplicates.
 */
import { useMemo, useState } from 'react';
import { ref, get, update } from 'firebase/database';
import { db } from '../lib/firebase';
import { useAuthed } from '../lib/auth';
import { useDb } from '../lib/useDb';
import { Modal } from '../components/ui';
import { parseExport, suggest, buildImport, myTasks, canAddActivities } from '../lib/wlImport';

export default function WorkLogImport({ me, open, onClose }) {
  const { role } = useAuthed();
  const who = useMemo(() => ({ ...me, role: role || 'employee' }), [me, role]);
  const tasks = useDb('tasks', open);
  const [file, setFile] = useState(null);       // parsed export
  const [dec, setDec] = useState(null);         // decisions per Work Log project
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);

  const close = () => { setFile(null); setDec(null); setErr(''); setDone(null); setBusy(false); onClose(); };
  const mine = useMemo(() => myTasks(tasks, me.empId), [tasks, me.empId]);

  const pick = async (e) => {
    setErr(''); setDone(null);
    const f = e.target.files?.[0]; if (!f) return;
    try {
      const x = parseExport(await f.text());
      setFile(x); setDec(suggest(x.state, tasks || {}, who));
    } catch (ex) { setErr(ex.message); setFile(null); }
    e.target.value = '';
  };

  const logsPer = useMemo(() => {
    const m = {}; for (const l of file?.state.dailyLogs || []) m[l.projectId] = (m[l.projectId] || 0) + 1; return m;
  }, [file]);

  const setProject = (pid, value) => {
    const p = file.state.projects.find((x) => x.id === pid);
    const d = value === 'skip' ? { mode: 'skip' } : value === 'new' ? { mode: 'new' } : { mode: 'task', taskId: value };
    d.acts = {};
    const t = d.mode === 'task' ? tasks[d.taskId] : null;
    for (const a of p.activities || []) {
      if (d.mode !== 'task') d.acts[a.id] = d.mode === 'new' ? 'new' : 'skip';
      else d.acts[a.id] = suggest({ ...file.state, projects: [{ ...p }] }, { [d.taskId]: t }, who)[pid]?.acts?.[a.id] || 'skip';
    }
    setDec({ ...dec, [pid]: d });
  };
  const setAct = (pid, aid, value) => setDec({ ...dec, [pid]: { ...dec[pid], acts: { ...dec[pid].acts, [aid]: value } } });

  const run = async () => {
    setBusy(true); setErr('');
    try {
      const [t, g, plan, wraps] = await Promise.all(['tasks', 'groups', `plans/${me.empId}`, `wrapups/${me.empId}`].map((p) => get(ref(db, p)).then((s) => s.val())));
      const r = buildImport(file.state, dec, { tasks: t || {}, groups: g || {}, plan: plan || {}, wrapMondays: new Set(Object.keys(wraps || {})), me: who });
      if (Object.keys(r.structure).length) await update(ref(db), r.structure);
      if (Object.keys(r.content).length) await update(ref(db), r.content);
      setDone(r);
    } catch (ex) {
      setErr(`Import stopped: ${ex.message}. Nothing after that point was written; you can run it again.`);
    }
    setBusy(false);
  };

  const s = file?.state;
  return (
    <Modal open={open} onClose={close} title="Import from Work Log" wide>
      {!file && !done && (
        <div className="space-y-3 text-sm">
          <p>In the Work Log, press <b>Export for KaaryaVidhan</b> (top right). Then choose that file here.</p>
          <p className="text-xs text-muted">You will see where each Work Log project goes before anything is written. Importing again later updates what it brought and never duplicates.</p>
          <input type="file" accept=".json,application/json" onChange={pick} className="block text-sm" aria-label="Work Log export file" />
        </div>
      )}
      {err && <p className="mt-3 rounded-lg bg-bad/10 px-3 py-2 text-sm text-bad">{err}</p>}

      {file && !done && (
        <div className="space-y-3 text-sm">
          <p className="text-xs text-muted">
            {file.email && <>From <b>{file.email}</b> · </>}{s.projects.length} projects · {s.dailyLogs.length} log entries · {s.generalNotes.length} notes ·
            {' '}{Object.keys(s.weekData).length} weeks of wrap-ups · {s.commitments.length} commitments
          </p>
          <p className="text-xs">Choose where each project goes. Tasks you already work on keep their KaaryaVidhan progress; a new own task brings the Work Log’s %.</p>
          <div className="space-y-2">
            {s.projects.map((p) => {
              const d = dec[p.id] || { mode: 'skip', acts: {} };
              const t = d.mode === 'task' ? tasks?.[d.taskId] : null;
              const canNew = t && canAddActivities(t, who);
              return (
                <div key={p.id} className="rounded-lg border border-line p-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{p.name}</span>
                    <span className="text-[11px] text-muted">{(p.activities || []).length} activities · {logsPer[p.id] || 0} entries{p.active === false ? ' · archived' : ''}</span>
                    <select className="field ml-auto !w-auto max-w-[18rem] !py-1 text-xs" aria-label={`Where ${p.name} goes`}
                            value={d.mode === 'task' ? d.taskId : d.mode} onChange={(e) => setProject(p.id, e.target.value)}>
                      <option value="new">New task of my own</option>
                      <option value="skip">Skip</option>
                      <optgroup label="Add to a task I work on">
                        {mine.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
                      </optgroup>
                    </select>
                  </div>
                  {d.mode === 'task' && (
                    <div className="mt-2 space-y-1 border-l-2 border-line pl-3">
                      {(p.activities || []).map((a) => (
                        <div key={a.id} className="flex flex-wrap items-center gap-2 text-xs">
                          <span>{a.name} <span className="text-muted">({Math.round(Number(a.pct) || 0)}%)</span></span>
                          <select className="field ml-auto !w-auto max-w-[16rem] !py-0.5 text-xs" aria-label={`Where ${a.name} goes`}
                                  value={d.acts[a.id] || 'skip'} onChange={(e) => setAct(p.id, a.id, e.target.value)}>
                            {Object.entries(t?.activities || {}).map(([id, x]) => <option key={id} value={id}>{x.title}</option>)}
                            <option value="new" disabled={!canNew}>New activity{canNew ? '' : ' (only the task’s creator can add)'}</option>
                            <option value="skip">Skip</option>
                          </select>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-xs text-muted">Wrap-ups come across only for weeks you have not started in KaaryaVidhan. Entries of skipped activities are left out.</p>
          <div className="flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => { setFile(null); setDec(null); }} disabled={busy}>Choose another file</button>
            <button className="btn-primary" onClick={run} disabled={busy || !tasks}>{busy ? 'Importing…' : 'Import'}</button>
          </div>
        </div>
      )}

      {done && (
        <div className="space-y-2 text-sm">
          <p className="font-medium">Imported.</p>
          <ul className="list-disc pl-5 text-xs">
            <li>{done.counts.tasks} new tasks of your own, {done.counts.activities} new activities</li>
            <li>{done.counts.logs} log entries and {done.counts.notes} notes{done.counts.skippedLogs ? ` (${done.counts.skippedLogs} entries of skipped activities left out)` : ''}</li>
            <li>{done.counts.commitments} commitments, {done.counts.weeks} weeks of wrap-ups</li>
          </ul>
          {done.problems.length > 0 && (
            <div className="rounded-lg bg-warn/10 px-3 py-2 text-xs">
              {done.problems.map((x, i) => <p key={i}>{x}</p>)}
            </div>
          )}
          <div className="flex justify-end"><button className="btn-primary" onClick={close}>Close</button></div>
        </div>
      )}
    </Modal>
  );
}
