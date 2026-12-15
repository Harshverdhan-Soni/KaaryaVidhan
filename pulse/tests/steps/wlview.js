const W = (ms) => `await new Promise(r=>setTimeout(r,${ms}));`;
const st = `return {dash: !document.getElementById('dashboard-panel').hidden, view: document.body.classList.contains('dash-view'), visiblePanels: [...document.querySelectorAll('main > section.panel')].filter(p=>getComputedStyle(p).display!=='none').map(p=>p.id), sw: document.querySelector('.dash-toggle').getAttribute('aria-expanded')}`;
module.exports = [
  ['on', `document.documentElement.setAttribute('data-theme','light'); document.querySelector('nav.tabs button[data-tab=projects]').click(); ${W(300)} document.querySelector('.dash-toggle').click(); ${W(500)} window.scrollTo(0,0); ${st}`, 300, 'wl'], ['wlshot:v-dash', '', 200],
  ['tab', `document.querySelector('nav.tabs button[data-tab=generate]').click(); ${W(500)} ${st}`, 300, 'wl'], ['wlshot:v-generate', '', 200],
  ['on2', `document.querySelector('.dash-toggle').click(); ${W(400)} ${st}`, 300, 'wl'],
  ['same', `document.querySelector('nav.tabs button[data-tab=generate]').click(); ${W(400)} ${st}`, 300, 'wl'],
  ['dark', `document.documentElement.setAttribute('data-theme','dark'); document.querySelector('.dash-toggle').click(); ${W(400)} window.scrollTo(0,0); return 1`, 300, 'wl'], ['wlshot:v-dash-dark', '', 200],
];
