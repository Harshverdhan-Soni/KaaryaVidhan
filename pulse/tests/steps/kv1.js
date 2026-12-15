// Pulse ↔ KaaryaVidhan, end to end, against KaaryaVidhan's local emulators (run with PULSE_KV_TEST=1).
// Needs `npm run emulators` (and the seed) in the KaaryaVidhan folder. Test login: EMP01 / 1111 (emulator seed only).
const M = (f) => f;
const owner = (p, o = {}) => fetch(`http://127.0.0.1:9000/${p}.json?ns=demo-kaarya`, { ...o, headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' } }).then((r) => r.json());
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let t0 = 0;
module.exports = [
  ['seed', `document.querySelector('[data-act=seed]').click(); await new Promise(r=>setTimeout(r,300)); showTab('settings'); return {backend: WLS.backend, commitments: D.commitments.length}`, 600],
  ['shot:k1-signin', `await openDrawer('settings'); showTab('settings');`, 900],
  ['badpin', `$('wlEmail').value='EMP01'; $('wlPw').value='9999'; document.querySelector('[data-act=wl-connect]').click(); await new Promise(r=>setTimeout(r,2500)); return $('wlMsg') && $('wlMsg').textContent`, 300],
  ['goodpin', `$('wlEmail').value='EMP01'; $('wlPw').value='1111'; document.querySelector('[data-act=wl-connect]').click(); await new Promise(r=>setTimeout(r,3000)); return [WLS.email, !!wlPreview, wlPreview && wlPreview.plan.projects]`, 300],
  ['shot:k2-preview', `showTab('settings');`, 900],
  ['adopt', `document.querySelector('[data-act=wl-adopt]').click(); await new Promise(r=>setTimeout(r,600)); return {projects: D.projects.filter(p=>!p.archived).map(p=>p.name), acts: D.activities.filter(a=>!a.archived).map(a=>a.title+' '+a.pct+'%'), queue: D.wl.queue.map(o=>o.t)}`, 5000],
  ['shot:k3-connected', `showTab('settings');`, 900],
  ['t0', null, 100, M(() => { t0 = Date.now(); })],
  ['log', `await closeDrawer(); const a=D.activities.find(a=>!a.archived && a.title==='Train model'); openLog(a); const r=$('lgPct'); r.value=Math.min(100,(a.pct||0)+15); r.dispatchEvent(new Event('input')); $('lgRemark').value='Logged from Pulse (KV test)'; if ($('lgMins')) { $('lgMins').value=25; $('lgMins').dispatchEvent(new Event('input')); } $('logForm').requestSubmit(); return [fullTitle(a), a.pct]`, 6000],
  ['check-log', null, 200, M(async () => {
    const day = (await owner(`dailyLogs/EMP01/${today()}`)) || {};
    const mine = Object.entries(day).filter(([, e]) => e.note === 'Logged from Pulse (KV test)' && e.at >= t0);
    const ups = Object.values((await owner('updates/T1')) || {}).filter((u) => u.at >= t0);
    const t = await owner('tasks/T1/activities/A2');
    return { entries: mine.map(([id, e]) => ({ id, from: e.from, pct: e.pct, minutes: e.minutes })), progressRows: ups.length, progress: t.progress };
  })],
  ['plan', `const a=D.activities.find(a=>!a.archived && a.title==='Collect data'); D.pin={activityId:a.id, at:Date.now()}; a.urgent=true; a.urgentAt=Date.now(); save(); wlDiff(); await new Promise(r=>setTimeout(r,4000)); return D.wl.queue.length`, 300],
  ['check-plan', null, 200, M(async () => { const p = (await owner('plans/EMP01')) || {}; return { pin: p.pin, urgent: !!(p.flags && p.flags['T1~A1'] && p.flags['T1~A1'].urgent), commitments: Object.keys(p.commitments || {}).length }; })],
  ['kv-rename', null, 300, M(async () => { await owner('tasks/T1/activities/A1/title', { method: 'PUT', body: JSON.stringify('Collect data (renamed in KV)') }); })],
  ['poll', `await wlPoll(); return D.activities.filter(a=>/renamed in KV/.test(a.title)).map(a=>a.title)`, 400],
  ['kv-rename-back', null, 300, M(async () => { await owner('tasks/T1/activities/A1/title', { method: 'PUT', body: JSON.stringify('Collect data') }); })],
  ['shot:k4-card', `await closeDrawer(); setView('now'); renderCard();`, 1200],
  ['shot:k5-dlog', `await openDrawer('dlog'); showTab('dlog');`, 1200],
];
