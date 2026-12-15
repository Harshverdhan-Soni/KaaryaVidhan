const M=(f)=>f; const W=(ms)=>`await new Promise(r=>setTimeout(r,${ms}));`;
const s3=require('fs').readFileSync(__dirname+'/sync3.js','utf8').split('\n')[3];
module.exports = eval('['+s3+`
  ['open', \`${W(2000)} const a=D.activities.find(x=>!x.archived&&x.status==='In Progress'); setView('now'); renderCard(); openLog(a); ${W(200)} $('lgStar').click(); return [$('lgStar').className, $('lgStar').textContent]\`, 200],
  ['no-remark', \`$('lgMins').value=30; $('logForm').requestSubmit(); ${W(200)} return $('lgMsg').textContent\`, 200],
  ['save', \`$('lgRemark').value='Shipped the bulk import'; $('logForm').requestSubmit(); ${W(300)} const l=D.log.slice(-1)[0]; return [l.star, l.mins, l.remark, document.querySelector('.toast')&&document.querySelector('.toast').innerText]\`, 300],
  ['reopen', \`openLog(D.activities.find(x=>!x.archived&&x.status==='In Progress')); ${W(200)} return $('lgStar').classList.contains('on')\`, 200],
  ['flush', \`await wlPoll(); ${W(3000)} return D.wl.queue.length\`, 300],
  ['remote', null, 100, M(({ MOCK }) => MOCK.state.dailyLogs.slice(-1).map(l=>[l.note,l.starAchievement,l.hours]))],
  ['web-unstar', null, 100, M(({ MOCK }) => { MOCK.state.dailyLogs.slice(-1)[0].starAchievement=false; MOCK.ut++; return 1; })],
  ['pull', \`await wlRefresh(true); ${W(500)} return D.log.filter(l=>l.remark==='Shipped the bulk import').map(l=>l.star)\`, 300],
]`);
