const M = (f) => f;   // main-side step
module.exports = [
  ['wl-seeded', null, 200, M(({ MOCK }) => ({ hasState: !!MOCK.state, projects: MOCK.state && MOCK.state.projects.map((p) => p.name + ' [' + p.activities.length + ']'), logs: MOCK.state && MOCK.state.dailyLogs.length }))],
  ['wlshot:70-worklog-before', '', 300],
  // Pulse: start from the Oct report (to test the mapping), then connect with a wrong password
  ['seed', `document.querySelector('[data-act=seed]').click(); await new Promise(r=>setTimeout(r,300)); for (const c of overdueWeekItems()) resolveCommitment(c,'missed',{reason:'urgent'}); addCommitment({activityId: D.activities[1].id, deliverable:'Leave-approval agent demo', forWeek: addDays(thisWeek(),7), deps:'Intern'}); showTab('settings'); return D.commitments.length`, 600],
  ['badpw', `$('wlEmail').value='harshverdhans@cdac.in'; $('wlPw').value='wrong'; document.querySelector('[data-act=wl-connect]').click(); await new Promise(r=>setTimeout(r,800)); return $('wlMsg') && $('wlMsg').textContent`, 300],
  ['goodpw', `$('wlPw').value='test-pass'; document.querySelector('[data-act=wl-connect]').click(); await new Promise(r=>setTimeout(r,900)); return [!!wlPreview, wlPreview && wlPreview.plan.rows]`, 300],
  ['shot:71-pulse-preview', `await openDrawer('settings'); showTab('settings');`, 900],
  ['adopt', `document.querySelector('[data-act=wl-adopt]').click(); await new Promise(r=>setTimeout(r,600)); return {projects: D.projects.filter(p=>!p.archived).map(p=>p.name+' ('+p.role+','+p.priority+')'), commitments: D.commitments.filter(c=>c.forWeek>=thisWeek()).map(c=>[cTitle(c), c.forWeek, !!c.activityId]), queue: D.wl.queue.map(o=>o.t)}`, 2500],
  ['after-adopt', null, 200, M(({ MOCK }) => ({ log: MOCK.log.slice(-4), planned: Object.entries(MOCK.state.weekData).filter(([k, v]) => (v.plannedNextWeek || []).some((r) => r.pid)).map(([k, v]) => [k, v.plannedNextWeek]) }))],
  ['shot:72-pulse-projects', `showTab('projects', {focusProj: D.projects[0].id});`, 700],
  // Pulse: log progress on the work-on-next item, add a new activity in an existing project
  ['log', `await closeDrawer(); openLog(); const r=$('lgPct'); r.value=55; r.dispatchEvent(new Event('input')); $('lgRemark').value='Pulse sync test: audit trail module reviewed'; $('logForm').requestSubmit(); return [cur.first && fullTitle(cur.first.a)]`, 600],
  ['addact', `const p=D.projects.find(p=>!p.archived); showTab('add',{kind:'activity', projectId:p.id}); await new Promise(r=>setTimeout(r,200)); const f=$('theForm'); f.title.value='Pulse-created activity'; f.objective.value='Created from Project Pulse'; f.status.value='In Progress'; f.pct.value=10; f.requestSubmit(); return p.name`, 2600],
  ['check1', null, 200, M(({ MOCK }) => { const s = MOCK.state; const l = s.dailyLogs.filter((x) => /Pulse/.test(x.note) || /New assignment|Added/.test(x.note)).slice(-3); const a = s.projects.flatMap((p) => p.activities.map((x) => [p.name, x])).filter(([, x]) => x.name === 'Pulse-created activity'); return { logs: l, newAct: a.map(([p, x]) => [p, x.status, x.pct, x.id]), commits: MOCK.log.filter((x) => x === 'rest-commit').length }; })],
  // the Work Log page shows it (its live listener) — today's Daily Log
  ['wlshot:73-worklog-daily', `document.querySelector('nav.tabs button[data-tab=daily]').click();`, 1500, 'wl'],
  ['wl-weekly', `document.querySelector('nav.tabs button[data-tab=weekly]').click(); await new Promise(r=>setTimeout(r,500)); const h=[...document.querySelectorAll('h2')].find(h=>/ensuing week/.test(h.textContent)); h && h.scrollIntoView(); return h && h.closest('.card').innerText.slice(0,400)`, 800, 'wl'],
  ['wlshot:74-worklog-planned', '', 200],
  // the Work Log page saves its own edit afterwards (whole-document save) — Pulse's data must survive
  ['wl-edit', `document.querySelector('nav.tabs button[data-tab=daily]').click(); await new Promise(r=>setTimeout(r,300)); const t=document.getElementById('general-note-text'); if(!t) return 'no note box'; t.value='Note typed in the Work Log'; document.querySelector('[data-action=add-note]').click(); return 'ok'`, 1500, 'wl'],
  ['after-wl-edit', null, 200, M(({ MOCK }) => ({ pulseLog: MOCK.state.dailyLogs.some((l) => /audit trail module/.test(l.note)), wlNote: (MOCK.state.generalNotes || []).some((n) => /typed in the Work Log/.test(n.text)), lastWrites: MOCK.log.slice(-3) }))],
  // a rename in the Work Log reaches Pulse
  ['wl-rename', null, 300, M(({ MOCK }) => { const a = MOCK.state.projects[0].activities[0]; a.name = a.name + ' (renamed in WL)'; MOCK.ut++; return a.name; })],
  ['poll', `await wlPoll(); return D.activities.filter(a=>/renamed in WL/.test(a.title)).map(a=>a.title)`, 400],
  // conflict: someone saves between Pulse's read and write → Pulse re-reads and retries
  ['conflict', `MOCK_X=1; openLog(D.activities.find(a=>!a.archived && a.status!=='Completed')); $('lgRemark').value='Conflict test'; $('logForm').requestSubmit();`, 100, null],
  ['bump', null, 3500, M(({ MOCK }) => { MOCK.bumpOnce = true; })],
  ['after-conflict', null, 200, M(({ MOCK }) => ({ log: MOCK.log.slice(-5), saved: MOCK.state.dailyLogs.some((l) => l.note === 'Conflict test') }))],
  // offline: changes queue up, then go out
  ['offline', null, 100, M(({ MOCK }) => { MOCK.offline = true; })],
  ['log-off', `openLog(D.activities.find(a=>!a.archived && a.status!=='Completed')); $('lgRemark').value='Logged while offline'; $('logForm').requestSubmit(); await new Promise(r=>setTimeout(r,2600)); return [wlState, D.wl.queue.length, $('saveState').textContent]`, 300],
  ['shot:75-card-offline', '', 100],
  ['online', null, 100, M(({ MOCK }) => { MOCK.offline = false; })],
  ['repoll', `await wlPoll(); await new Promise(r=>setTimeout(r,800)); return [wlState, D.wl.queue.length, $('saveState').textContent]`, 300],
  ['after-online', null, 100, M(({ MOCK }) => MOCK.state.dailyLogs.some((l) => l.note === 'Logged while offline'))],
  ['shot:76-card-synced', '', 100],
  // archive from Pulse → archived in the Work Log
  ['archive', `const a=D.activities.find(a=>a.title==='Pulse-created activity'); showTab('edit',{kind:'activity',id:a.id,edit:true}); await new Promise(r=>setTimeout(r,200)); document.querySelector('[data-act=f-del]').click(); await new Promise(r=>setTimeout(r,100)); document.querySelector('[data-act=f-del2]').click(); return a.archived`, 2600],
  ['after-archive', null, 100, M(({ MOCK }) => MOCK.state.projects.flatMap((p) => p.activities).filter((a) => a.name === 'Pulse-created activity').map((a) => [a.active, a.archivedAt]))],
  // settings box connected
  ['shot:77-settings-connected', `await openDrawer('settings');`, 900],
  // session expired
  ['expire', null, 100, M(({ MOCK }) => { MOCK.refreshFail = true; })],
  ['expire2', `await window.widget.wlApply([]); return 'x'`, 100],
];
