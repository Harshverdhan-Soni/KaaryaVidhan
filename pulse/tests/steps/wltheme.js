const M = (f) => f;
const tab = (t) => `document.querySelector('nav.tabs button[data-tab=${t}]').click(); await new Promise(r=>setTimeout(r,500)); window.scrollTo(0,0); return document.documentElement.getAttribute('data-theme')`;
const dark = (on) => `document.documentElement.setAttribute('data-theme','${on?'dark':'light'}'); return 1`;
module.exports = [
  ['logs', null, 1500, M(({ MOCK }) => { const p = MOCK.state.projects[1]; for (const [n, note] of [[70,'Development started and presented the first cut of the application to Director Sir.'],[100,'Application design and development up to book download feature completed.'],[0,'New assignment added'],[85,'Prepared new app widget; it now aligns with the daily work log ledger']]) MOCK.state.dailyLogs.push({ id: 'l' + n + Math.random(), date: '2026-12-02', projectId: p.id, activityId: p.activities[0].id, pct: n, status: n === 100 ? 'Completed' : n ? 'In Progress' : 'Not Started', hours: n === 85 ? 3 : 0, note, starAchievement: n === 85 }); MOCK.ut++; })],
  ['l0', dark(false), 300, 'wl'],
  ['d', tab('daily'), 300, 'wl'], ['wlshot:t-light-daily', '', 200],
  ['e', `const h=[...document.querySelectorAll('h2')].find(h=>/Entries for/.test(h.textContent)); window.scrollTo(0, h.getBoundingClientRect().top+scrollY-150); return h.textContent`, 300, 'wl'], ['wlshot:t-light-entries', '', 200],
  ['p', tab('projects'), 300, 'wl'], ['wlshot:t-light-projects', '', 200],
  ['w', tab('weekly'), 300, 'wl'], ['wlshot:t-light-weekly', '', 200],
  ['d1', dark(true), 300, 'wl'],
  ['dd', tab('daily'), 300, 'wl'], ['wlshot:t-dark-daily', '', 200],
  ['de', `const h=[...document.querySelectorAll('h2')].find(h=>/Entries for/.test(h.textContent)); window.scrollTo(0, h.getBoundingClientRect().top+scrollY-150); return 1`, 300, 'wl'], ['wlshot:t-dark-entries', '', 200],
  ['dp', tab('projects'), 300, 'wl'], ['wlshot:t-dark-projects', '', 200],
  ['dw', tab('weekly'), 300, 'wl'], ['wlshot:t-dark-weekly', '', 200],
  ['tabs', `return [...document.querySelectorAll('nav.tabs button[data-tab]')].map(b=>b.dataset.tab)`, 100, 'wl'],
];
