const M = (f) => f;
const W = (ms) => `await new Promise(r=>setTimeout(r,${ms}));`;
const sl = (v) => `const r=document.getElementById('log-pct'); r.value=${v}; r.dispatchEvent(new Event('input',{bubbles:true}));`;
const st = `return [document.getElementById('log-pct').value, document.getElementById('log-status').value, document.getElementById('log-pct-readout').textContent]`;
module.exports = [
  ['pick', `document.querySelector('nav.tabs button[data-tab=daily]').click(); ${W(300)} const p=document.getElementById('log-project'); p.value=p.options[1].value; p.dispatchEvent(new Event('change',{bubbles:true})); ${W(200)} const a=document.getElementById('log-activity'); a.value=a.options[1].value; a.dispatchEvent(new Event('change',{bubbles:true})); ${W(100)} ${st}`, 200, 'wl'],
  ['to100', `${sl(100)} ${st}`, 100, 'wl'],
  ['to80', `${sl(80)} ${st}`, 100, 'wl'],
  ['completed', `const s=document.getElementById('log-status'); s.value='Completed'; s.dispatchEvent(new Event('change',{bubbles:true})); ${st}`, 100, 'wl'],
  ['inprog', `const s=document.getElementById('log-status'); s.value='In Progress'; s.dispatchEvent(new Event('change',{bubbles:true})); ${st}`, 100, 'wl'],
  ['save', `${sl(100)} const s=document.getElementById('log-status'); s.value='In Progress'; document.getElementById('log-note').value='pct test'; [...document.querySelectorAll('button')].find(b=>/Add entry/.test(b.textContent)).click(); ${W(500)} return 1`, 100, 'wl'],
  ['stored', null, 100, M(({ MOCK }) => { const l=MOCK.state.dailyLogs.find(l=>l.note==='pct test'); return [l.pct,l.status]; })],
];
