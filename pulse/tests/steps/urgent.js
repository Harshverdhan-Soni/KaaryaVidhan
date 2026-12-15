const st = `return {now:cur.first.a.title, then:cur.second&&cur.second.a.title, card:document.getElementById('nName').textContent, tag:[...document.querySelectorAll('#qList .q')].filter(x=>x.querySelector('.qtag.then')).map(x=>act(x.dataset.q).title)}`;
module.exports = [
  ['seed', `seedFromReport(); D.flags.welcome=false; for (const c of overdueWeekItems()) resolveCommitment(c,'done'); for (const i of [0,2,3,10,14]) D.activities[i].focus=true; save(); renderCard(); await openDrawer('week'); ${st}`, 900],
  ['urgent-in-list', `const a=[...document.querySelectorAll('#qList .q')].map(x=>act(x.dataset.q))[3]; a.urgent=true; save(); renderCard(); renderTab(); ${st}`, 300],
  ['shot:urg', '', 200],
  ['manual-order', `D.activities.forEach(x=>x.urgent=false); D.queue=[...document.querySelectorAll('#qList .q')].map(x=>x.dataset.q); const a=act(D.queue[4]); a.urgent=true; save(); renderCard(); renderTab(); ${st}`, 300],
  ['shot:urg-manual', '', 200],
  ['urgent-not-in-list', `D.activities.forEach(x=>x.urgent=false); const o=D.activities.find(x=>!x.focus && isOpenAct(x) && x.status!=='On Hold'); o.urgent=true; save(); renderCard(); renderTab(); return [o.title, (${st.replace('return ','')}) ]`, 300],
  ['now-is-urgent', `D.activities.forEach(x=>x.urgent=false); cur.first.a.urgent=true; save(); renderCard(); renderTab(); ${st}`, 300],
];
