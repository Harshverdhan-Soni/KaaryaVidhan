const M = (f) => f;
module.exports = [
  // fresh Pulse → Welcome → Connect my Work Log, with the API key restricted to a website
  ['restrict', null, 100, M(({ MOCK }) => { MOCK.refererBlock = true; })],
  ['welcome', `document.querySelector('[data-act=go-wl]').click(); await new Promise(r=>setTimeout(r,300)); $('wlPw').value='test-pass'; document.querySelector('[data-act=wl-connect]').click(); await new Promise(r=>setTimeout(r,900)); return $('wlMsg') && $('wlMsg').textContent`, 300],
  ['with-ref', `$('wlPw').value='test-pass'; $('wlRef').value='https://kaaryavidhan-worklog.netlify.app/'; document.querySelector('[data-act=wl-connect]').click(); await new Promise(r=>setTimeout(r,1200)); return [wlOn(), D.projects.filter(p=>!p.archived).length, !!wlPreview]`, 300],
  ['seen-ref', null, 100, M(({ MOCK }) => MOCK.seenReferer)],
  ['plan-next', `addCommitment({activityId: D.activities.find(a=>!a.archived&&a.status!=='Completed').id, deliverable:'Demo to Director', forWeek: addDays(thisWeek(),7), deps:'Noida team'}); addCommitment({text:'Prepare PML practical exam', deliverable:'Question paper', forWeek: addDays(thisWeek(),7)}); return weekCommitments(addDays(thisWeek(),7)).length`, 2600],
  ['wl-week6', `document.querySelector('nav.tabs button[data-tab=weekly]').click(); await new Promise(r=>setTimeout(r,500)); const h=[...document.querySelectorAll('h2')].find(h=>/ensuing week/.test(h.textContent)); const card=h.closest('.card'); window.scrollTo(0, card.getBoundingClientRect().top + scrollY - 140); return [...card.querySelectorAll('tbody tr')].map(tr=>[...tr.querySelectorAll('input')].map(i=>i.value))`, 900, 'wl'],
  ['wlshot:78-worklog-section6', '', 200],
  // a hand-typed Section 6 row with the same activity is adopted, not duplicated; a Pulse item removed → row removed
  ['defer', `const c=weekCommitments(addDays(thisWeek(),7)).find(c=>c.text); D.commitments=D.commitments.filter(x=>x!==c); save(); return 'removed'`, 2600],
  ['after-defer', null, 100, M(({ MOCK }) => { const w = Object.values(MOCK.state.weekData).find((v) => (v.plannedNextWeek || []).some((r) => r.pid)); return w && w.plannedNextWeek.map((r) => r.activity); })],
  // session rejected → "sign in" state, changes queue; sign in again → queued change goes out, no preview
  ['revoke', null, 100, M(({ MOCK }) => { MOCK.revoked = true; })],
  ['log-revoked', `openLog(D.activities.find(a=>!a.archived && a.status!=='Completed')); $('lgRemark').value='Logged while signed out'; $('logForm').requestSubmit(); await new Promise(r=>setTimeout(r,2800)); return [wlState, WLS.connected, D.wl.queue.length, $('saveState').textContent]`, 300],
  ['unrevoke', null, 100, M(({ MOCK }) => { MOCK.revoked = false; })],
  ['relogin', `await openDrawer('settings'); showTab('settings'); $('wlPw').value='test-pass'; document.querySelector('[data-act=wl-connect]').click(); await new Promise(r=>setTimeout(r,2500)); return [wlOn(), !!wlPreview, D.wl.queue.length]`, 300],
  ['after-relogin', null, 100, M(({ MOCK }) => MOCK.state.dailyLogs.some((l) => l.note === 'Logged while signed out'))],
];
