const W = (ms) => `await new Promise(r=>setTimeout(r,${ms}));`;
const pad=(n)=>String(n).padStart(2,'0'); const D0=new Date(); const iso=(d)=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today=iso(D0); const mon=new Date(D0); mon.setDate(D0.getDate()-((D0.getDay()+6)%7));
const day=(i)=>{const d=new Date(mon); d.setDate(mon.getDate()+i); return iso(d);};
module.exports = [
  ['seed', null, 300, ({ MOCK }) => { const p=MOCK.state.projects[0], a=p.activities[0];
     MOCK.state.dailyLogs=MOCK.state.dailyLogs.filter(l=>!(l.date>=day(-7)&&l.date<=day(6)));
     [[day(-7),8.5],[day(-6),6],[day(-5),3],[day(-3),7],[today,2],[today,1.25]].forEach((x,i)=>{ if(x[0]<=today) MOCK.state.dailyLogs.push({id:'dm'+i,date:x[0],projectId:p.id,activityId:a.id,pct:10,status:'In Progress',hours:x[1],note:'n',starAchievement:false}); });
     MOCK.ut++; return [today, day(0)]; }],
  ['reload', `location.reload(); return 1`, 4000, 'wl'],
  ['daily', `document.querySelector('nav.tabs button[data-tab=daily]').click(); ${W(500)} const m=document.querySelector('.daymeter'); return [m.className, m.querySelector('.dm-val').innerText, m.querySelector('.dm-msg').innerText, [...m.querySelectorAll('.dm-day')].map(b=>b.className.replace('dm-day ','')+':'+b.querySelector('.dm-dh').innerText)]`, 200, 'wl'],
  ['wlshot:wlday-light', '', 200],
  ['lastweek', `document.getElementById('daily-date').value='${day(-5)}'; document.getElementById('daily-date').dispatchEvent(new Event('change',{bubbles:true})); ${W(400)} const m=document.querySelector('.daymeter'); return [document.getElementById('daily-date').value, m.className, m.querySelector('.dm-lbl').innerText, m.querySelector('.dm-msg').innerText, [...m.querySelectorAll('.dm-day')].map(b=>b.className.replace('dm-day ','')+':'+b.querySelector('.dm-dh').innerText)]`, 200, 'wl'],
  ['wlshot:wlday-lastweek', '', 200],
  ['add', `document.querySelector('[data-action=day-today]').click(); ${W(300)} const ps=document.getElementById('log-project'); ps.value=ps.options[1].value; ps.dispatchEvent(new Event('change',{bubbles:true})); ${W(150)} const as=document.getElementById('log-activity'); as.value=[...as.options].find(o=>o.value&&o.value!=='__add_new__').value; as.dispatchEvent(new Event('change',{bubbles:true})); document.getElementById('log-hours').value=45; document.getElementById('log-note').value='more'; [...document.querySelectorAll('button')].find(b=>/Add entry/.test(b.textContent)).click(); ${W(500)} return document.querySelector('.daymeter .dm-val').innerText`, 200, 'wl'],
  ['dark', `document.documentElement.setAttribute('data-theme','dark'); document.querySelector('nav.tabs button[data-tab=projects]').click(); ${W(150)} document.querySelector('nav.tabs button[data-tab=daily]').click(); ${W(300)} return 1`, 200, 'wl'],
  ['wlshot:wlday-dark', '', 200],
];
