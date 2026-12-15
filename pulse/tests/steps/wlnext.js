const W = (ms) => `await new Promise(r=>setTimeout(r,${ms}));`;
module.exports = [
  ['seed', null, 300, ({ MOCK }) => { const P=MOCK.state.projects; const p=P.find(p=>/Sahayak/i.test(p.name)&&!/Finance/.test(p.name)); const a=p.activities.find(a=>a.active!==false&&a.status!=='Completed'); a.focus=true; a.pct=20; a.status='In Progress';
     const q=P[0].activities.find(x=>x.status!=='Completed'&&x.active!==false); q.focus=true; MOCK.state.plan={order:[a.id,q.id],pin:a.id,at:Date.now()}; MOCK.ut++; global.__ids=[a.id,q.id]; return [a.name,q.name]; }],
  ['reload', `location.reload(); return 1`, 4000, 'wl'],
  ['before', `document.querySelector('nav.tabs button[data-tab=daily]').click(); ${W(500)} const as=document.getElementById('log-activity'); return as.options[as.selectedIndex].text`, 200, 'wl'],
  ['complete', `const r=document.getElementById('log-pct'); r.value=100; r.dispatchEvent(new Event('input',{bubbles:true})); document.getElementById('log-hours').value=30; document.getElementById('log-note').value='VAPT fixes closed'; [...document.querySelectorAll('button')].find(b=>/Add entry/.test(b.textContent)).click(); ${W(800)}
     const as=document.getElementById('log-activity'); return [as.options[as.selectedIndex]&&as.options[as.selectedIndex].text, document.getElementById('log-now-tag').innerText, document.getElementById('log-pct-readout').textContent]`, 300, 'wl'],
  ['wlshot:wlnext', '', 200],
  ['stored', null, 1500, ({ MOCK }) => { const all=[].concat(...MOCK.state.projects.map(p=>p.activities)); const a=all.find(x=>x.id===global.__ids[0]); return { a:[a.status,a.pct,a.focus,a.urgent], plan: MOCK.state.plan && [MOCK.state.plan.pin, MOCK.state.plan.order] }; }],
  ['week', `document.querySelector('nav.tabs button[data-tab=week]').click(); ${W(400)} return [...document.querySelectorAll('.tw-row .tw-tag, .tw-row [class*=now]')].slice(0,2).map(e=>e.closest('.tw-row')&&e.closest('.tw-row').innerText.split('\\n').slice(0,2).join(' '))`, 200, 'wl'],
];
