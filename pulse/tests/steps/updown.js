const L = `[...document.querySelectorAll('#qList .q')]`;
const order = `const R=${L}; return {list:R.map(x=>act(x.dataset.q).title), now:cur.first.a.title, then:cur.second&&cur.second.a.title, upFirstDisabled:R[0].querySelector('[data-act=q-up]').disabled, downLastDisabled:R[R.length-1].querySelector('[data-act=q-down]').disabled}`;
module.exports = [
  ['seed', `seedFromReport(); D.flags.welcome=false; for (const c of overdueWeekItems()) resolveCommitment(c,'done'); for (const i of [0,2,3,10,14]) D.activities[i].focus=true; save(); renderCard(); await openDrawer('week'); ${order}`, 900],
  ['shot:ud-before', '', 200],
  ['third-up', `${L}[2].querySelector('[data-act=q-up]').click(); await new Promise(r=>setTimeout(r,300)); ${order}`, 300],
  ['first-down', `${L}[0].querySelector('[data-act=q-down]').click(); await new Promise(r=>setTimeout(r,300)); ${order}`, 100],
  ['shot:ud-after', '', 50],
  ['reset', `document.querySelector('[data-act=q-reset]').click(); await new Promise(r=>setTimeout(r,300)); ${order}`, 300],
];
