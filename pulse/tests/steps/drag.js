const drag = (fromIdx, toIdx, after) => `const rows=[...document.querySelectorAll('#qList .q')]; const from=rows[${fromIdx}], to=rows[${toIdx}]; const dt=new DataTransfer();
  from.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:dt})); const r=to.getBoundingClientRect(); const y=r.top+(${after}? r.height-3 : 3);
  to.dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,clientY:y,dataTransfer:dt})); to.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,clientY:y,dataTransfer:dt})); from.dispatchEvent(new DragEvent('dragend',{bubbles:true}));
  await new Promise(r=>setTimeout(r,200)); return {list:[...document.querySelectorAll('#qList .q')].map(x=>act(x.dataset.q).title), now:cur.first.a.title, then:cur.second&&cur.second.a.title, pinned:cur.pinned}`;
module.exports = [
  ['seed', `seedFromReport(); D.flags.welcome=false; for (const c of overdueWeekItems()) resolveCommitment(c,'done'); for (const i of [0,2,3,10,14]) D.activities[i].focus=true; save(); renderCard(); await openDrawer('week'); return {list:[...document.querySelectorAll('#qList .q')].map(x=>act(x.dataset.q).title), now:cur.first.a.title, then:cur.second.a.title}`, 900],
  ['shot:98-order-score', '', 200],
  ['move-last-to-second', drag(4, 1, false), 300],
  ['pin-third', `document.querySelector('[data-act=a-pin][data-id="'+[...document.querySelectorAll('#qList .q')][2].dataset.q+'"]').click(); await new Promise(r=>setTimeout(r,200)); return {now:cur.first.a.title, then:cur.second.a.title}`, 300],
  ['move-to-top-while-pinned', drag(3, 0, false), 300],
  ['shot:99-order-manual', '', 200],
  ['newly-active-joins-end', `D.activities[9].focus=true; save(); renderCard(); renderTab(); return [...document.querySelectorAll('#qList .q')].map(x=>act(x.dataset.q).title).slice(-1)`, 300],
  ['reset', `document.querySelector('[data-act=q-reset]').click(); await new Promise(r=>setTimeout(r,200)); return [D.queue.length, cur.first.a.title]`, 300],
];
