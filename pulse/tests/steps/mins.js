const M = (f) => f;
const W = (ms) => `await new Promise(r=>setTimeout(r,${ms}));`;
module.exports = [
  ['connect', `document.querySelector('[data-act=go-wl]').click(); ${W(300)} $('wlPw').value='test-pass'; document.querySelector('[data-act=wl-connect]').click(); ${W(1500)} if (typeof wlPreview!=='undefined' && wlPreview && document.querySelector('[data-act=wl-adopt]')) { document.querySelector('[data-act=wl-adopt]').click(); ${W(1500)} } return [wlOn(), D.activities.filter(a=>!a.archived).length]`, 300],
  ['pin-log', `${W(2000)} const a=D.activities.find(x=>!x.archived&&x.status==='In Progress'); D.pin={activityId:a.id,at:Date.now()-42*60000}; setView('now'); renderCard(); openLog(a); ${W(300)} return [a.title, $('lgMins').value]`, 200],
  ['shot:log-mins', '', 200],
  ['save', `const v=$('lgPct'); v.value=Number(v.value)+10; v.dispatchEvent(new Event('input')); $('lgMins').value=45; $('lgRemark').value='Tuned queries'; $('logForm').requestSubmit(); ${W(300)} return D.log.slice(-1)[0].mins`, 300],
  ['time-only', `const a=D.activities.find(x=>!x.archived&&x.status==='In Progress'); openLog(a); ${W(200)} $('lgMins').value=20; $('logForm').requestSubmit(); ${W(300)} const l=D.log.slice(-1)[0]; return [l.mins, l.pctTo===l.pctFrom]`, 300],
  ['flush', `await wlPoll(); ${W(3000)} return D.wl.queue.length`, 300],
  ['remote', null, 100, M(({ MOCK }) => MOCK.state.dailyLogs.slice(-2).map(l=>[l.note,l.hours,l.pct]))],
  ['remote-edit', null, 100, M(({ MOCK }) => { const l=MOCK.state.dailyLogs.slice(-1)[0]; l.hours=0.5; MOCK.bump && MOCK.bump(); return 1; })],
  ['pull', `D.wl.updateTime='x'; await wlPoll(); ${W(800)} return D.log.filter(l=>l.mins).slice(-2).map(l=>[l.remark,l.mins])`, 300],
];
