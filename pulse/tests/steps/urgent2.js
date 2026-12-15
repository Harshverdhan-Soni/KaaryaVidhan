const L = `[...document.querySelectorAll('#qList .q')]`;
const st = `return {list:${L}.map(x=>(act(x.dataset.q).urgent?'!':'')+act(x.dataset.q).title), now:cur.first.a.title, then:cur.second&&cur.second.a.title, card:document.getElementById('nName').textContent}`;
module.exports = [
  ['seed', `seedFromReport(); D.flags.welcome=false; for (const c of overdueWeekItems()) resolveCommitment(c,'done'); for (const i of [0,2,3,10,14]) D.activities[i].focus=true; save(); renderCard(); await openDrawer('week'); D.queue=${L}.map(x=>x.dataset.q); save(); renderCard(); renderTab(); ${st}`, 900],
  ['pin-third', `const id=${L}[2].dataset.q; D.pin={activityId:id}; save(); renderCard(); renderTab(); ${st}`, 300],
  ['move-last-to-top', `for (let k=0;k<5;k++){ const r=${L}.pop(); const b=r.querySelector('[data-act=q-up]'); if(!b||b.disabled) break; b.click(); await new Promise(r=>setTimeout(r,80)); } ${st}`, 300],
  ['urgent-A', `const a=D.activities.find(x=>!x.focus&&isOpenAct(x)); a.urgent=true; a.urgentAt=Date.now(); save(); renderCard(); renderTab(); ${st}`, 300],
  ['urgent-B-later', `await new Promise(r=>setTimeout(r,20)); const a=act(${L}[3].dataset.q); a.urgent=true; a.urgentAt=Date.now(); save(); renderCard(); renderTab(); ${st}`, 300],
  ['shot:urg2', '', 200],
  ['unpin', `D.pin=null; save(); renderCard(); renderTab(); ${st}`, 300],
  ['clear-urgent', `D.activities.forEach(x=>{x.urgent=false; delete x.urgentAt}); save(); renderCard(); renderTab(); ${st}`, 300],
];
