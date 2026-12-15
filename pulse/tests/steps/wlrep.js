const M = (f) => f;
const W = (ms) => `await new Promise(r=>setTimeout(r,${ms}));`;
module.exports = [
  ['setup', null, 1500, M(({ MOCK }) => { const P=MOCK.state.projects; MOCK.state.dailyLogs=[];
    const add=(p,ai,h,note,d,star)=>MOCK.state.dailyLogs.push({id:'r'+Math.random(),date:d||'2026-12-01',projectId:P[p].id,activityId:P[p].activities[ai].id,pct:50,status:'In Progress',hours:h,note,starAchievement:!!star});
    add(0,0,0.25,'A quarter hour'); add(1,0,0,'zero hours',null,true); add(2,0,0.1,'six minutes'); add(3,0,0.1,'d1','2026-12-01'); add(3,0,'0.1','d2','2026-12-03'); add(4,0,2,'last week','2026-11-25');
    MOCK.ut++; return P.slice(0,5).map(p=>p.name+' / '+p.activities[0].name); })],
  ['gen', `document.querySelector('nav.tabs button[data-tab=generate]').click(); ${W(500)} const d=JSON.parse(document.querySelector('#panel-generate textarea').value); return {projects:d.project_name, acts:d.ongoing_activities.map(a=>a.activity+' :: '+a.remarks), ach:d.key_achievements, banner:document.querySelector('#panel-generate .banner.info').innerText}`, 300, 'wl'], ['wlshot:rep-light', '', 200],
];
