// Project Pulse — commitment check-ins: Monday review + plan, Wednesday nudge, Friday close, and the urgent-assignment impact check.
let impact = null;   // { aid, kept: Set }

const minutesOf = (hm) => { const [h, m] = (hm || '0:0').split(':').map(Number); return h * 60 + m; };
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const dow = () => (new Date().getDay() + 6) % 7;   // 0 = Monday … 6 = Sunday
const snoozed = (k) => (D.flags.dismissed[k] || 0) > Date.now();
const snooze = (k, ms) => { D.flags.dismissed[k] = Date.now() + ms; save(); };
const untouchedThisWeek = () => weekCommitments(thisWeek()).filter((c) => c.status === 'pending' && !touched(c));
const fridayDue = () => { const d = dow(); return (d === 4 && nowMin() >= minutesOf(D.settings.checkins.fri)) || d >= 5; };

// What check-in is waiting, if any (drives the Check-in tab, the slide tab colour and the card banner)
function checkinDue() {
  if (!D) return null;
  if (impact) return { kind: 'impact', tab: 'NEW URGENT WORK · KEEP OR DEFER?', short: 'Keep or defer?' };
  const old = overdueWeekItems();
  if (old.length) return { kind: 'review', tab: `CHECK-IN · ${old.length} COMMITMENT${old.length > 1 ? 'S' : ''} FROM LAST WEEK TO MARK`, short: `Check-in · ${old.length} to mark` };
  const wk = thisWeek();
  if (fridayDue() && !D.flags[`closed:${wk}`]) return { kind: 'close', tab: 'WEEK CLOSING · UPDATE & PLAN NEXT WEEK', short: 'Close the week' };
  if (dow() <= 4 && !D.flags[`planned:${wk}`] && !weekCommitments(wk).length && (dow() > 0 || nowMin() >= minutesOf(D.settings.checkins.mon)) && D.projects.length)
    return { kind: 'plan', tab: 'NO PLAN FOR THIS WEEK YET · PLAN IT', short: 'Plan this week' };
  return null;
}
function currentBanner() {
  if (!D || !D.projects.length) return null;
  const due = checkinDue(), wk = thisWeek();
  if (due && due.kind === 'review' && !snoozed('review')) {
    const n = overdueWeekItems().length;
    return { tone: 'warn', html: `Last week you committed to <b>${n} item${n > 1 ? 's' : ''}</b> — mark each Done / Partly / Missed`, go: 'Mark now', onGo: () => openDrawer('check'), onLater: () => snooze('review', 2 * 3600e3) };
  }
  if (due && due.kind === 'close' && !snoozed('close')) return { tone: 'warn', html: '<b>Week closing</b> — update progress, then plan the ensuing week', go: 'Close the week', onGo: () => openDrawer('check'), onLater: () => snooze('close', 3 * 3600e3) };
  const un = untouchedThisWeek();
  if (dow() >= 2 && dow() <= 4 && (dow() > 2 || nowMin() >= minutesOf(D.settings.checkins.wed)) && un.length && !snoozed('wed:' + wk)) {
    return { tone: 'warn', html: `<b>${un.length} commitment${un.length > 1 ? 's' : ''}</b> not touched yet: ${esc(un.slice(0, 2).map(cShort).join(', '))}${un.length > 2 ? '…' : ''}`, go: 'Show', onGo: () => openDrawer('week', { focusCids: un.map((c) => c.id) }), onLater: () => snooze('wed:' + wk, 4 * 3600e3) };
  }
  if (due && due.kind === 'plan' && !snoozed('plan')) return { tone: '', html: '<b>No plan for this week yet</b> — pick what you will commit to', go: 'Plan', onGo: () => openDrawer('check'), onLater: () => snooze('plan', 3 * 3600e3) };
  const late = D.commitments.filter((c) => c.status === 'pending' && c.forWeek === wk && daysBetween(ymd(), c.target) < 0);
  if (late.length && !snoozed('late:' + ymd())) return { tone: 'bad', html: `<b>${esc(cShort(late[0]))}</b> was due ${dShort(late[0].target)}${late.length > 1 ? ` (+${late.length - 1} more)` : ''}`, go: 'Show', onGo: () => openDrawer('week', { focusCids: late.map((c) => c.id) }), onLater: () => snooze('late:' + ymd(), 6 * 3600e3) };
  return null;
}

// ---------- reminders (Windows notifications), once per week each ----------
function fireOnce(key, fn) { if (D.flags.fired[key]) return; D.flags.fired[key] = Date.now(); save(); fn(); }
function tickCheckins() {
  if (!D || !D.projects.length) return;
  const wk = thisWeek(), m = nowMin(), d = dow();
  const old = overdueWeekItems();
  if (old.length && (d > 0 || m >= minutesOf(D.settings.checkins.mon)))
    fireOnce('mon:' + wk, () => notify('Monday check-in 📋', `Last week you committed to ${old.length} item${old.length > 1 ? 's' : ''} — mark each Done / Partly / Missed, then plan this week.`, 'check'));
  else if (!old.length && d === 0 && m >= minutesOf(D.settings.checkins.mon) && !weekCommitments(wk).length)
    fireOnce('mon:' + wk, () => notify('Plan this week 🎯', 'No commitments for this week yet. Pick what you will commit to.', 'check'));
  const un = untouchedThisWeek();
  if (d >= 2 && d <= 4 && (d > 2 || m >= minutesOf(D.settings.checkins.wed)) && un.length)
    fireOnce('wed:' + wk, () => notify(`${un.length} commitment${un.length > 1 ? 's' : ''} not touched yet`, un.slice(0, 4).map(cShort).join(' · '), 'week'));
  if (fridayDue() && !D.flags[`closed:${wk}`])
    fireOnce('fri:' + wk, () => notify('Week closing 🗓️', 'Update progress, then plan the ensuing week — your report is one click after that.', 'check'));
  // keep the fired-keys list short
  const keys = Object.keys(D.flags.fired); if (keys.length > 60) { keys.sort((a, b) => D.flags.fired[a] - D.flags.fired[b]).slice(0, keys.length - 40).forEach((k) => delete D.flags.fired[k]); }
}
if (W && W.onNotifyClick) W.onNotifyClick((tag) => openDrawer(tag === 'week' ? 'week' : 'check'));

// ---------- urgent assignment: "this may push X and Y — keep or defer?" ----------
function startImpact(a) {
  const at = D.commitments.filter((c) => c.status === 'pending' && c.forWeek <= thisWeek() && c.activityId !== a.id).sort((x, y) => (x.target || '').localeCompare(y.target || ''));
  if (!at.length) return false;
  impact = { aid: a.id, list: at.slice(0, 3).map((c) => c.id), kept: new Set() };
  showTab('check', { mode: 'impact' });
  if (!dOpen) openDrawer('check', { mode: 'impact' });
  return true;
}

// ---------- the Check-in tab ----------
function wizMode() {
  if (dOpts.mode) return dOpts.mode;
  const due = checkinDue();
  return due ? due.kind : 'plan';
}
function renderCheck(body) {
  const mode = wizMode();
  ({ review: renderReview, plan: renderPlan, close: renderClose, impact: renderImpact }[mode] || renderPlan)(body);
}
function renderReview(body) {
  const old = overdueWeekItems();
  const wks = [...new Set(old.map((c) => c.forWeek))].sort();
  const resolvedNow = D.commitments.filter((c) => c.forWeek < thisWeek() && c.resolvedAt && c.resolvedAt > Date.now() - 6 * 3600e3);
  let h = `<div class="wiz"><div class="wsteps"><span class="on">1 · Mark last week</span><span>2 · Plan this week</span></div>`;
  if (old.length) {
    h += `<div class="wq">Last week you committed to ${old.length + resolvedNow.length} item${old.length + resolvedNow.length > 1 ? 's' : ''} — mark each one<small>Done, Partly or Missed (with the reason). Anything not done rolls into this week with a carry-over count.</small></div>`;
    for (const w of wks) h += `<div class="dsec">Week of ${weekLabel(w)}</div>` + old.filter((c) => c.forWeek === w).map((c) => cRow(c, { review: true })).join('');
  } else h += '<div class="wq">All marked ✓<small>Now plan this week.</small></div>';
  if (resolvedNow.length) h += '<div class="dsec">Marked just now</div>' + resolvedNow.map((c) => cRow(c)).join('');
  body.innerHTML = h + '</div>';
  foot(old.length ? `<b>${old.length}</b> left to mark` : 'Last week is marked.', old.length ? btn('w-later', 'Later') : btn('w-toplan', 'Plan this week →', 'pri'));
}
function renderPlan(body) {
  const fw = dOpts.forWeek || thisWeek();
  const isThis = fw === thisWeek();
  const cs = weekCommitments(fw).filter((c) => c.status !== 'deferred');
  const committed = new Set(cs.map((c) => c.activityId).filter(Boolean));
  const sug = ranked().filter((x) => !committed.has(x.a.id)).slice(0, 6);
  let h = `<div class="wiz">${dOpts.fromReview ? '<div class="wsteps"><span class="dn">1 · Mark last week ✓</span><span class="on">2 · Plan this week</span></div>' : dOpts.fromClose ? '<div class="wsteps"><span class="dn">1 · Update ✓</span><span class="dn">2 · Mark ✓</span><span class="on">3 · Plan next week</span><span>4 · Report</span></div>' : ''}
    <div class="wq">Plan ${isThis ? 'this week' : 'the ensuing week'} · ${weekLabel(fw)}<small>${cs.length ? `${cs.length} commitment${cs.length > 1 ? 's' : ''} so far${cs.some((c) => c.carry) ? ', including carry-overs (↻)' : ''}.` : 'Nothing committed yet.'} Keep it realistic — urgent work will come.</small></div>`;
  if (ui.form && ui.form.inline === 'check') h += formHtml();
  h += cs.length ? cs.map((c) => cRow(c)).join('') : '';
  if (sug.length) h += `<div class="dsec">Suggestions — highest “work on next” score</div>` + sug.map(({ a, s }) => `<div class="sug" style="--k:${actColor(a)}"><div class="ct">${esc(fullTitle(a))}<small>${typeof a.pct === 'number' ? a.pct + '% · ' : ''}${esc(s.parts.slice(0, 2).map((p) => p.label).join(' · '))}</small></div><span class="mono muted">${s.total}</span><button type="button" class="rb ok" data-act="q-commit" data-id="${a.id}" data-w="${fw}">+ Commit</button></div>`).join('');
  body.innerHTML = h + '</div>';
  foot(`<b>${cs.length}</b> planned for ${weekLabel(fw)}`, btn('w-other', '+ Something else') + btn('w-planned', dOpts.fromClose ? 'Next: report →' : 'Save plan', 'pri', `data-w="${fw}"`));
}
let closeStep = 1;
function renderClose(body) {
  const wk = thisWeek(), s = closeStep;
  const steps = ['Update progress', 'Mark this week', 'Plan next week', 'Report'];
  let h = `<div class="wiz"><div class="wsteps">${steps.map((t, i) => `<span class="${i + 1 === s ? 'on' : i + 1 < s ? 'dn' : ''}">${i + 1} · ${t}${i + 1 < s ? ' ✓' : ''}</span>`).join('')}</div>`;
  if (s === 1) {
    const inWeek = new Set(weekCommitments(wk).map((c) => c.activityId));
    const acts = D.activities.filter((a) => isOpenAct(a) && (inWeek.has(a.id) || a.status === 'In Progress' || a.urgent)).sort((x, y) => inWeek.has(y.id) - inWeek.has(x.id));
    const since = parseYmd(wk).getTime();
    h += `<div class="wq">Week closing — update progress<small>One line per activity you worked on. Skip the ones that didn't move.</small></div>`;
    h += acts.map((a) => { const done = D.log.some((l) => l.activityId === a.id && l.at >= since && l.statusFrom != null); const p = typeof a.pct === 'number' ? a.pct : 0;
      return `<form class="upd${done ? ' saved' : ''}" data-upd="${a.id}" style="--c:${actColor(a)}"><div class="ct" title="${esc(fullTitle(a))}${inWeek.has(a.id) ? ' — committed this week' : ''}">${inWeek.has(a.id) ? '<span class="cdot" title="Committed this week"></span>' : ''}${esc(fullTitle(a))}</div>
        <input type="range" name="pct" min="0" max="100" step="5" value="${p}"><output>${typeof a.pct === 'number' ? p + '%' : '—'}</output>
        <input type="text" name="remark" maxlength="300" placeholder="${done ? 'saved ✓ — add more?' : 'what moved this week?'}">
        <span class="cbtns"><select name="status">${STATUSES.map((x) => `<option${x === a.status ? ' selected' : ''}>${x}</option>`).join('')}</select><button type="submit" class="rb ok">${done ? 'Saved ✓' : 'Save'}</button></span></form>`; }).join('') || '<div class="empty2">No open activities.</div>';
  } else if (s === 2) {
    const cs = weekCommitments(wk);
    h += `<div class="wq">Mark this week's commitments<small>Anything still open on Monday will be asked again.</small></div>` + (cs.length ? cs.map((c) => cRow(c)).join('') : '<div class="empty2">No commitments this week.</div>');
  } else if (s === 3) {
    body.innerHTML = h + '</div>';
    dOpts = { ...dOpts, forWeek: addDays(wk, 7), fromClose: true };
    renderPlan(body);
    $('dBtns').innerHTML = btn('cl-back', '← Back') + btn('w-other', '+ Something else') + btn('cl-next', 'Next: report →', 'pri');
    return;
  } else {
    h += `<div class="wq">Your Weekly Work Report<small>Section 1 from your activities, Section 2 from next week's commitments — same layout as your sample.</small></div><div class="dbtns">${btn('cl-report', 'Open the report →', 'pri')}</div>`;
  }
  body.innerHTML = h + '</div>';
  foot(s === 1 ? 'Saved rows turn green.' : '', (s > 1 ? btn('cl-back', '← Back') : btn('w-later', 'Later')) + (s < 4 ? btn('cl-next', 'Next →', 'pri') : btn('cl-finish', 'Finish', 'pri')));
}
function renderImpact(body) {
  if (!impact) { showTab('week'); return; }
  const a = act(impact.aid);
  const list = impact.list.map((id) => D.commitments.find((c) => c.id === id)).filter(Boolean);
  let h = `<div class="wiz"><div class="wq">“${esc(a ? a.title : 'New work')}” is urgent. This may push ${list.map((c) => `<b>${esc(cShort(c))}</b>`).join(', ').replace(/, (?=[^,]*$)/, ' and ')}.<small>Keep a commitment if you can still make it; defer it to next week if not (the reason is logged).</small></div>`;
  h += list.map((c) => {
    const kept = impact.kept.has(c.id);
    if (c.status !== 'pending' || kept) return cRow(c, { actions: c.status !== 'pending' }).replace('<div class="cbtns">', `<div class="cbtns">${kept ? '<span class="pill ok">kept</span>' : ''}`);
    let row = cRow(c, { actions: false });
    const pick = ui.pick && ui.pick.id === c.id;
    row = row.replace('<div class="cbtns"></div>', `<div class="cbtns"><button type="button" class="rb ok" data-act="i-keep" data-id="${c.id}">Keep</button><button type="button" class="rb def${pick ? ' sel' : ''}" data-act="c-pick" data-s="deferred" data-id="${c.id}">⏭ Defer</button></div>`);
    if (pick) {
      const p = ui.pick;
      row = row.replace(/<\/div>$/, `<div class="reasons"><span class="lbl">Why defer?</span>${REASONS.map(([k, l]) => `<button type="button" class="rchip${p.reason === k ? ' on' : ''}" data-act="c-reason" data-r="${k}">${l}</button>`).join('')}<input type="text" id="pickNote" placeholder="note (optional)" value="${esc(p.note || '')}"><button type="button" class="dbtn pri sm" data-act="c-confirm">Defer</button><button type="button" class="link" data-act="c-cancel">cancel</button></div></div>`);
    }
    return row;
  }).join('');
  body.innerHTML = h + '</div>';
  const open = list.filter((c) => c.status === 'pending' && !impact.kept.has(c.id)).length;
  foot(open ? `<b>${open}</b> to decide` : 'All decided.', btn('i-done', open ? 'Keep the rest' : 'Done', 'pri'));
}

// clicks from the Check-in tab (dash.js forwards the ones it doesn't know)
function checkClick(a, el) {
  const id = el.dataset.id;
  switch (a) {
    case 'w-later': snooze(wizMode() === 'close' ? 'close' : 'review', 2 * 3600e3); closeDrawer(); break;
    case 'w-toplan': showTab('check', { mode: 'plan', forWeek: thisWeek(), fromReview: true }); break;
    case 'q-commit': addCommitment({ activityId: id, forWeek: el.dataset.w }); toast('Committed ✓ — ✎ to add the deliverable'); renderTab(); renderCard(); break;
    case 'w-other': ui.form = { kind: 'commit', inline: 'check', forWeek: dOpts.forWeek || thisWeek(), other: true, back: 'check', backOpts: { ...dOpts } }; renderTab(); break;
    case 'w-planned': {
      const fw = el.dataset.w; D.flags[`planned:${fw}`] = true; save(); toast('Plan saved ✓'); renderCard();
      if (dOpts.back === 'report') { ui.rpt = null; showTab('report'); } else showTab('week');
      break;
    }
    case 'cl-next': closeStep = Math.min(4, closeStep + 1); dOpts = { mode: 'close' }; renderTab(); break;
    case 'cl-back': closeStep = Math.max(1, closeStep - 1); dOpts = { mode: 'close' }; renderTab(); break;
    case 'cl-report': case 'cl-finish':
      D.flags[`closed:${thisWeek()}`] = true; D.flags[`planned:${addDays(thisWeek(), 7)}`] = true; save(); closeStep = 1;
      ui.rpt = reportDefaults(thisWeek()); showTab('report'); ui.rpt = ui.rpt || reportDefaults(thisWeek()); renderCard(); break;
    case 'i-keep': impact.kept.add(id); renderTab(); break;
    case 'i-done': impact = null; renderCard(); showTab('week'); break;
  }
}
function checkSubmit(form) {
  if (form.dataset.upd) {
    const a = act(form.dataset.upd); if (!a) return;
    const pct = Number(form.elements.pct.value), status = form.elements.status.value, remark = form.elements.remark.value;
    logProgress(a, { pct: form.dataset.moved || status !== a.status ? pct : a.pct, status, remark });
    for (const c of D.commitments) if (c.activityId === a.id && c.status === 'pending') c.touchedAt = Date.now();
    save(); toast(`Saved: ${a.title}`); renderTab(); renderCard();
  }
}
function checkInput(t) {
  const f = t.closest('form.upd');
  if (f && t.name === 'pct') {
    f.dataset.moved = '1'; f.querySelector('output').textContent = t.value + '%';
    const st = f.elements.status;
    if (t.value === '100') st.value = 'Completed'; else if (Number(t.value) > 0 && (st.value === 'Not Started' || st.value === 'Completed')) st.value = 'In Progress';
  }
}
function checkChange() {}
