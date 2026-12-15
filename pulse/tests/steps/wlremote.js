const W = (ms) => `await new Promise(r=>setTimeout(r,${ms}));`;
module.exports = [
  ['seed', null, 300, ({ MOCK }) => { const P=MOCK.state.projects; const p=P.find(p=>/Sahayak/i.test(p.name)&&!/Finance/.test(p.name)); const a=p.activities.find(a=>a.active!==false&&a.status!=='Completed'); a.focus=true; a.pct=20; a.status='In Progress';
     const q=P[0].activities.find(x=>x.status!=='Completed'&&x.active!==false); q.focus=true; MOCK.state.plan={order:[a.id,q.id],pin:a.id,at:Date.now()}; MOCK.ut++; global.__ids=[a.id,q.id]; return [a.name,q.name]; }],
  ['reload', `location.reload(); return 1`, 4000, 'wl'],
  ['before', `document.querySelector('nav.tabs button[data-tab=daily]').click(); ${W(500)} const as=document.getElementById('log-activity'); return as.options[as.selectedIndex].text`, 200, 'wl'],
  ['pulse-completes', null, 200, ({ MOCK }) => { const all=[].concat(...MOCK.state.projects.map(p=>p.activities)); const a=all.find(x=>x.id===global.__ids[0]); const p=MOCK.state.projects.find(p=>p.activities.includes(a));
     a.pct=100; a.status='Completed'; a.focus=false; MOCK.state.plan={order:[global.__ids[1]],pin:null,at:Date.now()}; MOCK.state.dailyLogs.push({id:'pl1',date:'2026-12-04',projectId:p.id,activityId:a.id,pct:100,status:'Completed',hours:0.5,note:'Done in Pulse',starAchievement:false}); MOCK.ut++; MOCK.push && MOCK.push(); return !!MOCK.push; }],
  ['after', `${W(2500)} const as=document.getElementById('log-activity'); return [as.options[as.selectedIndex]&&as.options[as.selectedIndex].text, document.getElementById('log-now-tag').innerText, document.getElementById('log-pct-readout').textContent]`, 200, 'wl'],
];
