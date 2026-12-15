const M = (f) => f;
const W = (ms) => `await new Promise(r=>setTimeout(r,${ms}));`;
const titles = `[...document.querySelectorAll('.tw-row .tw-title')].map(x=>x.textContent)`;
module.exports = [
  ['setup', null, 1500, M(({ MOCK }) => { const P=MOCK.state.projects; const acts=[]; P.forEach(p=>p.activities.forEach(a=>{ if (a.status!=='Completed' && a.active!==false && !a.archivedAt) acts.push(a); }));
    acts.slice(0,6).forEach(a=>a.focus=true); acts[0].due='2026-12-01'; acts[1].due='2026-12-07'; acts[2].due='2026-12-05'; acts[3].dueHistory=[{from:'2026-11-28',to:'2026-12-02'},{from:'2026-12-02',to:'2026-12-10'}]; acts[3].due='2026-12-10'; acts[4].urgent=true; acts[4].urgentAt=Date.now();
    MOCK.state.commitments=[{id:'c1',activityId:acts[1].id,projectId:null,text:'',deliverable:'Demo build',target:'2026-12-04',deps:'',forWeek:'2026-11-30',madeWeek:'2026-11-30',madeAt:Date.now()-86400000*3,status:'pending',reason:null,note:'',carry:1,origin:null,carriedFrom:null,resolvedAt:null,touchedAt:null,autoClosed:null}];
    MOCK.ut++; return acts.slice(0,6).map(a=>a.name); })],
  ['open', `document.documentElement.setAttribute('data-theme','light'); document.querySelector('nav.tabs button[data-tab=week]').click(); ${W(500)} return [${titles}, [...document.querySelectorAll('.tw-crow .tw-title')].map(x=>x.textContent)]`, 300, 'wl'],
  ['wlshot:tw-light', '', 200],
  ['up', `[...document.querySelectorAll('.tw-row')][3].querySelector('[data-action=tw-up]').click(); ${W(400)} return ${titles}.slice(0,4)`, 200, 'wl'],
  ['due-chip', `[...document.querySelectorAll('.tw-due.none')][0].click(); ${W(200)} document.querySelector('.tw-duepanel .btn').click(); ${W(300)} return document.querySelectorAll('.tw-due.none').length`, 200, 'wl'],
  ['plan-next', `document.querySelector('[data-action=tw-plan-next]').click(); ${W(300)} const s=document.getElementById('tw-f-act'); s.value=s.options[3].value; s.dispatchEvent(new Event('change',{bubbles:true})); document.getElementById('tw-f-del').value='Report draft'; document.querySelector('[data-action=tw-f-save]').click(); ${W(400)} return [...document.querySelectorAll('.tw-crow .tw-title')].map(x=>x.textContent)`, 300, 'wl'],
  ['partly-c1', `document.querySelector('.tw-crow[data-cid=c1] [data-st=partial]').click(); ${W(400)} return [...document.querySelectorAll('.tw-pill')].map(x=>x.textContent)`, 200, 'wl'],
  ['log', `document.querySelector('.tw-row [data-action=tw-log]').click(); ${W(300)} const ok=!!document.querySelector('.tw-row .dash-ql'); document.getElementById('dql-hours').value='20'; document.querySelector('[data-action=dash-log-save]').click(); ${W(600)} return ok`, 200, 'wl'],
  ['stored', null, 400, M(({ MOCK }) => ({ plan: MOCK.state.plan, commits: (MOCK.state.commitments||[]).map(c=>[c.id.slice(0,6),c.status,c.forWeek,c.carry,c.deliverable]), planned: (MOCK.state.weekData['2026-11-30']||{}).plannedNextWeek, logs: MOCK.state.dailyLogs.slice(-1).map(l=>[l.hours,l.note]) }))],
  ['risks', `document.querySelector('nav.tabs button[data-tab=weekly]').click(); ${W(500)} const rows=[...document.querySelectorAll('textarea[data-section=risks][data-field=risk]')].map(x=>x.value); const h=[...document.querySelectorAll('#panel-weekly h2')].find(h=>/Risks/.test(h.textContent)); h.scrollIntoView(); window.scrollBy(0,-140); return rows`, 300, 'wl'],
  ['wlshot:tw-risks', '', 200],
  ['report', `document.querySelector('nav.tabs button[data-tab=generate]').click(); ${W(500)} const d=JSON.parse(document.getElementById('report-json').value); return [d.risks.length, d.planned_next_week.length]`, 300, 'wl'],
  ['dark', `document.documentElement.setAttribute('data-theme','dark'); document.querySelector('nav.tabs button[data-tab=week]').click(); ${W(400)} const c=[...document.querySelectorAll('.card')].find(c=>/still open/.test(c.textContent)); c.scrollIntoView(); return 1`, 200, 'wl'], ['wlshot:tw-dark-commits', '', 200],
  ['mobile', null, 100, M(async ({ wlw }) => { wlw.setSize(420, 900); await new Promise(r=>setTimeout(r,500)); return 1; })],
  ['m', `window.scrollTo(0, document.querySelector('.tw-list').getBoundingClientRect().top + scrollY - 120); return 1`, 300, 'wl'], ['wlshot:tw-mobile', '', 200],
];
