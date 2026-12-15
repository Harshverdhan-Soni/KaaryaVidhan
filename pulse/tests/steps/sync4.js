const W = (ms) => `await new Promise(r=>setTimeout(r,${ms}));`;
module.exports = [
  ['connect', `document.querySelector('[data-act=go-wl]').click(); ${W(300)} $('wlPw').value='test-pass'; document.querySelector('[data-act=wl-connect]').click(); ${W(1500)} return [wlOn(), D.wl.queue.length, wlFlushing]`, 300],
  ['wait', `${W(3000)} return [D.wl.queue.length, wlFlushing]`, 100],
  ['edit', `const a=D.activities.find(a=>!a.archived&&a.status!=='Completed'); a.due='2026-12-09'; save(); window.__a=a; return [a.wl, D.wl.queue.map(o=>o.t+':'+JSON.stringify(o.patch||'')), JSON.stringify(D.wl.shadow.a[a.wl])]`, 100],
  ['after', `${W(3000)} return [__a.due, D.wl.queue.length, JSON.stringify(D.wl.shadow.a[__a.wl])]`, 100],
  ['remote', null, 100, (({ MOCK }) => [].concat(...MOCK.state.projects.map(p=>p.activities)).filter(a=>a.due).map(a=>[a.name,a.due]))],
];
