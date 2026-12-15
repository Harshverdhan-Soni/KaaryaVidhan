const M=(f)=>f; const W=(ms)=>`await new Promise(r=>setTimeout(r,${ms}));`;
const s3=require('fs').readFileSync(__dirname+'/sync3.js','utf8').split('\n')[3];
module.exports = eval('['+s3+`
  ['seed-web', null, 100, M(({ MOCK }) => { const d=new Date(); const t=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); global.__t=t;
     const p=MOCK.state.projects[0], a=p.activities[0]; a.pct=50; a.status='In Progress'; a.baselinePct=10; a.baselineStatus='In Progress'; global.__a=[p.id,a.id];
     MOCK.state.dailyLogs=MOCK.state.dailyLogs.filter(l=>l.date!==t);
     MOCK.state.dailyLogs.push({id:'w1',date:'2026-12-01',projectId:p.id,activityId:a.id,pct:40,status:'In Progress',hours:1,note:'older',starAchievement:false});
     MOCK.state.dailyLogs.push({id:'w2',date:t,projectId:p.id,activityId:a.id,pct:60,status:'In Progress',hours:1.5,note:'Web entry A',starAchievement:false});
     MOCK.state.dailyLogs.push({id:'w3',date:t,projectId:'',activityId:'',pct:0,status:'',hours:0.5,note:'Meeting with FLA',starAchievement:false});
     MOCK.ut++; return t; })],
  ['open', \`await wlRefresh(true); ${W(500)} openDrawer('dlog'); ${W(500)} return [$('dTitle').textContent, [...document.querySelectorAll('.dlrow')].map(r=>r.textContent.replace(/\\\\s+/g,' ').slice(0,90)), $('dSum').innerText]\`, 300],
  ['shot:dlog-list', '', 300],
  ['edit', \`const r=[...document.querySelectorAll('.dlrow')].find(x=>/Web entry A/.test(x.textContent)); r.querySelector('[data-act=dl-edit]').click(); ${W(200)} $('dlPct').value=70; $('dlPct').dispatchEvent(new Event('input',{bubbles:true})); $('dlMins').value=120; $('dlNote').value='Web entry A (edited in Pulse)'; document.querySelector('[data-act=dl-star]').click(); return !!document.querySelector('.dlrow.editing')\`, 200],
  ['shot:dlog-edit', '', 300],
  ['save', \`document.querySelector('[data-act=dl-save]').click(); ${W(300)} return [[...document.querySelectorAll('.dlrow')].map(r=>r.textContent.replace(/\\\\s+/g,' ').slice(0,90)), $('dSum').innerText]\`, 200],
  ['flush1', \`await wlPoll(); ${W(2500)} return D.wl.queue.length\`, 200],
  ['remote-after-edit', null, 100, M(({ MOCK }) => { const l=MOCK.state.dailyLogs.find(x=>x.id==='w2'); const a=MOCK.state.projects[0].activities.find(x=>x.id===global.__a[1]); return [l.pct,l.hours,l.note,l.starAchievement,a.pct,a.status]; })],
  ['del-general', \`const r=[...document.querySelectorAll('.dlrow')].find(x=>/Meeting with FLA/.test(x.textContent)); r.querySelector('[data-act=dl-del]').click(); ${W(200)} const c=document.querySelector('.dlrow.confirm'); return c && c.textContent.replace(/\\\\s+/g,' ')\`, 200],
  ['shot:dlog-confirm', '', 300],
  ['del-yes', \`document.querySelector('[data-act=dl-delyes]').click(); ${W(300)} return [document.querySelectorAll('.dlrow').length, $('dSum').innerText]\`, 200],
  ['del-A', \`const r=[...document.querySelectorAll('.dlrow')].find(x=>/Web entry A/.test(x.textContent)); r.querySelector('[data-act=dl-del]').click(); ${W(150)} document.querySelector('[data-act=dl-delyes]').click(); ${W(300)} return document.querySelectorAll('.dlrow').length\`, 200],
  ['flush2', \`await wlPoll(); ${W(2500)} return D.wl.queue.length\`, 200],
  ['remote-after-del', null, 100, M(({ MOCK }) => { const a=MOCK.state.projects[0].activities.find(x=>x.id===global.__a[1]); return { left: MOCK.state.dailyLogs.filter(l=>['w1','w2','w3'].includes(l.id)).map(l=>l.id), act:[a.pct,a.status] }; })],
  ['pulled', \`await wlRefresh(true); ${W(500)} renderTab(); return [document.querySelectorAll('.dlrow').length, $('todayTxt').textContent, $('dSum').innerText]\`, 200],
]`);
