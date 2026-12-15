const W = (ms) => `await new Promise(r=>setTimeout(r,${ms}));`;
module.exports = [
  ['seed', null, 300, ({ MOCK }) => { const P=MOCK.state.projects; const p=P.find(p=>/Sahayak/i.test(p.name)&&!/Finance/.test(p.name))||P[1]; const a=p.activities.find(a=>a.active!==false&&a.status!=='Completed'); a.focus=true; a.pct=20; a.status='In Progress';
     const q=P[0].activities[0]; q.focus=true; MOCK.state.plan={order:[q.id,a.id],pin:a.id,at:Date.now()}; MOCK.ut++; global.__now=[p.name,a.name]; return global.__now; }],
  ['reload', `location.reload(); return 1`, 4000, 'wl'],
  ['daily', `document.querySelector('nav.tabs button[data-tab=daily]').click(); ${W(500)} const ps=document.getElementById('log-project'), as=document.getElementById('log-activity'); const ci=[...document.querySelectorAll('.combo-input')].map(i=>i.value);
     return [ps.options[ps.selectedIndex]&&ps.options[ps.selectedIndex].text, as.options[as.selectedIndex]&&as.options[as.selectedIndex].text, ci, document.getElementById('log-pct-readout').textContent, document.getElementById('log-status').value, !document.getElementById('log-now-tag').hidden]`, 200, 'wl'],
  ['wlshot:wlnow-light', '', 200],
  ['add', `document.getElementById('log-hours').value=25; document.getElementById('log-note').value='Worked on it'; document.querySelector('[data-action=add-log]') ? document.querySelector('[data-action=add-log]').click() : [...document.querySelectorAll('button')].find(b=>/Add entry/.test(b.textContent)).click(); ${W(600)} const as=document.getElementById('log-activity'); return [as.options[as.selectedIndex]&&as.options[as.selectedIndex].text, !document.getElementById('log-now-tag').hidden]`, 300, 'wl'],
  ['switch', `const ps=document.getElementById('log-project'); ps.value=ps.options[ps.options.length-1].value; ps.dispatchEvent(new Event('change',{bubbles:true})); ${W(200)} return document.getElementById('log-now-tag').hidden`, 200, 'wl'],
  ['dark', `document.documentElement.setAttribute('data-theme','dark'); document.querySelector('nav.tabs button[data-tab=projects]').click(); ${W(200)} document.querySelector('nav.tabs button[data-tab=daily]').click(); ${W(400)} return 1`, 200, 'wl'],
  ['wlshot:wlnow-dark', '', 200],
];
