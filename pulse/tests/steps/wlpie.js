const M = (f) => f;
module.exports = [
  ['logs', null, 1500, M(({ MOCK }) => { MOCK.state.projects.slice(0,4).forEach((p,i)=>{ if(!p.activities[0]) return; MOCK.state.dailyLogs.push({ id:'x'+i, date:'2026-12-02', projectId:p.id, activityId:p.activities[0].id, pct:50, status:'In Progress', hours:1+i, note:'n'+i, starAchievement:false }); }); MOCK.ut++; })],
  ['open', `document.querySelector('.dash-toggle').click(); await new Promise(r=>setTimeout(r,800)); const c=document.getElementById('effort-pie'); const p=document.getElementById('dashboard-panel'); return {panel: p && getComputedStyle(p).display, hidden: p && p.hidden, pie: !!c, w: c&&c.width, h:c&&c.height, txt: p && p.innerText.slice(0,200)}`, 300, 'wl'],
  ['sc', `const c=document.getElementById('effort-pie')||document.getElementById('dashboard-panel'); c && c.scrollIntoView({block:'center'}); return 1`, 400, 'wl'], ['wlshot:pie-light', '', 200],
  ['dk', `document.documentElement.setAttribute('data-theme','light'); document.querySelector('.theme-toggle').click(); await new Promise(r=>setTimeout(r,400)); document.getElementById('effort-pie').scrollIntoView({block:'center'}); return document.documentElement.getAttribute('data-theme')`, 400, 'wl'], ['wlshot:pie-dark', '', 200],
  ['daily', `const b=[...document.querySelectorAll('#dashboard-panel button')].find(b=>b.textContent.trim()==='Daily'); b.click(); await new Promise(r=>setTimeout(r,500)); const c=document.getElementById('effort-pie'); c&&c.scrollIntoView({block:'center'}); return !!c`, 400, 'wl'], ['wlshot:pie-daily', '', 200],
];
