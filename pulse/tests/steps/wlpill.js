const W = (ms) => `await new Promise(r=>setTimeout(r,${ms}));`;
const add = (pct, note) => `const r=document.getElementById('log-pct'); r.value=${pct}; r.dispatchEvent(new Event('input',{bubbles:true})); document.getElementById('log-hours').value=20; document.getElementById('log-note').value='${note}'; [...document.querySelectorAll('button')].find(b=>/Add entry/.test(b.textContent)).click(); ${W(700)} const as=document.getElementById('log-activity'), tg=document.getElementById('log-now-tag'); return [as.options[as.selectedIndex]&&as.options[as.selectedIndex].text, tg.innerText, tg.className]`;
module.exports = [
  ['seed', null, 300, ({ MOCK }) => { const P=MOCK.state.projects; const p=P.find(p=>/Sahayak/i.test(p.name)&&!/Finance/.test(p.name)); const a=p.activities.find(a=>a.active!==false&&a.status!=='Completed'); a.focus=true; a.pct=20; a.status='In Progress';
     const q=P[0].activities.find(x=>x.status!=='Completed'&&x.active!==false); q.focus=true; MOCK.state.plan={order:[a.id,q.id],pin:a.id,at:Date.now()}; MOCK.ut++; return [a.name,q.name]; }],
  ['reload', `location.reload(); return 1`, 4000, 'wl'],
  ['open', `document.querySelector('nav.tabs button[data-tab=daily]').click(); ${W(500)} return document.getElementById('log-now-tag').innerText`, 200, 'wl'],
  ['progress-now', add(40, 'some progress'), 300, 'wl'],
  ['pick-other', `const ps=document.getElementById('log-project'); const opt=[...ps.options].find(o=>/Drishti|APPSC|Anuvaad/.test(o.text)); ps.value=opt.value; ps.dispatchEvent(new Event('change',{bubbles:true})); ${W(200)} const as=document.getElementById('log-activity'); const ao=[...as.options].find(o=>o.value&&o.value!=='__add_new__'); as.value=ao.value; as.dispatchEvent(new Event('change',{bubbles:true})); ${W(200)} return [opt.text, ao.text, document.getElementById('log-now-tag').hidden]`, 200, 'wl'],
  ['other-complete', add(100, 'other done'), 300, 'wl'],
  ['wlshot:wlpill-other', '', 200],
  ['now-complete', add(100, 'now done'), 300, 'wl'],
  ['dark', `document.documentElement.setAttribute('data-theme','dark'); return 1`, 200, 'wl'], ['wlshot:wlpill-dark', '', 200],
];
