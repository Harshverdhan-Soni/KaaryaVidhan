const M=(f)=>f; const W=(ms)=>`await new Promise(r=>setTimeout(r,${ms}));`;
const s3=require('fs').readFileSync(__dirname+'/sync3.js','utf8').split('\n')[3];
module.exports = eval('['+s3+`
  ['before', \`${W(2000)} renderToday(); return $('todayTxt').textContent\`, 200],
  ['web-logs', null, 100, M(({ MOCK }) => { const p=MOCK.state.projects[0], a=p.activities[0]; const d=new Date(); const t=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
     MOCK.state.dailyLogs.push({id:'g1',date:t,projectId:'',activityId:'',pct:0,status:'',hours:0.5,note:'Meeting with FLA',starAchievement:false});
     MOCK.state.dailyLogs.push({id:'g2',date:t,projectId:p.id,activityId:a.id,pct:30,status:'In Progress',hours:1.5,note:'web work',starAchievement:false}); MOCK.ut++; return t; })],
  ['pull', \`await wlRefresh(true); ${W(600)} return [$('todayTxt').textContent, JSON.stringify(D.wl.extraMins)]\`, 300],
]`);
