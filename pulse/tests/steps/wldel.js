const W = (ms) => `await new Promise(r=>setTimeout(r,${ms}));`;
const pad=(n)=>String(n).padStart(2,'0'); const d0=new Date(); const today=`${d0.getFullYear()}-${pad(d0.getMonth()+1)}-${pad(d0.getDate())}`;
const A = (MOCK) => [].concat(...MOCK.state.projects.map(p=>p.activities)).find(a=>a.id===global.__aid);
module.exports = [
  ['seed', null, 300, ({ MOCK }) => { const p=MOCK.state.projects[0], a=p.activities[0]; global.__aid=a.id; MOCK.state.dailyLogs=MOCK.state.dailyLogs.filter(l=>l.activityId!==a.id);
     [[40,'2026-12-01'],[65,today],[50,today]].forEach((x,i)=>MOCK.state.dailyLogs.push({id:'tl'+i,date:x[1],projectId:p.id,activityId:a.id,pct:x[0],status:'In Progress',hours:0,note:'entry '+x[0]+'%',starAchievement:false}));
     a.pct=50; a.status='In Progress'; a.baselinePct=10; a.baselineStatus='In Progress'; return [a.name]; }],
  ['reload', `location.reload(); return 1`, 4000, 'wl'],
  ['daily', `document.querySelector('nav.tabs button[data-tab=daily]').click(); ${W(400)} return [...document.querySelectorAll('[data-action=remove-log]')].map(b=>b.dataset.log).filter(x=>/^tl/.test(x))`, 200, 'wl'],
  ['del65', `document.querySelector('[data-action=remove-log][data-log=tl1]').click(); ${W(1200)} return 1`, 200, 'wl'],
  ['after65', null, 100, ({ MOCK }) => { const a=A(MOCK); return [a.pct,a.status]; }],
  ['del50', `document.querySelector('[data-action=remove-log][data-log=tl2]').click(); ${W(1200)} return 1`, 200, 'wl'],
  ['after50', null, 100, ({ MOCK }) => { const a=A(MOCK); return [a.pct,a.status]; }],
];
