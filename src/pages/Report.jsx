import { useEffect, useMemo, useState } from 'react';
import { useDb } from '../lib/useDb';
import {
  buildReport, reportProblems, polishPrompt, parsePolish, applyPolish, sameReport,
  TABLES, SUMMARY_ROWS, OVERALL, STATUS_LABEL
} from '../lib/report';
import { RESOURCE_TYPES, projectOf } from '../lib/weekly';
import { saveReportDraft, deleteReportDraft, submitReport } from '../lib/weeklyDb';
import { downloadReport } from '../lib/docx';
import { Chip, ConfirmDialog, Empty } from '../components/ui';

export const STATUS_COLOR = { draft: '#5A7391', submitted: '#0B4E8C', returned: '#D93025', approved: '#1F8A4C' };
const fmtWhen = (ms) => (ms ? new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

/* ------------------------------ the report view ----------------------------- */

function Cell({ value, onChange, edit, wide }) {
  if (!edit) return <>{String(value || '').split('\n').map((l, i) => <span key={i}>{i > 0 && <br />}{l}</span>)}</>;
  return <textarea className={`field min-h-[2.4rem] !px-1.5 !py-1 text-xs ${wide ? 'min-w-[14rem]' : 'min-w-[6rem]'}`}
                   value={value || ''} onChange={(e) => onChange(e.target.value)} rows={Math.min(6, Math.max(1, Math.ceil(String(value || '').length / 40)))} />;
}

/**
 * The report laid out like the Word file. Read only for reviewers; editable
 * (every cell, rows added or removed) for the employee's draft.
 */
export function ReportView({ m, edit = false, onChange }) {
  const set = (fn) => { const n = structuredClone(m); fn(n); onChange(n); };
  const lines = (list) => (list || []).join('\n');
  return (
    <div className="space-y-5 text-sm">
      <div className="text-center">
        <h3 className="font-display text-lg font-bold">Weekly Work Report</h3>
        <p className="text-xs text-muted">From {m.from} To {m.to}</p>
      </div>
      <div className="grid gap-2 text-xs sm:grid-cols-3">
        {[['project', 'Project name'], ['member', 'Member name'], ['designation', 'Designation']].map(([k, l]) => (
          <label key={k} className="block space-y-1"><span className="eyebrow">{l}</span>
            {edit ? <input className="field !py-1 text-xs" value={m[k] || ''} onChange={(e) => set((n) => { n[k] = e.target.value; })} />
              : <p className="font-medium">{m[k] || '—'}</p>}
          </label>
        ))}
      </div>

      {TABLES.map(([key, num, title, heads, numbered]) => (
        <section key={key}>
          <h4 className="mb-1.5 font-display text-sm font-semibold">{num}. {title}</h4>
          {m[key].length === 0 && !edit ? <p className="text-xs text-muted">Nil</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[36rem] border-collapse text-left text-xs">
                <thead><tr className="bg-blue/[.08]">
                  {numbered && <th className="border border-line px-1.5 py-1 font-semibold">#</th>}
                  {heads.map((h) => <th key={h} className="border border-line px-1.5 py-1 font-semibold">{h}</th>)}
                  {edit && <th className="w-8 border border-line" />}
                </tr></thead>
                <tbody>
                  {m[key].map((row, i) => (
                    <tr key={i} className="align-top">
                      {numbered && <td className="border border-line px-1.5 py-1 font-mono">{i + 1}</td>}
                      {heads.map((h, c) => (
                        <td key={h} className={`border border-line px-1.5 py-1 ${key === 'ongoing' && c === 2 && !edit
                          ? ({ Completed: 'text-ok font-semibold', 'In Progress': 'text-warn font-semibold', 'Not Started': 'text-bad font-semibold' }[row[c]] || '') : ''}`}>
                          <Cell edit={edit} value={row[c]} wide={c === heads.length - 1} onChange={(v) => set((n) => { n[key][i][c] = v; })} />
                        </td>
                      ))}
                      {edit && (
                        <td className="border border-line text-center">
                          <button className="text-bad" title="Remove this row" onClick={() => set((n) => { n[key].splice(i, 1); })}>×</button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              {edit && <button className="btn-ghost mt-1 !px-2 !py-1 text-[11px]" onClick={() => set((n) => { n[key].push(heads.map(() => '')); })}>+ Add row</button>}
            </div>
          )}
          {key === 'challenges' && (
            <section className="mt-5">
              <h4 className="mb-1.5 font-display text-sm font-semibold">5. Resource Requirements</h4>
              <table className="w-full border-collapse text-left text-xs">
                <thead><tr className="bg-blue/[.08]">{['Resource type', 'Details', 'Justification', 'Priority'].map((h) => <th key={h} className="border border-line px-1.5 py-1 font-semibold">{h}</th>)}</tr></thead>
                <tbody>
                  {RESOURCE_TYPES.map((cat) => (
                    <tr key={cat} className="align-top">
                      <td className="border border-line px-1.5 py-1 font-medium">{cat}</td>
                      {['details', 'justification', 'priority'].map((k) => (
                        <td key={k} className="border border-line px-1.5 py-1">
                          <Cell edit={edit} value={m.resources[cat]?.[k]} onChange={(v) => set((n) => { n.resources[cat] = { ...n.resources[cat], [k]: v }; })} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </section>
      ))}

      {[['achievements', '10. Key Achievements of the Week'], ['other', '11. Any Other Matter for Discussion/Guidance']].map(([k, t]) => (
        <section key={k}>
          <h4 className="mb-1.5 font-display text-sm font-semibold">{t}</h4>
          {edit
            ? <><textarea className="field min-h-[4rem] text-xs" value={lines(m[k])}
                          onChange={(e) => set((n) => { n[k] = e.target.value.split('\n'); })} />
                <p className="text-[11px] text-muted">One point per line.</p></>
            : m[k].filter(Boolean).length ? <ul className="list-disc space-y-0.5 pl-5 text-xs">{m[k].filter(Boolean).map((x, i) => <li key={i}>{x}</li>)}</ul>
              : <p className="text-xs text-muted">Nil</p>}
        </section>
      ))}

      <section>
        <h4 className="mb-1.5 font-display text-sm font-semibold">12. Summary</h4>
        <table className="w-full border-collapse text-left text-xs">
          <tbody>
            <tr className="align-top">
              <td className="w-48 border border-line bg-blue/[.08] px-1.5 py-1 font-semibold">Overall Progress</td>
              <td className="border border-line px-1.5 py-1">
                {edit ? (
                  <div className="flex flex-wrap gap-1">
                    {OVERALL.map((o) => (
                      <button key={o} type="button" className={`tab !py-1 text-[11px] ${m.overall === o ? 'tab-on' : ''}`}
                              onClick={() => set((n) => { n.overall = o; })}>{o}</button>
                    ))}
                  </div>
                ) : OVERALL.map((o) => `${o === m.overall ? '☒' : '☐'} ${o}`).join('   ')}
              </td>
            </tr>
            {SUMMARY_ROWS.map(([k, l]) => (
              <tr key={k} className="align-top">
                <td className="border border-line bg-blue/[.08] px-1.5 py-1 font-semibold">{l}</td>
                <td className="border border-line px-1.5 py-1"><Cell edit={edit} wide value={m.summary[k]} onChange={(v) => set((n) => { n.summary[k] = v; })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="text-xs text-muted">Submitted by: {m.submitted} · Date: {m.date}</p>
    </div>
  );
}

/* --------------------------------- Gemini --------------------------------- */

const KEY_LS = 'kv-gemini-key', MODEL_LS = 'kv-gemini-model';
const ls = {
  get: (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } },
  set: (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* private mode */ } }
};
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/models';
function geminiError(e) {
  const m = String(e?.message || e || '');
  if (/API key not valid|API_KEY_INVALID|permission/i.test(m)) return 'Google did not accept the API key. Check it in Google AI Studio and paste it again.';
  if (/quota|RESOURCE_EXHAUSTED|429/i.test(m)) return 'The free-tier limit for this model is used up for now. Wait a minute, or pick another model.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Could not reach Google. Check your internet connection and try again.';
  if (/JSON/.test(m)) return "Gemini's answer was not in the expected format. Press the button again.";
  return m || 'Something went wrong.';
}
async function geminiJson(url, key, body) {
  const r = await fetch(url, { method: body ? 'POST' : 'GET', headers: { 'x-goog-api-key': key, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || `HTTP ${r.status}`);
  return j;
}

/** Gemini wording. The key stays in this browser (localStorage), never in Firebase. */
function GeminiBox({ m, notes, onPolished, disabled }) {
  const [key, setKey] = useState(ls.get(KEY_LS));
  const [editing, setEditing] = useState(false);
  const [draftKey, setDraftKey] = useState('');
  const [models, setModels] = useState(null);
  const [model, setModel] = useState(ls.get(MODEL_LS));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!key) return;
    geminiJson(`${GEMINI}?pageSize=200`, key).then((j) => {
      const ms = (j.models || []).filter((x) => /gemini/.test(x.name) && /flash/.test(x.name)
        && (x.supportedGenerationMethods || []).includes('generateContent')
        && !/image|tts|audio|live|embedding|vision|thinking|computer/.test(x.name))
        .map((x) => ({ name: x.name.replace(/^models\//, ''), label: x.displayName || x.name }));
      const score = (n) => (parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)/) || [0, 0])[1]) || 0) * 10 - (/lite/.test(n) ? 3 : 0) - (/preview|exp/.test(n) ? 5 : 0);
      setModels(ms);
      setModel((cur) => {
        const pick = ms.some((x) => x.name === cur) ? cur : [...ms].sort((a, b) => score(b.name) - score(a.name))[0]?.name || '';
        ls.set(MODEL_LS, pick); return pick;
      });
      setErr(ms.length ? '' : 'No Gemini Flash models are available for this key.');
    }).catch((e) => { setModels([]); setErr(geminiError(e)); });
  }, [key]);

  const run = async () => {
    setBusy(true); setErr('');
    try {
      const j = await geminiJson(`${GEMINI}/${encodeURIComponent(model)}:generateContent`, key, {
        contents: [{ role: 'user', parts: [{ text: polishPrompt(m, notes) }] }],
        generationConfig: { temperature: 0.3, responseMimeType: 'application/json' }
      });
      const c = j.candidates?.[0];
      const text = (c?.content?.parts || []).map((p) => p.text || '').join('');
      if (!text) throw new Error(`Gemini returned an empty answer${c?.finishReason ? ` (${c.finishReason})` : ''}. Try again.`);
      await onPolished(applyPolish(m, parsePolish(text), model));
    } catch (e) { setErr(geminiError(e)); } finally { setBusy(false); }
  };

  if (!key || editing) {
    return (
      <details className="rounded-lg bg-sky p-3 text-xs" open={editing}>
        <summary className="cursor-pointer font-medium">Optional: improve the wording with Gemini (free)</summary>
        <p className="mt-2 text-muted">
          Gemini rewrites your raw notes into formal remarks, and drafts key achievements, major deliverables and focus for next week
          where you left them empty. Nothing else changes. Create a free key at{' '}
          <a className="underline" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">aistudio.google.com/apikey</a>.
          It is kept only in this browser, never in KaaryaVidhan's database.
        </p>
        <p className="mt-2 rounded-md bg-warn/10 px-2 py-1.5 text-warn">
          On Google's free tier, what you send may be used by Google to improve its products. Only this report and this week's notes are sent. Check that this is acceptable for your work.
        </p>
        <div className="mt-2 flex gap-1.5">
          <input type="password" className="field !py-1 text-xs" autoComplete="off" spellCheck={false} placeholder="Paste key (starts with AIza…)"
                 value={draftKey} onChange={(e) => setDraftKey(e.target.value.trim())} aria-label="Gemini API key" />
          <button className="btn-primary !py-1 text-xs" disabled={!draftKey} onClick={() => { ls.set(KEY_LS, draftKey); setKey(draftKey); setDraftKey(''); setEditing(false); setModels(null); }}>Save key</button>
          {key && <button className="btn-ghost !py-1 text-xs" onClick={() => setEditing(false)}>Cancel</button>}
        </div>
        {err && <p className="mt-2 text-bad">{err}</p>}
      </details>
    );
  }
  return (
    <div className="rounded-lg bg-sky p-3 text-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-medium">Gemini wording</span>
        <select className="field !w-auto !py-1 text-xs" aria-label="Gemini model" value={model}
                onChange={(e) => { setModel(e.target.value); ls.set(MODEL_LS, e.target.value); }}>
          {models?.length ? models.map((x) => <option key={x.name} value={x.name}>{x.label}</option>)
            : <option value={model}>{models === null ? 'Loading models…' : model || 'No models'}</option>}
        </select>
        <button className="btn-primary !py-1 text-xs" disabled={busy || disabled || !model || !m.ongoing.length} onClick={run}>
          {busy ? 'Writing…' : m.polish ? 'Rewrite with Gemini' : 'Improve wording with Gemini'}
        </button>
        <button className="btn-ghost ml-auto !py-1 text-[11px]" onClick={() => setEditing(true)}>Change API key</button>
        <button className="btn-ghost !py-1 text-[11px]" onClick={() => { ls.set(KEY_LS, ''); setKey(''); }}>Forget key</button>
      </div>
      {m.polish && <p className="mt-1.5 text-muted">Wording by {m.polish.model} on {fmtWhen(m.polish.at)}. Check it before you submit; you can edit any of it.</p>}
      {err && <p className="mt-1.5 text-bad">{err}</p>}
    </div>
  );
}

/* --------------------------------- the panel -------------------------------- */

export default function ReportPanel({ me, monday, week }) {
  const { wrap, from, to, logs, ctx, auto } = week;
  const sub = useDb(`reports/${me.empId}/${monday}`);
  const stored = useMemo(() => { try { return wrap.report?.json ? JSON.parse(wrap.report.json) : null; } catch { return null; } }, [wrap.report?.json]);
  const [m, setM] = useState(stored);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(null);       // 'rebuild' | 'submit' | 'discard'
  const [msg, setMsg] = useState('');
  useEffect(() => { if (!dirty) setM(stored); }, [stored]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setDirty(false); setMsg(''); }, [monday]);

  const status = sub?.status || 'draft';
  const approved = status === 'approved';
  const current = useMemo(() => { try { return sub?.current ? JSON.parse(sub.versions?.[sub.current]?.json || 'null') : null; } catch { return null; } }, [sub]);
  const shown = approved ? current : m;
  const problems = reportProblems(m);
  const changedSinceSubmit = current && m && !sameReport(current, m);

  // The week's notes per project, for Gemini.
  const notes = useMemo(() => {
    const out = {};
    for (const l of logs) {
      if (!l.taskId || l.date < from || l.date > to) continue;
      const t = ctx.tasks[l.taskId]; if (!t) continue;
      const label = projectOf(l.taskId, t, ctx.groups).label;
      (out[label] = out[label] || []).push({ date: l.date, activity: t.activities?.[l.actId]?.title || '', pct: l.pct, note: l.note || '' });
    }
    return out;
  }, [logs, from, to, ctx.tasks, ctx.groups]);

  const persist = async (next) => { setBusy(true); try { await saveReportDraft(me, monday, next); setM(next); setDirty(false); } finally { setBusy(false); } };
  const build = () => persist(buildReport({ wrap, auto, emp: me, from, to }));
  const submit = async () => {
    setBusy(true);
    try {
      if (dirty) await saveReportDraft(me, monday, m);
      await submitReport(me, monday, m);
      setDirty(false);
      setMsg(status === 'draft' ? 'Submitted. Your manager can now see it.' : 'Resubmitted.');
    } catch { setMsg('Could not submit. If it was approved meanwhile, it can no longer change.'); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <Chip color={STATUS_COLOR[status]} solid>{STATUS_LABEL[status]}</Chip>
        <p className="min-w-[16rem] flex-1 text-xs text-muted">
          {status === 'draft' && 'Only you can see this until you submit it.'}
          {status === 'submitted' && <>Submitted {fmtWhen(sub.submittedAt)}. You can still edit and resubmit until it is approved.</>}
          {status === 'returned' && <>Sent back {fmtWhen(sub.review?.at)}. Make the changes and resubmit.</>}
          {approved && <>Approved {fmtWhen(sub.review?.at)}. It can no longer change.</>}
          {changedSinceSubmit && !approved && <b className="ml-1 text-warn">Your draft has changes that are not submitted yet.</b>}
        </p>
        {sub?.review?.remark && (status === 'returned' || status === 'submitted' || approved) && (
          <p className={`w-full rounded-lg px-3 py-2 text-xs ${status === 'returned' ? 'bg-bad/10 text-bad' : 'bg-sky'}`}>
            <b>{status === 'returned' ? 'Remark: ' : 'Earlier remark: '}</b>{sub.review.remark}
          </p>
        )}
      </div>

      {!shown ? (
        <div className="card p-6">
          <Empty title={auto.ongoing.length ? 'Build the report from your wrap-up. You can polish and edit it before you submit.' : 'Nothing logged against a task in this period yet, so there is nothing to report.'}
                 action={auto.ongoing.length ? <button className="btn-primary" disabled={busy} onClick={build}>Build report</button> : null} />
        </div>
      ) : (
        <>
          {!approved && (
            <div className="flex flex-wrap items-center gap-2">
              <button className="btn-ghost text-xs" disabled={busy} onClick={() => setAsk('rebuild')}>Rebuild from wrap-up</button>
              {dirty && <button className="btn-primary text-xs" disabled={busy} onClick={() => persist(m)}>Save changes</button>}
              {dirty && <button className="btn-ghost text-xs" onClick={() => { setM(stored); setDirty(false); }}>Undo changes</button>}
              <span className="text-[11px] text-muted">{dirty ? 'Unsaved changes' : 'Saved'}</span>
            </div>
          )}
          {!approved && <GeminiBox m={m} notes={notes} disabled={busy} onPolished={persist} />}

          <div className="card p-4">
            <ReportView m={shown} edit={!approved} onChange={(n) => { setM(n); setDirty(true); }} />
          </div>

          <div className="card flex flex-wrap items-center gap-2 p-4">
            <button className="btn-ghost text-xs" onClick={() => downloadReport(shown)}>Download Word (.docx)</button>
            {!approved && (
              <>
                {problems.length > 0 && <p className="text-xs text-warn">{problems.join(' ')}</p>}
                <button className="btn-primary ml-auto text-xs" disabled={busy || problems.length > 0 || (status === 'submitted' && !changedSinceSubmit && !dirty)}
                        onClick={() => setAsk('submit')}>
                  {status === 'draft' ? 'Submit report' : 'Resubmit'}
                </button>
              </>
            )}
            {msg && <p className="w-full text-xs text-ok">{msg}</p>}
          </div>
          {status === 'draft' && !approved && (
            <button className="btn-ghost text-[11px] !text-bad" onClick={() => setAsk('discard')}>Discard this draft</button>
          )}
        </>
      )}

      <ConfirmDialog open={ask === 'rebuild'} onClose={() => setAsk(null)} title="Rebuild from the wrap-up?"
                     body="The report is filled again from your wrap-up and logs. Edits and Gemini wording in this draft are replaced. What you already submitted is not affected."
                     confirmLabel="Rebuild" onConfirm={build} />
      <ConfirmDialog open={ask === 'submit'} onClose={() => setAsk(null)} title={status === 'draft' ? 'Submit this report?' : 'Resubmit this report?'}
                     body="Your manager, the Centre Head and admins will see exactly what is shown here. You can keep editing and resubmit until it is approved."
                     confirmLabel={status === 'draft' ? 'Submit' : 'Resubmit'} onConfirm={submit} />
      <ConfirmDialog open={ask === 'discard'} onClose={() => setAsk(null)} danger title="Discard this draft?"
                     body="The report draft is deleted. Your wrap-up and logs stay, so you can build it again." confirmLabel="Discard"
                     onConfirm={async () => { await deleteReportDraft(me, monday); setM(null); setDirty(false); }} />
    </div>
  );
}
