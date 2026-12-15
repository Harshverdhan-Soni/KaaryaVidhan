// Project Pulse — the dashboard panel: This week, Projects, History, Report, Settings, and the add / edit forms.
let dTab = 'week', dOpts = {};
const ui = { open: new Set(), pick: null, form: null, showArch: false, histN: 8, rpt: null, confirm: null, last: null };

const TITLES = { dlog: 'DAILY LOG', week: 'THIS WEEK', projects: 'PROJECTS', history: 'HISTORY', report: 'WEEKLY REPORT', settings: 'SETTINGS', import: 'IMPORT FROM EXCEL', add: 'ADD', edit: 'EDIT', check: 'CHECK-IN', welcome: 'WELCOME' };
function defaultTab() {
  if (D.flags.welcome && !D.projects.length) return 'welcome';
  return typeof checkinDue === 'function' && checkinDue() ? 'check' : 'week';
}
function showTab(tab, opts = {}) {
  if (tab === 'check' && !opts.mode) { const due = typeof checkinDue === 'function' ? checkinDue() : null; opts = { ...opts, mode: due ? due.kind : 'plan' }; }
  ui.dirty = false;
  if (tab !== dTab) $('dBody').scrollTop = 0;   // a different tab opens at its top
  dTab = tab; dOpts = opts; ui.pick = null; ui.confirm = null;
  if (tab === 'add') ui.form = { kind: opts.kind || 'activity', projectId: opts.projectId || null, activityId: opts.activityId || null, forWeek: opts.forWeek || thisWeek() };
  if (tab === 'edit') ui.form = { ...opts };
  if (tab === 'report') ui.rpt = null;
  if (opts.focusProj) ui.open.add(opts.focusProj);
  if (opts.focusAct) { const a = act(opts.focusAct); if (a) ui.open.add(a.projectId); }
  renderTab();
  if (opts.focusAct || opts.focusProj) setTimeout(() => { const el = document.querySelector(`[data-aid="${opts.focusAct}"], [data-pid="${opts.focusProj}"]`); if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 60);
  // "Show" on a banner: scroll to the commitments it talks about and make them blink
  if (opts.focusCids && opts.focusCids.length) {
    const flash = (blink) => {
      const els = opts.focusCids.map((id) => document.querySelector(`#dBody [data-cid="${id}"]`)).filter(Boolean);
      if (!els.length) return;
      els[0].scrollIntoView({ block: 'center', behavior: 'smooth' });
      if (blink) els.forEach((el) => { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 3200); });
    };
    setTimeout(() => flash(true), 120);
    setTimeout(() => flash(false), 520);   // again once the panel has finished sliding open
  }
}
// Background refreshes (the 30-second tick, Work Log syncs) must never rebuild the panel while you're typing in it.
const isEditable = (el) => !!el && (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !/^(button|submit|checkbox|radio|range)$/i.test(el.type)) || el.isContentEditable);
function holdPanel() {
  if (ui.act) return false;                                       // you clicked something in the panel: show the result
  if (dTab === 'add' || dTab === 'edit') return true;             // a form is open
  if (dTab === 'dlog' && ui.dlog && ui.dlog.edit) return true;     // editing a log entry
  const el = document.activeElement;
  if (el && $('drawer').contains(el) && isEditable(el)) return true;   // you're typing in it
  return !!ui.dirty;                                              // you've typed something not saved yet
}
function renderTab(passive) {
  if (!D) return;
  if (passive === true && holdPanel()) { renderSlideTab(); return; }
  if (passive !== true) ui.dirty = false;
  const due = typeof checkinDue === 'function' ? checkinDue() : null;
  $('tabCheck').hidden = !due && dTab !== 'check';
  $('tabCheck').textContent = due ? due.short : 'Check-in';
  $('tabCheck').classList.toggle('on', dTab === 'check');
  document.querySelectorAll('.dtab[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === dTab || (dTab === 'add' && b.dataset.tab === 'projects' && false)));
  $('dTitle').textContent = TITLES[dTab] || '';
  const body = $('dBody'), keep = body.scrollTop;
  $('dSum').innerHTML = ''; $('dBtns').innerHTML = '';
  ({ dlog: renderDlog, week: renderWeek, projects: renderProjects, history: renderHistory, report: renderReport, settings: renderSettings, import: (b) => renderImport(b), add: renderForm, edit: renderForm, check: renderCheck, welcome: renderWelcome }[dTab] || renderWeek)(body);
  body.scrollTop = keep;
  renderSlideTab();
}
document.querySelectorAll('.dtab[data-tab]').forEach((b) => (b.onclick = () => showTab(b.dataset.tab)));
$('tabCheck').onclick = () => showTab('check');
const foot = (sum, btns) => { $('dSum').innerHTML = sum || ''; $('dBtns').innerHTML = btns || ''; };
const btn = (act, label, cls = '', extra = '') => `<button type="button" class="dbtn ${cls}" data-act="${act}" ${extra}>${label}</button>`;

// ---------- commitment row ----------
function cRow(c, { actions = true, review = false } = {}) {
  const done = c.status !== 'pending';
  const slip = (c.carry || 0) >= 2;
  const a = c.activityId && act(c.activityId);
  const deps = c.deps || (a && a.deps) || '';
  const meta = [
    c.deliverable ? `<span>→ ${esc(c.deliverable)}</span>` : '',
    `<span class="due ${dueClass(c.target, done)}">${done ? 'target ' + dShort(c.target) : dueText(c.target)}</span>`,
    c.carry ? `<span class="carry ${slip ? 'hot' : ''}" title="Carried over ${c.carry} time${c.carry > 1 ? 's' : ''} from earlier weeks">↻ ${c.carry}× carried</span>` : '',
    deps ? `<span title="Dependencies">⛓ ${esc(deps)}</span>` : '',
    done ? `<span class="st ${c.status}">${C_STATUS[c.status].toUpperCase()}${c.reason ? ' · ' + esc(REASON_LABEL[c.reason] || c.reason) : ''}${c.note ? ' — ' + esc(c.note) : ''}</span>` : '',
    !done && !review && c.forWeek === thisWeek() && !touched(c) && new Date().getDay() >= 3 ? '<span class="st partial">NOT TOUCHED YET</span>' : '',
  ].join('');
  let btns = '';
  if (actions) {
    btns = done
      ? `<button type="button" class="rb" data-act="c-undo" data-id="${c.id}" title="Back to pending">undo</button>`
      : `<button type="button" class="rb ok" data-act="c-res" data-s="done" data-id="${c.id}">✓ Done</button>
         <button type="button" class="rb part${ui.pick && ui.pick.id === c.id && ui.pick.s === 'partial' ? ' sel' : ''}" data-act="c-pick" data-s="partial" data-id="${c.id}">◐ Partly</button>
         <button type="button" class="rb no${ui.pick && ui.pick.id === c.id && ui.pick.s === 'missed' ? ' sel' : ''}" data-act="c-pick" data-s="missed" data-id="${c.id}">✕ Missed</button>
         ${review ? '' : `<button type="button" class="rb def${ui.pick && ui.pick.id === c.id && ui.pick.s === 'deferred' ? ' sel' : ''}" data-act="c-pick" data-s="deferred" data-id="${c.id}" title="Push to next week">⏭ Defer</button>`}`;
    if (!review) btns += `<button type="button" class="rb ico" data-act="c-edit" data-id="${c.id}" title="Edit">✎</button>`;
  }
  let reasons = '';
  if (actions && ui.pick && ui.pick.id === c.id) {
    const p = ui.pick;
    reasons = `<div class="reasons"><span class="lbl">${p.s === 'deferred' ? 'Why defer?' : 'Reason'}</span>
      ${REASONS.map(([k, l]) => `<button type="button" class="rchip${p.reason === k ? ' on' : ''}" data-act="c-reason" data-r="${k}">${l}</button>`).join('')}
      <input type="text" id="pickNote" placeholder="note (optional)" maxlength="200" value="${esc(p.note || '')}">
      ${p.s !== 'deferred' ? `<label><input type="checkbox" id="pickCarry" ${p.carry !== false ? 'checked' : ''}> carry over to ${c.forWeek < thisWeek() ? 'this' : 'next'} week</label>` : ''}
      <button type="button" class="dbtn pri sm" data-act="c-confirm">Save</button><button type="button" class="link" data-act="c-cancel">cancel</button></div>`;
  }
  return `<div class="crow ${c.status}${slip && !done ? ' slip' : ''}" style="--k:${cColor(c)}" data-cid="${c.id}">
    <div class="cmain"><div class="ct" title="${esc(cTitle(c))}">${esc(cTitle(c))}</div><div class="cmeta">${meta}</div></div>
    <div class="cbtns">${btns}</div>${reasons}</div>`;
}
function ringSvg(done, part, total) {
  const R = 40, C = 2 * Math.PI * R, f1 = total ? done / total : 0, f2 = total ? part / total : 0;
  return `<svg class="ring" viewBox="0 0 100 100" role="img" aria-label="${done} of ${total} commitments done">
    <circle class="bg" cx="50" cy="50" r="${R}"/>
    ${f1 + f2 > 0 ? `<circle cx="50" cy="50" r="${R}" stroke="rgb(255,190,40)" stroke-dasharray="${C * (f1 + f2)} ${C}" transform="rotate(-90 50 50)" stroke-linecap="round" opacity=".8"/>` : ''}
    ${f1 > 0 ? `<circle cx="50" cy="50" r="${R}" stroke="rgb(57,255,159)" stroke-dasharray="${C * f1} ${C}" transform="rotate(-90 50 50)" stroke-linecap="round" style="filter:drop-shadow(0 0 4px rgba(57,255,159,.8))"/>` : ''}
    <text x="50" y="49" font-size="22">${done}/${total}</text><text x="50" y="66" font-size="10" fill="rgba(214,224,255,.62)">DONE</text></svg>`;
}
function weekCounts(cs) {
  const n = (s) => cs.filter((c) => c.status === s).length;
  return { total: cs.filter((c) => c.status !== 'deferred').length, done: n('done'), partial: n('partial'), missed: n('missed'), pending: n('pending'), deferred: n('deferred') };
}

// Mon–Fri hours logged this week, each against 8 h
function dayStrip(wk) {
  const today = ymd(new Date());
  const cols = [0, 1, 2, 3, 4].map((i) => {
    const d = addDays(wk, i), m = dayMins(d), fut = d > today, lv = fut ? 'dm-fut' : dayLevel(m, d);
    return `<div class="dsd ${lv}${d === today ? ' dm-now' : ''}" title="${parseYmd(d).toDateString().slice(0, 10)}: ${fmtHM(m)} logged${fut ? '' : m >= DAY_TARGET_MIN ? ' ✓' : ` · ${fmtHM(DAY_TARGET_MIN - m)} short of 8 h`}">
      <span class="dsc"><i style="height:${Math.min(100, Math.round(100 * m / DAY_TARGET_MIN))}%"></i></span><b>${'MTWTF'[i]}</b><small>${fut && !m ? '–' : Math.round(m / 6) / 10 + 'h'}</small></div>`;
  }).join('');
  return `<div class="daystrip" title="Hours logged each working day (target 8 h)">${cols}</div>`;
}

// ---------- THIS WEEK ----------
function renderWeek(body) {
  const wk = thisWeek(), next = addDays(wk, 7);
  const cs = weekCommitments(wk).sort((x, y) => (x.status === 'pending' ? 0 : 1) - (y.status === 'pending' ? 0 : 1) || (x.target || '').localeCompare(y.target || ''));
  const k = weekCounts(cs);
  const old = overdueWeekItems();
  const nx = weekCommitments(next);
  const slips = cs.filter((c) => c.status === 'pending' && c.carry >= 2).length;
  const unplanned = D.activities.filter((a) => a.unplanned && a.createdAt >= parseYmd(wk).getTime()).length;
  let h = `<div class="wkhead">${ringSvg(k.done, k.partial, k.total)}
    <div class="wkstats"><div class="big">${weekLabel(wk)}<small>${k.total ? Math.round(100 * k.done / k.total) + '% of the plan done' : 'nothing planned yet'}</small></div>
      <div class="pills"><span class="pill c">${k.pending} pending</span><span class="pill ok">${k.done} done</span><span class="pill warn">${k.partial} partly</span><span class="pill bad">${k.missed} missed</span>${k.deferred ? `<span class="pill">${k.deferred} deferred</span>` : ''}${slips ? `<span class="pill bad">${slips} slipped 2×+</span>` : ''}${unplanned ? `<span class="pill plain">${unplanned} new assignment${unplanned > 1 ? 's' : ''} this week</span>` : ''}</div></div>
    ${dayStrip(wk)}<div class="dbtns">${btn('commit', '+ Commit')}</div></div>`;
  if (ui.form && ui.form.inline === 'week') h += formHtml();
  if (old.length) h += `<div class="dsec hot">Left over from earlier weeks <b>${old.length}</b><span class="grow"></span>${btn('go-check', 'Mark them now', 'warn sm')}</div>` + old.map((c) => cRow(c)).join('');
  // the activities you're working on (★ Active in Projects), highest "work on next" score first
  const actives = activeOrder();
  const manual = !!(D.queue && D.queue.length);
  h += `<div class="dsec">Active activities <b>${actives.length}</b> <span class="muted" style="letter-spacing:.04em;text-transform:none">${actives.length > 1 ? (manual ? '· in your order — use ▲ ▼ to change' : '· by score — use ▲ ▼ to set your own order') : ''}</span><span class="grow"></span>${manual ? `<button type="button" class="link" data-act="q-reset" title="Forget your order and sort by score again">sort by score</button>` : ''}${btn('go-projects', '★ Choose in Projects', 'sm')}</div>`;
  const noDue = actives.filter((a) => !a.due && a.status !== 'Completed'), late = actives.filter((a) => ['over', 'risk'].includes(dueInfo(a).kind));
  if (noDue.length || late.length) h += `<div class="duenudge">${noDue.length ? `<span>📅 <b>${noDue.length}</b> active ${noDue.length > 1 ? 'activities have' : 'activity has'} no due date — click <b>＋ due date</b> on ${noDue.length > 1 ? 'each' : 'it'}</span>` : ''}${late.length ? `<span class="bad">⚠ <b>${late.length}</b> overdue or at risk</span>` : ''}</div>`;
  h += actives.length ? `<div class="qlist" id="qList">${(() => { const nu = actives.filter((x) => !x.urgent); return actives.map((a) => activeRow(a, a.urgent ? -1 : nu.indexOf(a), nu.length)).join(''); })()}</div>`
    : `<div class="empty2">Mark the activities you're working on with <b>☆ Active</b> in each project, and they'll all be listed here. ${btn('go-projects', 'Open Projects', 'sm')}</div>`;
  const open = cs.filter((c) => c.status === 'pending'), marked = cs.filter((c) => c.status !== 'pending');
  h += `<div class="dsec">Commitments still open <b>${open.length}</b> <span class="muted">of ${cs.length}</span></div>`;
  h += open.length ? open.map((c) => cRow(c)).join('') : cs.length ? '<div class="muted" style="font-size:.85em;padding:.2em .7em">All this week\'s commitments are marked ✓</div>' : `<div class="empty2">No commitments for this week yet. ${btn('commit', '+ Add one', 'sm')} or ${btn('plan-this', 'plan the week', 'sm')}</div>`;
  if (marked.length) {
    h += `<div class="dsec"><button type="button" class="link" data-act="toggle-marked">${ui.showMarked ? '▾' : '▸'} Already marked this week</button> <b>${marked.length}</b> <span class="muted">${k.done} done · ${k.partial} partly · ${k.missed} missed${k.deferred ? ` · ${k.deferred} deferred` : ''}</span></div>`;
    if (ui.showMarked) h += marked.map((c) => cRow(c)).join('');
  }
  if (nx.length) h += `<div class="dsec">Planned for next week · ${weekLabel(next)} <b>${nx.length}</b></div>` + nx.map((c) => cRow(c)).join('');
  body.innerHTML = h;
  foot(`<b>${k.done}</b> of <b>${k.total}</b> kept${k.pending ? ` · <b>${k.pending}</b> still open` : ''}${old.length ? ` · <span class="warnt">${old.length} unmarked from earlier weeks</span>` : ''}`,
    btn('plan-next', 'Plan next week') + btn('report', 'Weekly report', 'pri'));
}

// "Work on this": puts the activity on the card as Work on next (a pin), until you unpin it or complete it
function pinBtn(a) {
  const on = D.pin && D.pin.activityId === a.id;
  return `<button type="button" class="rb workon${on ? ' on' : ''}" data-act="a-pin" data-id="${a.id}" title="${on ? 'This is on the card now — click to let the score choose again' : 'Show this on the card as Work on next'}">${on ? '📌 On the card' : '▶ Work on this'}</button>`;
}
function activeRow(a, i = 0, n = 1) {
  const p = proj(a.projectId), s = scoreOf(a), c = s.commitment, stale = staleDays(a.updatedAt);
  const tag = c ? `<span class="due ${dueClass(c.target)}">committed · ${dueText(c.target)}</span>${c.carry ? ` <span class="carry ${c.carry >= 2 ? 'hot' : ''}">↻ ${c.carry}×</span>` : ''}` : '<span class="muted">not committed this week</span>';
  const now = cur && cur.first && cur.first.a.id === a.id, then = cur && cur.second && cur.second.a.id === a.id;
  const di = dueInfo(a);
  const dueB = di.kind === 'none' ? `<button type="button" class="dueb none" data-act="due-open" data-id="${a.id}" title="Set a due date">＋ due date</button>`
    : di.kind === 'done' ? '' : `<button type="button" class="dueb ${di.kind}" data-act="due-open" data-id="${a.id}" title="${di.eta ? `On the last 2 weeks' pace it would finish around ${dDay(di.eta)}. ` : ''}Due ${dDay(a.due)} — click to change">${di.label}</button>`;
  const extra = dueB + (di.slips ? ` <span class="slip ${di.slips >= 2 ? 'hot' : ''}" title="Due date moved ${di.slips} time${di.slips > 1 ? 's' : ''}">moved ${di.slips}×</span>` : '') + (a.deps ? ` <span class="muted" title="Dependencies">⛓ ${esc(a.deps)}</span>` : '');
  const chips = ui.dueOpen === a.id ? `<div class="duechips">${dueChips().map(([l, d]) => `<button type="button" class="rb" data-act="due-set" data-id="${a.id}" data-d="${d}">${l} · ${dShort(d)}</button>`).join('')}<input type="date" class="duepick" data-due="${a.id}" value="${a.due || ''}">${a.due ? `<button type="button" class="link" data-act="due-set" data-id="${a.id}" data-d="">clear</button>` : ''}</div>` : '';
  return `<div class="arow2 act q ${ST_KEY[a.status]}${now ? ' isnow' : ''}" style="--k:${projColor(p)}" data-aid="${a.id}" data-q="${a.id}">
    <span class="mv">${i < 0 ? '<span class="mvurg" title="Urgent items stay on top, newest first. Untick Urgent (Edit) to move it.">⚡</span>' : n > 1 ? `<button type="button" class="mvb" data-act="q-up" data-id="${a.id}" title="Move up"${i === 0 ? ' disabled' : ''}>▲</button><button type="button" class="mvb" data-act="q-down" data-id="${a.id}" title="Move down"${i === n - 1 ? ' disabled' : ''}>▼</button>` : ''}</span>
    <div class="atitle"><b title="${esc(fullTitle(a))}">${now ? '<span class="qtag now">NOW</span>' : then ? '<span class="qtag then">THEN</span>' : ''}${a.urgent ? '<span class="flag urg lead">urgent</span>' : ''}<span class="pdot"></span>${esc(p.name)} <span class="muted">·</span> ${esc(a.title)}</b><small class="cmeta">${extra} ${tag} <span class="${stale > D.settings.neglectDays ? 'warnt' : ''}">· updated ${ago(a.updatedAt)}</span></small>${chips}</div>
    <span class="stp ${ST_KEY[a.status]}">${a.status}</span>
    <div class="pbar">${typeof a.pct === 'number' ? `<i><i style="width:${a.pct}%"></i></i>${a.pct}%` : '<span class="muted">—</span>'}</div>
    <div class="abtns"><span class="mono muted" title="Work-on-next score">${s.total}</span>
      ${pinBtn(a)}
      <button type="button" class="rb" data-act="a-log" data-id="${a.id}">Log</button>
      ${c ? '' : `<button type="button" class="rb" data-act="a-commit" data-id="${a.id}" title="Commit to it this week">Commit</button>`}
      <button type="button" class="rb ico on" data-act="a-focus" data-id="${a.id}" title="Active — click to remove from this list">★</button></div></div>`;
}

// ---------- PROJECTS ----------
function renderProjects(body) {
  const list = D.projects.filter((p) => ui.showArch || !p.archived);
  const negs = D.projects.filter((p) => projectStats(p).neglect);
  let h = '';
  if (ui.form && ui.form.inline === 'projects') h += formHtml();
  if (!D.projects.length) h += `<div class="empty2">No projects yet. ${btn('add-project', '+ Add a project', 'sm')}</div>`;
  for (const p of list) {
    const s = projectStats(p), open = ui.open.has(p.id);
    h += `<div class="prj${open ? ' open' : ''}${s.neglect ? ' neg' : ''}${p.archived ? ' arch' : ''}" style="--k:${projColor(p)}" data-pid="${p.id}">
      <div class="phead" data-act="p-toggle" data-id="${p.id}">
        <div class="pname"><svg class="chev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg><b>${esc(p.name)}</b><span class="role">${esc(p.role)}</span>${p.priority && p.priority !== 'None' ? `<span class="prio ${p.priority}">${p.priority}</span>` : ''}${p.archived ? '<span class="prio">archived</span>' : ''}</div>
        <div class="pnums"><span><b>${s.open.length}</b> open</span>${s.open.filter((a) => a.focus).length ? `<span class="act-n">★ <b>${s.open.filter((a) => a.focus).length}</b> active</span>` : ''}<span><b>${s.done}</b> done</span><span><b>${D.commitments.filter((c) => c.status === 'pending' && c.forWeek <= thisWeek() && s.acts.some((a) => a.id === c.activityId)).length}</b> committed</span></div>
        <div class="pbar">${s.avg === null ? '<span class="muted">avg —</span>' : `<i><i style="width:${s.avg}%"></i></i>${s.avg}%`}</div>
        <div class="plast${s.neglect ? ' neg' : ''}" title="Last progress update">${s.neglect ? `⚠ untouched ${s.stale} days` : 'updated ' + ago(s.last)}</div>
      </div>`;
    if (open) {
      const acts = D.activities.filter((a) => a.projectId === p.id && (ui.showArch || !a.archived)).sort((x, y) => (x.status === 'Completed') - (y.status === 'Completed') || (y.updatedAt || 0) - (x.updatedAt || 0));
      h += `<div class="pacts">${acts.map((a) => `<div class="arow2 ${ST_KEY[a.status]}" data-aid="${a.id}">
          <div class="atitle"><b title="${esc(a.title)}">${esc(a.title)}${a.archived ? '<span class="flag" style="background:#555;color:#ddd">archived</span>' : ''}${a.unplanned ? '<span class="flag new">new</span>' : ''}${a.urgent ? '<span class="flag urg">urgent</span>' : ''}</b><small>${esc(a.remarks || a.objective || '')}</small></div>
          <span class="stp ${ST_KEY[a.status]}">${a.status}</span>
          <div class="pbar">${typeof a.pct === 'number' ? `<i><i style="width:${a.pct}%"></i></i>${a.pct}%` : '<span class="muted">—</span>'}</div>
          <div class="abtns"><span class="plast" title="Last update">${ago(a.updatedAt)}</span>
            ${a.status !== 'Completed' && !a.archived ? `<button type="button" class="rb star${a.focus ? ' on' : ''}" data-act="a-focus" data-id="${a.id}" title="${a.focus ? 'Active: listed under This week — click to remove' : 'Mark as active (I\'m working on it)'}">${a.focus ? '★ Active' : '☆ Active'}</button>` : ''}
            ${a.status !== 'Completed' && !a.archived && proj(a.projectId) && !proj(a.projectId).archived ? pinBtn(a) : ''}
            ${a.status !== 'Completed' ? `<button type="button" class="rb" data-act="a-log" data-id="${a.id}">Log</button><button type="button" class="rb" data-act="a-commit" data-id="${a.id}" title="Commit to this in this week">Commit</button>` : ''}
            <button type="button" class="rb ico" data-act="a-edit" data-id="${a.id}" title="Edit">✎</button></div></div>`).join('') || '<div class="muted">No activities yet.</div>'}
        <div class="dbtns">${btn('add-activity', '+ Activity', 'sm', `data-id="${p.id}"`)}${btn('p-edit', 'Edit project', 'sm', `data-id="${p.id}"`)}</div></div>`;
    }
    h += '</div>';
  }
  body.innerHTML = h;
  const arch = D.projects.filter((p) => p.archived).length + D.activities.filter((a) => a.archived && !proj(a.projectId)?.archived).length;
  foot(`<b>${D.projects.filter((p) => !p.archived).length}</b> active projects · <b>${D.activities.filter(isOpenAct).length}</b> open activities${negs.length ? ` · <span class="warnt">⚠ ${negs.length} neglected (&gt;${D.settings.neglectDays} days)</span>` : ''}`,
    (arch ? btn('arch', ui.showArch ? 'Hide archived' : `Show archived (${arch})`) : '') + btn('go-import', '⬆ Import Excel', '', 'title="Add many activities at once from an Excel sheet"') + btn('add-project', '+ Project') + btn('add-activity', '+ Activity', 'pri'));
}

// ---------- HISTORY ----------
function renderHistory(body) {
  const n = ui.histN, wk = thisWeek();
  const weeks = Array.from({ length: n }, (_, i) => addDays(wk, -7 * (n - 1 - i)));
  const rows = weeks.map((w) => ({ w, ...weekCounts(weekCommitments(w)) }));
  const max = Math.max(4, ...rows.map((r) => r.total + r.deferred));
  const Wd = 560, Hh = 170, bw = Wd / n, base = Hh - 26;
  const sy = (v) => (v / max) * (base - 14);
  let bars = '';
  rows.forEach((r, i) => {
    const x = i * bw + bw * 0.2, w = bw * 0.6; let y = base;
    for (const [v, col] of [[r.done, '57,255,159'], [r.partial, '255,190,40'], [r.missed, '255,70,100'], [r.deferred, '150,165,200'], [r.pending, '0,229,255']]) {
      if (!v) continue; const hh = sy(v); y -= hh;
      bars += `<rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="3" fill="rgba(${col},${col === '0,229,255' ? '.35' : '.85'})"/>`;
    }
    const lab = r.total ? `${r.done}/${r.total}` : '–';
    bars += `<text x="${x + w / 2}" y="${y - 4}" font-size="11" text-anchor="middle" fill="${r.w === wk ? 'rgb(0,229,255)' : 'rgba(242,246,255,.85)'}">${lab}</text>`;
    bars += `<text x="${x + w / 2}" y="${Hh - 8}" font-size="10" text-anchor="middle">${dShort(r.w)}</text>`;
  });
  const all = D.commitments.filter((c) => c.forWeek >= weeks[0] && c.forWeek <= wk);
  const made = all.filter((c) => c.status !== 'deferred' && c.forWeek < wk).length, kept = all.filter((c) => c.status === 'done' && c.forWeek < wk).length;
  const misses = all.filter((c) => ['partial', 'missed', 'deferred'].includes(c.status));
  const rc = REASONS.map(([k, l]) => [l, misses.filter((c) => c.reason === k).length]);
  const noReason = misses.filter((c) => !c.reason).length; if (noReason) rc.push(['No reason given', noReason]);
  const rmax = Math.max(1, ...rc.map((x) => x[1]));
  // most slipped: the longest carry chains
  const chains = {};
  for (const c of D.commitments) { const o = c.origin || c.id; chains[o] = Math.max(chains[o] || 0, c.carry || 0); }
  const slipped = Object.entries(chains).filter(([, v]) => v >= 1).sort((a, b) => b[1] - a[1]).slice(0, 4)
    .map(([o, v]) => { const c = D.commitments.filter((x) => (x.origin || x.id) === o).sort((a, b) => b.madeAt - a.madeAt)[0]; return { c, v }; });
  body.innerHTML = `<div class="hgrid">
    <div class="card2"><h4>Commitments kept vs made · last ${n} weeks</h4><svg class="hchart" viewBox="0 0 ${Wd} ${Hh}">${bars}</svg>
      <div class="legend"><span><i style="background:rgb(57,255,159)"></i>done</span><span><i style="background:rgb(255,190,40)"></i>partly</span><span><i style="background:rgb(255,70,100)"></i>missed</span><span><i style="background:rgb(150,165,200)"></i>deferred</span><span><i style="background:rgba(0,229,255,.4)"></i>still open</span></div></div>
    <div class="card2"><h4>Why things slipped</h4>${misses.length ? rc.filter((x) => x[1]).map(([l, v]) => `<div class="rbar"><span>${esc(l)}</span><i><i style="width:${(100 * v) / rmax}%"></i></i><b>${v}</b></div>`).join('') : '<div class="muted">Nothing slipped in this period.</div>'}
      <h4 style="margin-top:1em">Slipped most often</h4><div class="slips">${slipped.length ? slipped.map(({ c, v }) => `<div><span class="carry ${v >= 2 ? 'hot' : ''}">↻${v}</span><span title="${esc(cTitle(c))}">${esc(cTitle(c))}</span></div>`).join('') : '<span class="muted">No carry-overs yet.</span>'}</div></div></div>`;
  foot(made ? `Past weeks: <b>${kept}</b> of <b>${made}</b> commitments kept (<b>${Math.round((100 * kept) / made)}%</b>)` : 'History builds up as you mark your weekly commitments.',
    `<span class="segs">${[4, 8].map((x) => `<button type="button" class="${n === x ? 'on' : ''}" data-act="hist-n" data-n="${x}">${x} weeks</button>`).join('')}</span>`);
}

// ---------- REPORT ----------
function reportDefaults(wk) {
  const from = parseYmd(wk).getTime(), to = parseYmd(addDays(wk, 7)).getTime();
  const acts = D.activities.filter((a) => { const p = proj(a.projectId); return p && !p.archived && !a.archived; });
  const inPeriod = (a) => D.log.some((l) => l.activityId === a.id && l.at >= from && l.at < to) || (a.createdAt >= from && a.createdAt < to);
  const sel1 = new Set(acts.filter((a) => a.status !== 'Completed' || (a.completedAt && a.completedAt >= from && a.completedAt < to) || inPeriod(a)).map((a) => a.id));
  const nextC = D.commitments.filter((c) => c.forWeek === addDays(wk, 7) && c.status !== 'deferred');
  const sel2 = new Set(nextC.map((c) => c.id));
  const roles = [...new Set(D.projects.filter((p) => !p.archived).map((p) => p.name + (p.designation ? ` (${p.designation})` : ROLE_LONG[p.role] ? ` (${ROLE_LONG[p.role]})` : '')))];
  return { wk, sel1, sel2, remarks: 'both', projects: roles.join(', '), member: D.settings.member, designation: D.settings.designation, result: null };
}
function remarkFor(a, wk, mode) {
  if (mode === 'activity') return a.remarks || '';
  const from = parseYmd(wk).getTime(), to = parseYmd(addDays(wk, 7)).getTime();
  const logs = D.log.filter((l) => l.activityId === a.id && l.at >= from && l.at < to).sort((x, y) => x.at - y.at);
  const parts = [];
  if (logs.length) {
    const first = logs[0], last = logs[logs.length - 1];
    if (typeof first.pctFrom === 'number' && typeof last.pctTo === 'number' && first.pctFrom !== last.pctTo) parts.push(`Progress ${first.pctFrom}% → ${last.pctTo}%.`);
    const rem = [...new Set(logs.map((l) => l.remark).filter(Boolean))];
    if (rem.length) parts.push(rem.join('; ') + (/[.!?]$/.test(rem[rem.length - 1]) ? '' : '.'));
  }
  return parts.join(' ') || (mode === 'both' ? a.remarks || '' : '');
}
function asOf(a, wk) {
  // status and % as they stood at the end of the period (from the progress log), or today for the current week
  if (wk >= thisWeek()) return { status: a.status, pct: a.pct };
  const end = parseYmd(addDays(wk, 7)).getTime();
  const l = D.log.filter((x) => x.activityId === a.id && x.at < end).sort((x, y) => y.at - x.at)[0];
  return l ? { status: l.statusTo || a.status, pct: l.pctTo !== undefined ? l.pctTo : a.pct } : { status: a.status, pct: a.pct };
}
function buildReport(r) {
  const order = (a) => D.projects.indexOf(proj(a.projectId)) * 1e4 + D.activities.indexOf(a);
  const ongoing = D.activities.filter((a) => r.sel1.has(a.id)).sort((x, y) => order(x) - order(y)).map((a) => {
    const s = asOf(a, r.wk);
    return { task: fullTitle(a), objective: a.objective || '', status: s.status, pct: typeof s.pct === 'number' ? s.pct : null, remarks: remarkFor(a, r.wk, r.remarks) };
  });
  const planned = D.commitments.filter((c) => r.sel2.has(c.id)).sort((x, y) => (x.target || '').localeCompare(y.target || '')).map((c) => {
    const a = c.activityId && act(c.activityId);
    return { activity: cTitle(c), deliverable: c.deliverable || '', target: c.target, deps: c.deps || (a && a.deps) || '' };
  });
  return { from: r.wk, to: addDays(r.wk, 6), projects: r.projects, member: r.member, designation: r.designation, ongoing, planned };
}
function renderReport(body) {
  if (!ui.rpt) { const d = new Date().getDay(); ui.rpt = reportDefaults(d >= 4 || d === 0 ? thisWeek() : addDays(thisWeek(), -7)); }
  const r = ui.rpt;
  const weeks = [0, -1, -2, -3, -4].map((i) => addDays(thisWeek(), 7 * i));
  const acts = D.activities.filter((a) => { const p = proj(a.projectId); return p && !p.archived && !a.archived; });
  const nextC = D.commitments.filter((c) => c.forWeek === addDays(r.wk, 7) && c.status !== 'deferred');
  let h = `<div class="fbox">
    <label class="fld c2"><span>Reporting period</span><select id="rWeek">${weeks.map((w) => `<option value="${w}"${w === r.wk ? ' selected' : ''}>${weekLabel(w)}${w === thisWeek() ? ' (this week)' : w === addDays(thisWeek(), -7) ? ' (last week)' : ''}</option>`).join('')}</select></label>
    <label class="fld c4"><span>Project name(s)</span><input id="rProj" value="${esc(r.projects)}"></label>
    <label class="fld c2"><span>Member name</span><input id="rMember" value="${esc(r.member)}"></label>
    <label class="fld c4"><span>Designation</span><input id="rDesig" value="${esc(r.designation)}"></label>
    <div class="fld c6"><span>Remarks column</span><div class="segs">${[['log', "What changed this week (from your progress log)"], ['both', 'This week’s log, else the last remark'], ['activity', 'Last remark on each activity']].map(([k, l]) => `<button type="button" class="${r.remarks === k ? 'on' : ''}" data-act="r-mode" data-m="${k}">${l}</button>`).join('')}</div></div></div>`;
  if (r.result) h += r.result.ok
    ? `<div class="result"><span>Saved: ${esc(r.result.path)}</span>${btn('r-open', 'Open in Word', 'pri sm')}${btn('r-folder', 'Show in folder', 'sm')}</div>`
    : `<div class="result err"><span>${esc(r.result.error)}</span></div>`;
  h += `<div class="dsec">1. Ongoing activities <b>${r.sel1.size}</b> of ${acts.length}<span class="grow"></span><button class="link" type="button" data-act="r-all1">all</button> <button class="link" type="button" data-act="r-open1">open only</button></div><div class="rpt">`;
  for (const p of D.projects.filter((x) => !x.archived)) for (const a of acts.filter((x) => x.projectId === p.id)) {
    const s = asOf(a, r.wk), rem = remarkFor(a, r.wk, r.remarks);
    h += `<label><input type="checkbox" data-r1="${a.id}" ${r.sel1.has(a.id) ? 'checked' : ''}><span class="t">${esc(p.name)} - ${esc(a.title)}</span><span class="stp ${ST_KEY[s.status]}">${s.status}</span><span class="mono">${typeof s.pct === 'number' ? s.pct + '%' : ''}</span><span class="r" title="${esc(rem)}">${esc(rem) || '<span class="muted">no remark</span>'}</span></label>`;
  }
  h += `</div><div class="dsec">2. Planned for the ensuing week (${weekLabel(addDays(r.wk, 7))}) <b>${r.sel2.size}</b><span class="grow"></span>${btn('r-plan', '+ Plan that week', 'sm')}</div>`;
  h += nextC.length ? `<div class="rpt c4">${nextC.map((c) => `<label><input type="checkbox" data-r2="${c.id}" ${r.sel2.has(c.id) ? 'checked' : ''}><span class="t">${esc(cTitle(c))}${c.deliverable ? `<small>→ ${esc(c.deliverable)}</small>` : ''}</span><span class="mono">${dShort(c.target)}</span><span class="r">${esc(c.deps || '')}</span></label>`).join('')}</div>`
    : `<div class="empty2">No commitments for ${weekLabel(addDays(r.wk, 7))} yet — plan the ensuing week first, so Section 2 isn't empty.</div>`;
  body.innerHTML = h;
  foot(`Same layout as your sample report: header, Section 1 and Section 2 · <b>${r.sel1.size}</b> + <b>${r.sel2.size}</b> rows`, btn('r-gen', 'Generate .docx', 'pri'));
}
function readReportHeader() { const r = ui.rpt; if (!r || !$('rProj')) return; r.projects = $('rProj').value; r.member = $('rMember').value; r.designation = $('rDesig').value; }

// ---------- SETTINGS ----------
function renderSettings(body) {
  const s = D.settings, w = s.weights;
  const wl = [['commit', 'Commitment / due date'], ['carry', 'Carry-overs'], ['stale', 'Staleness'], ['priority', 'Project priority'], ['urgent', 'Urgent flag'], ['active', 'Marked active']];
  body.innerHTML = (typeof wlBoxHtml === 'function' ? wlBoxHtml() : '') + `<div class="fbox"><div class="fh">Report header</div>
      <label class="fld c2"><span>Member name</span><input data-set="member" value="${esc(s.member)}"></label>
      <label class="fld c4"><span>Designation</span><input data-set="designation" value="${esc(s.designation)}"></label></div>
    <div class="fbox"><div class="fh">Check-ins & warnings</div>
      <label class="fld c1"><span>Monday review</span><input type="time" data-ci="mon" value="${s.checkins.mon}"></label>
      <label class="fld c1"><span>Wednesday nudge</span><input type="time" data-ci="wed" value="${s.checkins.wed}"></label>
      <label class="fld c1"><span>Friday close</span><input type="time" data-ci="fri" value="${s.checkins.fri}"></label>
      <label class="fld c1"><span>Neglect after (days)</span><input type="number" min="2" max="60" data-set="neglectDays" value="${s.neglectDays}"></label>
      <div class="fld c2"><span>Notifications</span><label class="chk"><input type="checkbox" data-set="reminders" ${s.reminders ? 'checked' : ''}> Windows notifications for check-ins</label></div></div>
    <div class="fbox"><div class="fh">“Work on next” score weights<span class="grow"></span><button class="link" type="button" data-act="w-reset">reset</button></div>
      ${wl.map(([k, l]) => `<label class="fld c2"><span>${l} · <b class="mono" id="wv-${k}">${w[k] == null ? 1 : w[k]}×</b></span><input type="range" min="0" max="2" step="0.25" data-w="${k}" value="${w[k] == null ? 1 : w[k]}"></label>`).join('')}
      <div class="fld c2"><span>Pin</span><div class="muted" style="font-size:.85em;padding-top:.4em">📌 on the card overrides the score until you unpin or complete it.</div></div></div>
    <div class="fbox"><div class="fh">Pulse data on this PC</div>
      <div class="fld c6"><span>Data file</span><div class="mono muted" style="font-size:.8em">${esc(cfg.dataFile || 'pulse-data.json')} · daily backups kept for 21 days</div></div>
      <div class="fbtns">${btn('b-export', 'Back up to a file…', 'sm')}${btn('b-import', 'Restore from a file…', 'sm')}${btn('b-folder', 'Open data folder', 'sm')}<span class="status"></span>
        ${ui.confirm === 'wipe' ? btn('b-wipe2', 'Yes, erase everything', 'danger sm') + btn('b-nowipe', 'Keep', 'sm') : btn('b-wipe', 'Start over…', 'danger sm')}</div></div>`;
  foot(`Project Pulse ${cfg.version ? 'v' + esc(cfg.version) : ''} · ${typeof wlOn === 'function' && wlOn() ? `synced with ${WLN()}` : 'local storage only'} · Ctrl+Alt+P brings the widget to you`, '');
}

// ---------- ADD / EDIT forms ----------
function projOptions(sel) {
  return D.projects.filter((p) => !p.archived || p.id === sel).map((p) => `<option value="${p.id}"${p.id === sel ? ' selected' : ''}>${esc(p.name)} (${esc(p.role)})</option>`).join('');
}
function actOptions(sel) {
  // the commitment's own activity is always offered (and selected), even if it is archived or finished,
  // so editing never silently switches it to another activity
  const own = sel && D.activities.find((a) => a.id === sel);
  const listed = own && !own.archived && own.status !== 'Completed' && !(proj(own.projectId) || {}).archived;
  const keep = sel && !listed ? `<optgroup label="Current"><option value="${esc(sel)}" selected>${own ? `${esc((proj(own.projectId) || {}).name || '')} · ${esc(own.title)} (${own.archived ? 'archived' : own.status.toLowerCase()})` : '(activity no longer exists)'}</option></optgroup>` : '';
  return keep + D.projects.filter((p) => !p.archived).map((p) => `<optgroup label="${esc(p.name)}">${D.activities.filter((a) => a.projectId === p.id && a.status !== 'Completed' && !a.archived).map((a) => `<option value="${a.id}"${a.id === sel ? ' selected' : ''}>${esc(a.title)}</option>`).join('')}</optgroup>`).join('') + `<option value=""${sel === '' ? ' selected' : ''}>Something else (type it)</option>`;
}
function formHtml() {
  const f = ui.form; if (!f) return '';
  const kinds = f.edit ? '' : `<span class="typeseg segs">${[['activity', 'Activity'], ['project', 'Project'], ['commit', 'Commitment']].map(([k, l]) => `<button type="button" class="${f.kind === k ? 'on' : ''}" data-act="f-kind" data-k="${k}">${l}</button>`).join('')}</span>`;
  const head = (t) => `<div class="fh">${t}<span class="grow"></span>${kinds}</div>`;
  const end = (label) => `<div class="fbtns"><button type="submit" class="dbtn pri sm">${label}</button><button type="button" class="link" data-act="f-cancel">cancel</button><span class="status" id="fMsg"></span>
      ${f.edit && f.kind !== 'commit' ? '' : ''}${f.edit ? (ui.confirm === 'del' ? btn('f-del2', f.kind !== 'commit' && typeof wlOn === 'function' && wlOn() ? 'Yes, archive' : f.kind === 'commit' ? 'Yes, delete commitment' : 'Yes, delete', 'danger sm') : btn('f-del', f.kind !== 'commit' && typeof wlOn === 'function' && wlOn() ? 'Archive…' : f.kind === 'project' ? 'Delete project…' : f.kind === 'commit' ? 'Delete this commitment…' : 'Delete…', 'danger sm')) : ''}${f.edit && f.kind === 'commit' && ui.confirm === 'del' ? '<span class="status">The activity itself stays.</span>' : ''}</div>`;
  if (f.kind === 'project') {
    const p = f.edit ? proj(f.id) : { name: '', role: 'Developer', priority: 'Medium', color: ROLE_COLOR.Developer, archived: false };
    f.color = f.color || p.color;
    return `<form class="fbox" id="theForm" data-kind="project">${head(f.edit ? 'Edit project' : 'New project')}
      <label class="fld c3"><span>Project name</span><input name="name" maxlength="80" required value="${esc(p.name)}" placeholder="e.g. AssamSAT EO"></label>
      <label class="fld c1"><span>My role</span><select name="role">${ROLES.map((r) => `<option${r === p.role ? ' selected' : ''}>${r}</option>`).join('')}</select></label>
      <label class="fld c1"><span>Priority</span><select name="priority">${PRIOS.map((r) => `<option${r === (p.priority || 'None') ? ' selected' : ''}>${r}</option>`).join('')}</select></label>
      <div class="fld c1"><span>Active</span><label class="chk"><input type="checkbox" name="active" ${p.archived ? '' : 'checked'}> active</label></div>
      <label class="fld c4"><span>Designation (report header)</span><input name="designation" maxlength="120" list="dlDesig" value="${esc(p.designation || '')}" placeholder="e.g. Developer (AI Projects)"></label>
      <label class="fld c2"><span>Group</span><input name="group" maxlength="60" list="dlGroup" value="${esc(p.group || '')}" placeholder="e.g. AI Projects"></label>
      <datalist id="dlDesig">${[...new Set(D.projects.map((x) => x.designation).filter(Boolean))].map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
      <datalist id="dlGroup">${[...new Set(D.projects.map((x) => x.group).filter(Boolean))].map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
      <div class="fld c6"><span>Colour</span><div class="swatches">${PALETTE.map(([n, c]) => `<button type="button" class="sw${f.color === c ? ' on' : ''}" style="--k:${c}" title="${n}" data-act="f-color" data-c="${c}"></button>`).join('')}</div></div>
      ${end(f.edit ? 'Save project' : 'Add project')}</form>`;
  }
  if (f.kind === 'commit') {
    const c = f.edit ? D.commitments.find((x) => x.id === f.id) : { activityId: f.activityId || (cur && cur.first ? cur.first.a.id : ''), text: '', deliverable: '', target: fridayOf(f.forWeek), deps: '', forWeek: f.forWeek };
    const other = f.other !== undefined ? f.other : !c.activityId;
    const wk = thisWeek();
    return `<form class="fbox" id="theForm" data-kind="commit">${head(f.edit ? 'Edit commitment' : 'New commitment')}
      <label class="fld c3"><span>Activity</span><select name="activityId" data-act="f-actsel">${actOptions(other ? '' : c.activityId)}</select></label>
      ${other ? `<label class="fld c3"><span>Planned activity</span><input name="text" maxlength="200" value="${esc(c.text)}" placeholder="What will you do?"></label>` : `<label class="fld c3"><span>Expected deliverable</span><input name="deliverable" maxlength="200" value="${esc(c.deliverable)}" placeholder="What will exist when it's done?"></label>`}
      ${other ? `<label class="fld c2"><span>Expected deliverable</span><input name="deliverable" maxlength="200" value="${esc(c.deliverable)}"></label>` : ''}
      <label class="fld c1"><span>Week</span><select name="forWeek">${[wk, addDays(wk, 7)].concat(c.forWeek && c.forWeek !== wk && c.forWeek !== addDays(wk, 7) ? [c.forWeek] : []).map((w) => `<option value="${w}"${w === c.forWeek ? ' selected' : ''}>${w === wk ? 'This week' : w === addDays(wk, 7) ? 'Next week' : weekLabel(w)}</option>`).join('')}</select></label>
      <label class="fld c1"><span>Target date</span><input type="date" name="target" value="${c.target || ''}"></label>
      <label class="fld ${other ? 'c2' : 'c4'}"><span>Dependencies</span><input name="deps" maxlength="160" value="${esc(c.deps)}" placeholder="e.g. Noida team, Guide, intern"></label>
      ${end(f.edit ? 'Save' : 'Commit')}</form>`;
  }
  // activity
  const a = f.edit ? act(f.id) : { projectId: f.projectId || (D.projects.find((p) => !p.archived) || {}).id, title: '', objective: '', status: 'Not Started', pct: 0, remarks: '', due: '', deps: '', unplanned: true, urgent: false };
  const newProj = f.newProj !== undefined ? f.newProj : !D.projects.some((p) => !p.archived);
  return `<form class="fbox" id="theForm" data-kind="activity">${head(f.edit ? 'Edit activity' : 'New activity')}
    ${newProj ? `<label class="fld c2"><span>New project name</span><input name="pname" maxlength="80" placeholder="Project"></label><label class="fld c1"><span>My role</span><select name="prole">${ROLES.map((r) => `<option>${r}</option>`).join('')}</select></label>`
      : `<label class="fld c3"><span>Project</span><select name="projectId" data-act="f-projsel">${projOptions(a.projectId)}<option value="__new">+ New project…</option></select></label>`}
    <label class="fld c3"><span>Activity / task</span><input name="title" maxlength="160" required value="${esc(a.title)}" placeholder="e.g. NHCX Implementation"></label>
    <label class="fld c6"><span>Objective</span><input name="objective" maxlength="300" value="${esc(a.objective)}" placeholder="One line, as in Section 1 of the report"></label>
    <label class="fld c2"><span>Status</span><select name="status">${STATUSES.map((s) => `<option${s === a.status ? ' selected' : ''}>${s}</option>`).join('')}</select></label>
    <label class="fld c1"><span>% done</span><input type="number" name="pct" min="0" max="100" step="5" value="${typeof a.pct === 'number' ? a.pct : ''}" placeholder="—"></label>
    <label class="fld c1"><span>Due date</span><input type="date" name="due" value="${a.due || ''}"></label>
    <label class="fld c2"><span>Dependencies</span><input name="deps" maxlength="160" value="${esc(a.deps)}" placeholder="waiting on…"></label>
    ${f.edit ? `<label class="fld c6"><span>Remarks</span><input name="remarks" maxlength="400" value="${esc(a.remarks)}"></label>` : ''}
    <div class="fld c2"><span>Flags</span><label class="chk"><input type="checkbox" name="unplanned" ${a.unplanned ? 'checked' : ''}> Unplanned / new assignment</label></div>
    <div class="fld c1"><span>&nbsp;</span><label class="chk"><input type="checkbox" name="urgent" ${a.urgent ? 'checked' : ''}> Urgent</label></div>
    <div class="fld c1"><span>&nbsp;</span><label class="chk" title="List it under This week › Active activities"><input type="checkbox" name="focus" ${a.focus || !f.edit ? 'checked' : ''}> ★ Active</label></div>
    ${f.edit ? '' : `<div class="fld c3"><span>Commit</span><label class="chk"><input type="checkbox" name="commit"> Also commit to it this week (target Friday)</label></div>`}
    ${end(f.edit ? 'Save activity' : 'Add activity')}</form>`;
}
function renderForm(body) {
  body.innerHTML = formHtml();
  const k = ui.form && ui.form.kind;
  foot(k === 'activity' && !ui.form.edit ? 'Mid-week assignments keep the “new” flag, so the history shows what pushed your plan aside.' : '', '');
  const first = body.querySelector('input[name=title], input[name=name], select[name=activityId]');
  if (first && !ui.form.focused) { ui.form.focused = true; setTimeout(() => first.focus(), 40); }
}
function formVals(form) {
  const o = {};
  for (const el of form.elements) { if (!el.name) continue; o[el.name] = el.type === 'checkbox' ? el.checked : el.value; }
  return o;
}
function submitForm(form) {
  const f = ui.form, v = formVals(form), msg = (t) => { const m = $('fMsg'); if (m) { m.textContent = t; m.className = 'status err'; } };
  if (form.dataset.kind === 'project') {
    if (!v.name.trim()) return msg('Give the project a name');
    let p = f.edit ? proj(f.id) : null;
    if (!p) { p = { id: uid(), createdAt: Date.now() }; D.projects.push(p); }
    Object.assign(p, { name: v.name.trim(), role: v.role, priority: v.priority, color: f.color || ROLE_COLOR[v.role], archived: !v.active, designation: (v.designation || '').trim(), group: (v.group || '').trim() });
    save(); ui.open.add(p.id); toast(f.edit ? 'Project saved' : `Project added: ${p.name}`);
    ui.form = null; showTab('projects', { focusProj: p.id }); renderCard(); return;
  }
  if (form.dataset.kind === 'commit') {
    const other = !v.activityId;
    if (other && !(v.text || '').trim()) return msg('Type what you will do');
    if (!v.target) return msg('Pick a target date');
    if (f.edit) {
      const c = D.commitments.find((x) => x.id === f.id);
      Object.assign(c, { activityId: other ? null : v.activityId, text: other ? v.text.trim() : '', deliverable: (v.deliverable || '').trim(), target: v.target, deps: (v.deps || '').trim(), forWeek: v.forWeek, touchedAt: Date.now() });
      save(); toast('Commitment saved');
    } else {
      const dup = !other && D.commitments.find((c) => c.activityId === v.activityId && c.forWeek === v.forWeek && c.status === 'pending');
      if (dup) return msg('That activity is already committed for that week');
      addCommitment({ activityId: other ? null : v.activityId, text: v.text || '', deliverable: v.deliverable || '', target: v.target, deps: v.deps || '', forWeek: v.forWeek });
      // an activity without a due date takes the commitment's target as its due date
      const ca = !other && act(v.activityId);
      if (ca && !ca.due && ca.status !== 'Completed') { setDue(ca, v.target); save(); toast(`Committed ✓ · due date set to ${dDay(v.target)}`); }
      else toast('Committed ✓');
    }
    const back = f.back || 'week'; ui.form = null; showTab(back, f.backOpts || {}); renderCard(); return;
  }
  // activity
  if (!v.title.trim()) return msg('Give the activity a name');
  let pid = v.projectId;
  if (!pid || pid === '__new') {
    if (!(v.pname || '').trim()) return msg('Name the new project');
    const p = { id: uid(), name: v.pname.trim(), role: v.prole, priority: 'Medium', color: ROLE_COLOR[v.prole], archived: false, createdAt: Date.now() };
    D.projects.push(p); pid = p.id;
  }
  const pct = v.pct === '' ? null : Math.max(0, Math.min(100, Number(v.pct)));
  if (f.edit) {
    const a = act(f.id);
    const changed = a.pct !== pct || a.status !== v.status;
    if (changed) logProgress(a, { pct, status: v.status, remark: v.remarks !== a.remarks ? v.remarks : '' });
    if (v.urgent && !a.urgent) a.urgentAt = Date.now();
    if (!v.urgent) delete a.urgentAt;
    setDue(a, v.due || null);
    Object.assign(a, { projectId: pid, title: v.title.trim(), objective: v.objective.trim(), due: a.due, deps: v.deps.trim(), remarks: v.remarks.trim(), unplanned: v.unplanned, urgent: v.urgent, focus: v.focus && a.status !== 'Completed' });
    if (!changed) a.updatedAt = a.updatedAt || Date.now();
    save(); toast('Activity saved'); ui.form = null; showTab('projects', { focusAct: a.id }); renderCard(); return;
  }
  const a = { id: uid(), projectId: pid, title: v.title.trim(), objective: v.objective.trim(), status: v.status, pct, remarks: '', due: v.due || null, deps: v.deps.trim(),
    unplanned: v.unplanned, urgent: v.urgent, urgentAt: v.urgent ? Date.now() : undefined, focus: v.focus && v.status !== 'Completed', createdAt: Date.now(), updatedAt: Date.now(), completedAt: v.status === 'Completed' ? Date.now() : null };
  D.activities.push(a);
  D.log.push({ id: uid(), activityId: a.id, at: Date.now(), pctFrom: null, pctTo: pct, statusFrom: null, statusTo: a.status, remark: a.unplanned ? 'New assignment added' : 'Added' });
  if (v.commit) addCommitment({ activityId: a.id, forWeek: thisWeek(), target: a.due && a.due <= fridayOf(thisWeek()) ? a.due : fridayOf(thisWeek()) });
  save(); ui.open.add(pid); ui.form = null; renderCard();
  if (a.urgent && typeof startImpact === 'function' && startImpact(a)) return;   // "this may push X and Y — keep or defer?"
  toast(`Added: ${a.title}`); showTab('projects', { focusAct: a.id });
}

// ---------- WELCOME ----------
function renderWelcome(body) {
  body.innerHTML = `<div class="welcome"><b>Welcome to Project Pulse</b>
    <p>One place for all your assignments: what to work on next, which projects are slipping, and whether last week's commitments were kept.</p>
    <p><b>Sign in to KaaryaVidhan</b> to use your tasks, activities and daily log (recommended), start from your <b>19–25 Oct 2026 report</b>, or start empty.</p>
    <div class="dbtns">${btn('go-wl', 'Sign in to KaaryaVidhan', 'pri')}${btn('seed', 'Start from my Oct report')}${btn('empty', 'Start empty')}</div></div>`;
  foot('You can change, archive or delete anything later.', '');
}

// ---------- one click handler for the whole panel ----------
$('drawer').addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  ui.act = true;
  try { await panelAction(el, e); } finally { ui.act = false; }
});
async function panelAction(el, e) {
  const a = el.dataset.act, id = el.dataset.id;
  const c = id && D.commitments.find((x) => x.id === id);
  if (a && a.startsWith('imp-') && typeof importAction === 'function') return importAction(a, el);
  switch (a) {
    // commitments
    case 'c-res': resolveCommitment(c, el.dataset.s, {}); toast(`Done ✓ ${cShort(c)}`); renderCard(); break;
    case 'c-pick': ui.pick = ui.pick && ui.pick.id === id && ui.pick.s === el.dataset.s ? null : { id, s: el.dataset.s, reason: el.dataset.s === 'deferred' && dTab === 'check' && dOpts.mode === 'impact' ? 'new' : null, note: '', carry: true }; renderTab(); break;
    case 'c-reason': ui.pick.reason = el.dataset.r; ui.pick.note = ($('pickNote') || {}).value || ''; ui.pick.carry = $('pickCarry') ? $('pickCarry').checked : true; renderTab(); break;
    case 'c-cancel': ui.pick = null; renderTab(); break;
    case 'c-confirm': {
      const p = ui.pick, cc = D.commitments.find((x) => x.id === p.id);
      if (!p.reason) { document.querySelectorAll('.reasons .rchip').forEach((b) => { b.style.borderColor = 'rgb(255,80,110)'; }); return; }
      const note = ($('pickNote') || {}).value || '', carry = p.s === 'deferred' ? true : $('pickCarry') ? $('pickCarry').checked : true;
      const nx = resolveCommitment(cc, p.s, { reason: p.reason, note, carry });
      ui.pick = null; toast(`${C_STATUS[p.s]}: ${cShort(cc)}${nx ? ` → carried to ${weekLabel(nx.forWeek)} (↻${nx.carry})` : ''}`); renderCard(); break;
    }
    case 'c-undo': undoResolve(c); renderCard(); break;
    case 'c-edit': showTab('edit', { kind: 'commit', id, edit: true, back: dTab === 'check' ? 'check' : 'week', backOpts: dTab === 'check' ? { ...dOpts } : {} }); break;
    case 'commit': ui.form = { kind: 'commit', inline: 'week', forWeek: thisWeek() }; renderTab(); break;
    case 'plan-next': showTab('check', { mode: 'plan', forWeek: addDays(thisWeek(), 7) }); break;
    case 'plan-this': showTab('check', { mode: 'plan', forWeek: thisWeek() }); break;
    case 'go-check': showTab('check'); break;
    case 'report': showTab('report'); break;
    // projects & activities
    case 'p-toggle': ui.open.has(id) ? ui.open.delete(id) : ui.open.add(id); renderTab(); break;
    case 'p-edit': showTab('edit', { kind: 'project', id, edit: true }); break;
    case 'add-project': showTab('add', { kind: 'project' }); break;
    case 'add-activity': showTab('add', { kind: 'activity', projectId: id || null }); break;
    case 'a-edit': showTab('edit', { kind: 'activity', id, edit: true }); break;
    case 'a-log': openLog(act(id)); break;
    case 'a-commit': showTab('add', { kind: 'commit', activityId: id }); break;
    case 'arch': ui.showArch = !ui.showArch; renderTab(); break;
    case 'a-focus': { const x = act(id); if (x) { x.focus = !x.focus; save(); toast(x.focus ? `★ Active: ${x.title}` : `Removed from active: ${x.title}`); renderCard(); } break; }
    case 'go-projects': showTab('projects'); break;
    case 'due-open': ui.dueOpen = ui.dueOpen === id ? null : id; renderTab(); break;
    case 'due-set': { const x = act(id); if (!x) break; setDue(x, el.dataset.d); ui.dueOpen = null; save(); renderCard(); renderTab(); toast(el.dataset.d ? `Due ${dDay(el.dataset.d)}` : 'Due date cleared'); break; }
    case 'go-import': ui.imp = { ...ui.imp, result: null, err: '' }; showTab('import'); break;
    case 'q-reset': D.queue = []; save(); toast('Sorted by score again'); renderCard(); renderTab(); break;
    case 'q-up': case 'q-down': {
      const ids = activeOrder().filter((x) => !x.urgent).map((x) => x.id), k = ids.indexOf(id), j = a === 'q-up' ? k - 1 : k + 1;
      if (k < 0 || j < 0 || j >= ids.length) break;
      [ids[k], ids[j]] = [ids[j], ids[k]];
      const body = $('dBody'), top = body.scrollTop;
      qMove(ids);
      body.scrollTop = top;
      const row = document.querySelector(`#qList [data-q="${id}"]`);
      if (row) {
        row.scrollIntoView({ block: 'nearest' });
        row.classList.remove('moved'); void row.offsetWidth; row.classList.add('moved');
        const b = row.querySelector(`[data-act="${a}"]`);
        if (b && !b.disabled) b.focus({ preventScroll: true });
      }
      break;
    }
    case 'a-pin': {
      const x = act(id); if (!x) break;
      if (D.pin && D.pin.activityId === id) { D.pin = null; toast('Unpinned — the score chooses Work on next again'); }
      else { D.pin = { activityId: id, at: Date.now() }; toast(`Working on: ${x.title}`); }
      save(); renderCard(); renderTab(); break;
    }
    case 'toggle-marked': ui.showMarked = !ui.showMarked; renderTab(); break;
    // forms
    case 'f-kind': ui.form = { ...ui.form, kind: el.dataset.k, focused: false }; renderTab(); break;
    case 'f-cancel': { const f = ui.form || {}; ui.form = null; if (f.inline) renderTab(); else showTab(f.back || 'projects', f.backOpts || {}); break; }
    case 'f-color': ui.form.color = el.dataset.c; renderTab(); break;
    case 'f-del': ui.confirm = 'del'; renderTab(); break;
    case 'f-del2': {
      const f = ui.form;
      const linked = typeof wlOn === 'function' && wlOn();
      if (linked && f.kind === 'project' && proj(f.id)?.wl) { proj(f.id).archived = true; save(); toast(WLS.backend === 'kv' ? 'Archived in Pulse (close or remove the task in KaaryaVidhan itself)' : 'Archived (also in your Work Log — its history is kept there)'); ui.form = null; showTab('projects'); renderCard(); break; }
      if (linked && f.kind === 'activity' && act(f.id)?.wl) { act(f.id).archived = true; if (D.pin && D.pin.activityId === f.id) D.pin = null; save(); toast(WLS.backend === 'kv' ? 'Archived in Pulse (activities are removed in KaaryaVidhan itself)' : 'Archived (also in your Work Log)'); ui.form = null; showTab('projects'); renderCard(); break; }
      if (f.kind === 'project') { const ids = new Set(D.activities.filter((x) => x.projectId === f.id).map((x) => x.id)); D.projects = D.projects.filter((p) => p.id !== f.id); D.activities = D.activities.filter((x) => !ids.has(x.id)); D.commitments = D.commitments.filter((x) => !ids.has(x.activityId)); D.log = D.log.filter((x) => !ids.has(x.activityId)); }
      else if (f.kind === 'activity') { D.activities = D.activities.filter((x) => x.id !== f.id); D.commitments = D.commitments.filter((x) => x.activityId !== f.id); D.log = D.log.filter((x) => x.activityId !== f.id); }
      else D.commitments = D.commitments.filter((x) => x.id !== f.id);
      if (D.pin && !act(D.pin.activityId)) D.pin = null;
      save(); toast('Deleted'); const back = f.kind === 'commit' ? f.back || 'week' : 'projects'; ui.form = null; showTab(back, f.backOpts || {}); renderCard(); break;
    }
    // history
    case 'hist-n': ui.histN = Number(el.dataset.n); renderTab(); break;
    // report
    case 'r-mode': readReportHeader(); ui.rpt.remarks = el.dataset.m; renderTab(); break;
    case 'r-all1': readReportHeader(); D.activities.forEach((x) => { const p = proj(x.projectId); if (p && !p.archived) ui.rpt.sel1.add(x.id); }); renderTab(); break;
    case 'r-open1': readReportHeader(); ui.rpt.sel1 = new Set(D.activities.filter(isOpenAct).map((x) => x.id)); renderTab(); break;
    case 'r-plan': showTab('check', { mode: 'plan', forWeek: addDays(ui.rpt.wk, 7), back: 'report' }); break;
    case 'r-gen': {
      readReportHeader();
      const r = ui.rpt;
      D.settings.member = r.member; D.settings.designation = r.designation; save();
      const rep = buildReport(r);
      const name = `Weekly Work Report - ${weekLabel(r.wk).replace(/\s*–\s*/g, '-')} ${parseYmd(addDays(r.wk, 6)).getFullYear()}.docx`;
      el.disabled = true; el.textContent = 'Generating…';
      const res = W ? await W.exportReport(rep, name) : { ok: false, error: 'Only available in the desktop app' };
      if (res.canceled) { renderTab(); break; }
      r.result = res; ui.last = res.ok ? res.path : null;
      if (res.ok) { D.flags.lastReport = { wk: r.wk, at: Date.now(), path: res.path }; save(); toast('Report saved ✓'); }
      renderTab(); break;
    }
    case 'r-open': W && W.openPath(ui.rpt.result.path); break;
    case 'r-folder': W && W.showInFolder(ui.rpt.result.path); break;
    // settings
    case 'w-reset': D.settings.weights = { ...DEFAULT_SETTINGS.weights }; save(); renderTab(); renderCard(); break;
    case 'b-export': { const r = await W.backupExport(D); if (r.ok) toast('Backup saved'); else if (!r.canceled) toast(r.error); break; }
    case 'b-import': { const r = await W.backupImport(); if (r.ok) { D = normalise(r.data); save(); toast('Data restored'); renderCard(); showTab('week'); } else if (!r.canceled) toast(r.error); break; }
    case 'b-folder': W && W.openDataFolder(); break;
    case 'b-wipe': ui.confirm = 'wipe'; renderTab(); break;
    case 'b-nowipe': ui.confirm = null; renderTab(); break;
    case 'b-wipe2': D = blankData(); save(); ui.confirm = null; renderCard(); showTab('welcome'); break;
    // welcome
    case 'seed': seedFromReport(); D.flags.welcome = false; save(); renderCard(); showTab(defaultTab()); break;
    case 'go-wl': D.flags.welcome = false; save(); showTab('settings'); break;
    case 'empty': D.flags.welcome = false; save(); showTab('add', { kind: 'project' }); break;
    // daily log
    case 'dl-prev': case 'dl-next': case 'dl-today': {
      const st = ui.dlog; st.edit = st.del = null;
      st.date = a === 'dl-today' ? ymd(new Date()) : addDays(st.date, a === 'dl-prev' ? -1 : 1);
      if (st.date > ymd(new Date())) st.date = ymd(new Date());
      renderTab(); break;
    }
    case 'dl-edit': { const e = dayEntries(ui.dlog.date).find((x) => x.key === el.dataset.k); ui.dlog.edit = el.dataset.k; ui.dlog.del = null; ui.dlog.st = e ? e.status : null; ui.dlog.star = e ? e.star : false; renderTab(); setTimeout(() => { const n = $('dlNote'); if (n) n.focus(); }, 30); break; }
    case 'dl-cancel': ui.dlog.edit = null; renderTab(); break;
    case 'dl-st': ui.dlog.st = el.dataset.s; document.querySelectorAll('.dlform [data-act="dl-st"]').forEach((b) => b.classList.toggle('on', b === el)); if (el.dataset.s === 'Completed') { $('dlPct').value = 100; $('dlPctN').textContent = '100%'; } break;
    case 'dl-star': ui.dlog.star = !ui.dlog.star; el.classList.toggle('on', ui.dlog.star); el.textContent = ui.dlog.star ? '★ Key achievement ✓' : '★ Key achievement'; break;
    case 'dl-save': {
      const e = dayEntries(ui.dlog.date).find((x) => x.key === ui.dlog.edit); if (!e) { ui.dlog.edit = null; renderTab(); break; }
      const pct = Math.max(0, Math.min(100, Number($('dlPct').value) || 0)), mins = Math.max(0, Math.min(1440, Math.round(Number($('dlMins').value) || 0)));
      let status = ui.dlog.st || e.status || 'In Progress';
      if (pct >= 100) status = 'Completed'; else if (status === 'Completed') status = 'In Progress'; else if (pct > 0 && status === 'Not Started') status = 'In Progress';
      const note = $('dlNote').value.trim();
      if (ui.dlog.star && !note) { $('dlMsg').textContent = 'Add a note saying what was achieved — it goes into the report'; return; }
      dlogEdit(e, { pct, status, mins, note, star: !!ui.dlog.star });
      ui.dlog.edit = null; renderCard(); renderTab(); toast(`Entry updated — ${e.aName}${mins ? ' · ' + fmtHM(mins) : ''}`); break;
    }
    case 'dl-del': ui.dlog.del = el.dataset.k; ui.dlog.edit = null; renderTab(); break;
    case 'dl-delno': ui.dlog.del = null; renderTab(); break;
    case 'dl-delyes': {
      const e = dayEntries(ui.dlog.date).find((x) => x.key === el.dataset.k); ui.dlog.del = null;
      if (e) { dlogDelete(e); toast(`Entry deleted — ${e.aName}`); }
      renderCard(); renderTab(); break;
    }
    case 'dl-new': { const w = workOnNext(); if (w.first) openLog(w.first.a); break; }
    default: if (typeof wlClick === 'function' && await wlClick(a, el)) break; if (typeof checkClick === 'function') checkClick(a, el, e);
  }
}
// anything typed in the panel and not yet saved keeps it from being redrawn in the background
$('drawer').addEventListener('input', (e) => { if (isEditable(e.target) || e.target.type === 'range') ui.dirty = true; }, true);
$('drawer').addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.imp && typeof importAction === 'function') { importAction(t.dataset.imp, t); return; }
  if (t.id === 'dlDate') { if (t.value) { ui.dlog.date = t.value > ymd(new Date()) ? ymd(new Date()) : t.value; ui.dlog.edit = ui.dlog.del = null; renderTab(); } return; }
  if (t.dataset.due) { const x = act(t.dataset.due); if (x && t.value) { setDue(x, t.value); ui.dueOpen = null; save(); renderCard(); renderTab(); toast(`Due ${dDay(t.value)}`); } return; }
  if (t.dataset.act === 'f-actsel') { const f = ui.form; f.other = !t.value; if (t.value) f.activityId = t.value; renderTab(); return; }
  if (t.dataset.act === 'f-projsel' && t.value === '__new') { ui.form.newProj = true; renderTab(); return; }
  if (t.id === 'rWeek') { const keep = { projects: $('rProj').value, member: $('rMember').value, designation: $('rDesig').value, remarks: ui.rpt.remarks }; ui.rpt = { ...reportDefaults(t.value), ...keep }; renderTab(); return; }
  if (t.dataset.r1) { readReportHeader(); t.checked ? ui.rpt.sel1.add(t.dataset.r1) : ui.rpt.sel1.delete(t.dataset.r1); renderTab(); return; }
  if (t.dataset.r2) { readReportHeader(); t.checked ? ui.rpt.sel2.add(t.dataset.r2) : ui.rpt.sel2.delete(t.dataset.r2); renderTab(); return; }
  if (t.dataset.set) { const k = t.dataset.set; D.settings[k] = t.type === 'checkbox' ? t.checked : t.type === 'number' ? Math.max(2, Math.min(60, Number(t.value) || 7)) : t.value; save(); renderCard(); return; }
  if (t.dataset.ci) { if (/^\d{2}:\d{2}$/.test(t.value)) { D.settings.checkins[t.dataset.ci] = t.value; save(); } return; }
  if (t.dataset.w) { D.settings.weights[t.dataset.w] = Number(t.value); save(); renderCard(); return; }
  if (typeof checkChange === 'function') checkChange(t, e);
});
$('drawer').addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.w) { const l = $('wv-' + t.dataset.w); if (l) l.textContent = t.value + '×'; }
  if (t.id === 'dlPct') {   // progress drives the status, as on the Work Log page
    $('dlPctN').textContent = t.value + '%';
    const v = Number(t.value), cur = ui.dlog.st;
    const s = v >= 100 ? 'Completed' : cur === 'Completed' ? 'In Progress' : v > 0 && cur === 'Not Started' ? 'In Progress' : cur;
    if (s !== cur) { ui.dlog.st = s; document.querySelectorAll('.dlform [data-act="dl-st"]').forEach((b) => b.classList.toggle('on', b.dataset.s === s)); }
  }
  if (typeof checkInput === 'function') checkInput(t, e);
});
$('drawer').addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id === 'theForm') submitForm(e.target);
  else if (typeof checkSubmit === 'function') checkSubmit(e.target, e);
});

// ---------- reorder the Active activities (This week) with ▲ ▼ ----------
function qMove(ids) {
  D.queue = ids; save();
  renderCard(); renderTab();
  const w = workOnNext();
  toast(w.pinned ? `Order saved — THEN: ${w.second ? w.second.a.title : '—'} (NOW stays pinned)` : `Order saved — NOW: ${w.first.a.title}${w.second ? ' · THEN: ' + w.second.a.title : ''}`);
}

// ---------- DAILY LOG: the day's entries, as on the Work Log page — edit or delete any of them ----------
function dayEntries(date) {
  const out = [];
  for (const l of D.log) {
    if (ymd(new Date(l.at)) !== date) continue;
    const a = act(l.activityId); if (!a) continue;
    const p = proj(a.projectId);
    out.push({ key: 'L' + l.id, l, pName: p ? p.name : '', aName: a.title, pct: l.pctTo, status: l.statusTo || a.status, mins: l.mins || 0, note: l.remark || '', star: !!l.star, color: p && projColor(p) });
  }
  for (const x of (D.wl && D.wl.extraLogs) || []) {
    if (x.date !== date) continue;
    out.push({ key: 'X' + x.wlId, x, pName: x.pName || 'General', aName: x.aName || (x.pName ? '—' : 'General note'), pct: x.pct, status: x.status, mins: x.mins || 0, note: x.note || '', star: !!x.star });
  }
  return out;
}
function renderDlog(body) {
  const today = ymd(new Date());
  const st = ui.dlog || (ui.dlog = { date: today, edit: null, del: null });
  const d = st.date, es = dayEntries(d), m = dayMins(d), work = isWorkDay(d), lv = dayLevel(m, d);
  const left = DAY_TARGET_MIN - m;
  const msg = !work ? 'weekend — no daily target' : left <= 0 ? '✓ 8-hour day complete' : `${fmtHM(left)} to go`;
  const dname = parseYmd(d).toDateString().slice(0, 10);
  let h = `<div class="dlhead">
    <div class="dlnav">${btn('dl-prev', '‹', 'sm', 'title="Previous day"')}<input type="date" id="dlDate" value="${d}" max="${today}" aria-label="Date">${btn('dl-next', '›', 'sm', `title="Next day" ${d >= today ? 'disabled' : ''}`)}${d !== today ? btn('dl-today', 'Today', 'sm') : ''}</div>
    <div class="dlmeter daymins ${lv}"><span class="lbl">${d === today ? 'Logged today' : 'Logged ' + dname}</span><span class="tb"><i style="width:${work ? Math.min(100, Math.round(100 * m / DAY_TARGET_MIN)) : m ? 100 : 0}%"></i></span><b>${fmtHM(m)}</b>${work ? '<span class="of">/ 8h</span>' : ''}<span class="msg">${msg}</span></div></div>`;
  if (!es.length) h += `<div class="empty2">No entries for ${d === today ? 'today' : dname} yet.${d === today ? ' Use <b>+ Log progress</b> to add one.' : ''}</div>`;
  else h += `<div class="dllist">` + es.map((e) => {
    const k = e.key, pct = typeof e.pct === 'number' ? e.pct : null;
    if (st.edit === k) {
      const sv = st.st || e.status || 'In Progress';
      return `<div class="dlrow editing" data-k="${k}"><div class="dlt"><b>${esc(e.pName)}</b> · ${esc(e.aName)}</div>
        <div class="dlform">
          <label class="dlf grow"><span>Progress <b id="dlPctN">${pct == null ? 0 : pct}%</b></span><input type="range" id="dlPct" min="0" max="100" step="5" value="${pct == null ? 0 : pct}"></label>
          <label class="dlf"><span>Time (min)</span><input type="number" id="dlMins" min="0" max="1440" step="5" value="${e.mins || ''}" placeholder="0"></label>
          <div class="dlf"><span>Status</span><div class="segs">${['Not Started', 'In Progress', 'Completed', 'On Hold'].map((s) => `<button type="button" class="${s === sv ? 'on' : ''}" data-act="dl-st" data-s="${s}">${s}</button>`).join('')}</div></div>
          <label class="dlf full"><span>Note</span><input type="text" id="dlNote" maxlength="400" value="${esc(e.note)}" placeholder="What did you do?"></label>
          <div class="dlf full dlact"><button type="button" class="chipbtn star ${st.star ? 'on' : ''}" data-act="dl-star">${st.star ? '★ Key achievement ✓' : '★ Key achievement'}</button><span class="status err" id="dlMsg"></span>${btn('dl-cancel', 'Cancel', 'sm')}${btn('dl-save', 'Save', 'sm pri')}</div>
        </div></div>`;
    }
    const conf = st.del === k;
    return `<div class="dlrow${conf ? ' confirm' : ''}" data-k="${k}">
      <span class="dlsw" style="background:${e.color ? 'rgb(' + e.color + ')' : 'rgba(150,165,200,.6)'}"></span>
      <div class="dlt"><div><b>${esc(e.pName)}</b> · ${esc(e.aName)}${e.star ? ' <span class="kstar" title="Key achievement">★</span>' : ''}</div><div class="dln">${esc(e.note) || '<span class="muted">no note</span>'}</div></div>
      <span class="stp ${ST_KEY[e.status] || ''}">${esc(e.status || '')}</span>
      <span class="mono dlp">${pct == null || (e.x && !e.status) ? '' : pct + '%'}</span>
      <span class="mono dlm" title="Time spent">${e.mins ? fmtHM(e.mins) : '0m'}</span>
      <span class="dlbtns">${conf ? `<span class="dlq">Delete this entry?</span>${btn('dl-delno', 'Keep', 'sm')}${btn('dl-delyes', 'Delete', 'sm danger', `data-k="${k}"`)}` : btn('dl-edit', 'Edit', 'sm', `data-k="${k}"`) + btn('dl-del', 'Delete', 'sm danger', `data-k="${k}"`)}</span>
    </div>`;
  }).join('') + `</div>`;
  body.innerHTML = h;
  $('dSum').innerHTML = `${es.length} entr${es.length === 1 ? 'y' : 'ies'} · <b>${fmtHM(m)}</b> logged${work ? ' of 8h' : ''}`;
  $('dBtns').innerHTML = btn('dl-new', '+ Log progress', 'pri');
}
