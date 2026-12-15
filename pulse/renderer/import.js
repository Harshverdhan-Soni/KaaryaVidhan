// ---------- Import activities from Excel (.xlsx / .csv) ----------
// Same columns as the "New activity" form. With the Work Log linked, new projects and
// activities go to the Work Log too (through the normal sync).
ui.imp = ui.imp || { stage: 'pick', update: false, file: '', parsed: null, err: '', result: null };

function impFindProject(name) {
  const n = KVImport.key(name);
  return D.projects.find((p) => !p.archived && KVImport.key(p.name) === n) || D.projects.find((p) => KVImport.key(p.name) === n) || null;
}
// what each row will do
function impPlan() {
  const st = ui.imp, items = (st.parsed && st.parsed.items) || [], seen = new Set();
  return items.map((it) => {
    const r = { it, action: '', projName: '', note: '' };
    if (it.issues.length) { r.action = 'error'; r.note = it.issues.join('; '); return r; }
    if (!it.project) { r.action = 'error'; r.note = 'Project is empty — pick it from the drop-down in the template'; return r; }
    const p = impFindProject(it.project);
    if (!p) { r.action = 'error'; r.projName = it.project; r.noProject = true; r.note = 'project not found — create it in the app first, then pick it from the template\'s drop-down'; return r; }
    if (p.archived) { r.action = 'error'; r.projName = p.name; r.note = 'project is archived — restore it first'; return r; }
    r.p = p; r.projName = p.name;
    const key = KVImport.key(r.projName) + '|' + KVImport.key(it.title);
    if (seen.has(key)) { r.action = 'skip'; r.note = 'repeated in the sheet'; return r; }
    seen.add(key);
    const ex = p && D.activities.find((a) => a.projectId === p.id && !a.archived && KVImport.key(a.title) === KVImport.key(it.title));
    if (ex) { r.a = ex; r.action = st.update ? 'update' : 'skip'; if (!st.update) r.note = 'already exists'; return r; }
    r.action = 'new';
    return r;
  });
}
function renderImport(body) {
  const st = ui.imp;
  let h = `<div class="fbox imp"><div class="fh">Import activities from Excel</div>
    <p class="muted" style="margin:.2em 0 .7em">Add many activities at once from an Excel sheet (.xlsx) or CSV. Use the template so the columns match the <i>New activity</i> form. Its Project column is a drop-down of your existing projects — activities can only be added to projects that already exist.</p>
    <div class="improw">${btn('imp-template', '⬇ Download template', 'sm')}${btn('imp-pick', st.file ? '📄 Choose another file…' : '📄 Choose Excel file…', 'sm pri')}${st.file ? `<span class="muted">${esc(st.file)}</span>` : ''}</div>
    <div class="improw">
      <label class="chk"><input type="checkbox" id="impUpd" data-imp="imp-upd"${st.update ? ' checked' : ''}> If an activity already exists (same name, same project), update it from the sheet</label>
      <span class="muted" style="font-size:.9em">Unticked: those rows are skipped and the existing activity stays as it is.</span>
    </div>`;
  if (st.err) h += `<div class="impmsg bad">${esc(st.err)}</div>`;
  if (st.result) h += `<div class="impmsg ok">${st.result}</div>`;
  if (st.parsed) {
    if (st.parsed.errors.length) h += `<div class="impmsg bad">${st.parsed.errors.map(esc).join('<br>')}</div>`;
    const plan = impPlan(), n = (k) => plan.filter((r) => r.action === k).length;
    const missing = [...new Set(plan.filter((r) => r.noProject).map((r) => r.projName))];
    if (plan.length) {
      h += `<div class="impsum"><b>${plan.length}</b> rows · <span class="ok">${n('new')} new</span>${n('update') ? ` · <span class="up">${n('update')} to update</span>` : ''}${n('skip') ? ` · ${n('skip')} skipped` : ''}${n('error') ? ` · <span class="bad">${n('error')} with problems</span>` : ''}</div>${missing.length ? `<div class="impmsg bad">Not imported — these projects don't exist in the app: <b>${missing.map(esc).join(', ')}</b>. Create the project first (or fix the name), then download a fresh template and pick it from the drop-down.</div>` : ''}
      <div class="imptbl"><table><thead><tr><th>Row</th><th>Project</th><th>Activity</th><th>Status</th><th>%</th><th>Due</th><th>Flags</th><th>Result</th></tr></thead><tbody>${plan.map((r) => `<tr class="${r.action}"><td>${r.it.line}</td><td>${esc(r.projName || r.it.project || '—')}</td><td>${esc(r.it.title || '—')}</td><td>${esc(r.it.status)}</td><td>${r.it.pct}</td><td>${r.it.due ? esc(r.it.due.split('-').reverse().join('/')) : ''}</td><td>${[r.it.urgent ? 'urgent' : '', r.it.unplanned ? 'new' : '', r.it.active ? '★' : ''].filter(Boolean).join(' ')}</td><td>${{ new: 'Add', update: 'Update', skip: 'Skip', error: 'Problem' }[r.action]}${r.note ? ` <span class="muted">— ${esc(r.note)}</span>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
    }
  }
  h += '</div>';
  body.innerHTML = h;
  const plan = st.parsed ? impPlan() : [], go = plan.filter((r) => r.action === 'new' || r.action === 'update').length;
  foot(typeof wlOn === 'function' && wlOn() ? 'New activities are also added to your KaaryaVidhan Work Log.' : 'Saved in Project Pulse.',
    btn('imp-cancel', 'Close') + (go ? btn('imp-go', `Import ${go} activit${go === 1 ? 'y' : 'ies'}`, 'pri') : ''));
}
function impApply() {
  const plan = impPlan(); let added = 0, updated = 0;
  for (const r of plan) {
    if (r.action !== 'new' && r.action !== 'update') continue;
    const it = r.it;
    const p = r.p;
    if (r.action === 'update') {
      const a = r.a;
      if (a.pct !== it.pct || a.status !== it.status) logProgress(a, { pct: it.pct, status: it.status, remark: 'Updated from Excel import' });
      if (it.objective) a.objective = it.objective;
      if (it.due) a.due = it.due;
      if (it.deps) a.deps = it.deps;
      if (it.remarks) a.remarks = it.remarks;
      if (it.urgent && !a.urgent) { a.urgent = true; a.urgentAt = Date.now(); }
      if (it.unplanned) a.unplanned = true;
      if (it.active !== null) a.focus = it.active && a.status !== 'Completed';
      updated++;
      continue;
    }
    const now = Date.now();
    const a = { id: uid(), projectId: p.id, title: it.title, objective: it.objective, status: it.status, pct: it.pct, remarks: it.remarks, due: it.due || null, deps: it.deps,
      unplanned: it.unplanned, urgent: it.urgent, urgentAt: it.urgent ? now + added : undefined, focus: !!it.active && it.status !== 'Completed',
      createdAt: now, updatedAt: now, completedAt: it.status === 'Completed' ? now : null };
    D.activities.push(a);
    D.log.push({ id: uid(), activityId: a.id, at: now, pctFrom: null, pctTo: a.pct, statusFrom: null, statusTo: a.status, remark: 'Added (Excel import)' });
    ui.open.add(p.id);
    added++;
  }
  save(); renderCard();
  return { added, updated };
}
async function importAction(a, el) {
  const st = ui.imp;
  switch (a) {
    case 'imp-upd': st.update = el.checked; renderTab(); return;
    case 'imp-cancel': ui.imp = { stage: 'pick', update: st.update, file: '', parsed: null, err: '', result: null }; showTab('projects'); return;
    case 'imp-template': {
      const bytes = KVImport.template(D.projects.filter((p) => !p.archived).map((p) => p.name));
      const r = W && W.saveSheet ? await W.saveSheet(bytes, 'Activities import template.xlsx') : { ok: false, error: 'Only available in the desktop app' };
      if (r.ok) toast('Template saved'); else if (!r.canceled) toast(r.error || 'Could not save');
      return;
    }
    case 'imp-pick': {
      const r = W && W.openSheet ? await W.openSheet() : { ok: false, error: 'Only available in the desktop app' };
      if (r.canceled) return;
      st.result = null; st.err = ''; st.parsed = null;
      if (!r.ok) { st.err = r.error; renderTab(); return; }
      st.file = r.name;
      try {
        const rows = /\.(csv|txt|tsv)$/i.test(r.name) ? KVImport.readCsv(new TextDecoder().decode(r.data)) : /\.xls$/i.test(r.name) ? (() => { throw new Error('Old .xls files can\'t be read — open it in Excel and Save As .xlsx (or CSV).'); })() : await KVImport.readXlsx(r.data.buffer.slice(r.data.byteOffset, r.data.byteOffset + r.data.byteLength));
        st.parsed = KVImport.parse(rows);
      } catch (e) { st.err = 'Could not read that file: ' + e.message; }
      renderTab(); return;
    }
    case 'imp-go': {
      const res = impApply();
      st.parsed = null; st.file = '';
      st.result = `Imported ✓ <b>${res.added}</b> added${res.updated ? `, <b>${res.updated}</b> updated` : ''}.`;
      toast(`Imported ${res.added + res.updated} activities`);
      renderTab(); return;
    }
  }
}
