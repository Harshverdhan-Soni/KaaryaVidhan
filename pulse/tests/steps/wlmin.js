const M = (f) => f;
const W = (ms) => `await new Promise(r=>setTimeout(r,${ms}));`;
module.exports = [
  ['setup', null, 1500, M(({ MOCK }) => { MOCK.state.dailyLogs=[]; MOCK.ut++; })],
  ['add', `document.querySelector('nav.tabs button[data-tab=daily]').click(); ${W(300)} const p=document.getElementById('log-project'); p.value=p.options[1].value; p.dispatchEvent(new Event('change',{bubbles:true})); ${W(200)} const a=document.getElementById('log-activity'); a.value=a.options[1].value; a.dispatchEvent(new Event('change',{bubbles:true})); document.getElementById('log-hours').value='45'; document.getElementById('log-note').value='minutes test'; [...document.querySelectorAll('button')].find(b=>/Add entry/.test(b.textContent)).click(); ${W(600)} const row=[...document.querySelectorAll('#panel-daily tr')].find(r=>/minutes test/.test(r.textContent)); return [document.querySelector('label[for=log-hours]').textContent, row && row.innerText.replace(/\\s+/g,' '), document.body.innerText.match(/Total logged today: [^\\n]*/)[0]]`, 300, 'wl'],
  ['stored', null, 300, M(({ MOCK }) => MOCK.state.dailyLogs.map(l=>l.hours))],
  ['edit', `[...document.querySelectorAll('#panel-daily button')].find(b=>b.textContent.trim()==='Edit').click(); ${W(400)} return document.getElementById('log-hours').value`, 300, 'wl'],
  ['ql', `document.querySelector('.dash-toggle').click(); ${W(500)} document.querySelector('#dashboard-panel [data-action=toggle-dash-project]').click(); ${W(300)} document.querySelector('.dash-act-click').click(); ${W(300)} document.getElementById('dql-hours').value='10'; document.querySelector('[data-action=dash-log-save]').click(); ${W(800)} return [document.getElementById('dash-week-hours').textContent]`, 300, 'wl'],
  ['stored2', null, 300, M(({ MOCK }) => MOCK.state.dailyLogs.map(l=>l.hours))],
  ['rep', `document.querySelector('nav.tabs button[data-tab=generate]').click(); ${W(500)} const d=JSON.parse(document.querySelector('#panel-generate textarea').value); return d.ongoing_activities.map(a=>a.activity)`, 300, 'wl'],
  ['daytab', `document.querySelector('nav.tabs button[data-tab=daily]').click(); ${W(400)} const t=[...document.querySelectorAll('#panel-daily h2')].find(h=>/Entries/.test(h.textContent)); t.scrollIntoView(); window.scrollBy(0,-160); return 1`, 300, 'wl'], ['wlshot:min-entries', '', 200],
];
