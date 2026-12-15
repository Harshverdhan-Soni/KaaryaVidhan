const W = (ms) => `await new Promise(r=>setTimeout(r,${ms}));`;
module.exports = [
  ['logs', null, 1200, (({ MOCK }) => { const p=MOCK.state.projects[0]; MOCK.state.dailyLogs.push({id:'h1',date:'2026-12-02',projectId:p.id,activityId:p.activities[0].id,pct:50,status:'In Progress',hours:2.5,note:'x',starAchievement:false}); MOCK.ut++; })],
  ['c', `document.documentElement.setAttribute('data-theme','dark'); ${W(200)} return 1`, 300, 'wl'], ['wlshot:b-dark-closed', '', 200],
  ['o', `document.querySelector('.dash-toggle').click(); ${W(400)} window.scrollTo(0,0); return document.querySelector('.dash-toggle').getAttribute('aria-expanded')`, 300, 'wl'], ['wlshot:b-dark-open', '', 200],
  ['l', `document.documentElement.setAttribute('data-theme','light'); ${W(200)} return 1`, 300, 'wl'], ['wlshot:b-light-open', '', 200],
  ['lc', `document.querySelector('.dash-toggle').click(); ${W(300)} return 1`, 300, 'wl'], ['wlshot:b-light-closed', '', 200],
];
