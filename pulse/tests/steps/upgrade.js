const M = (f) => f;
const W = (ms) => `await new Promise(r=>setTimeout(r,${ms}));`;
module.exports = [
  ['connect', `document.querySelector('[data-act=go-wl]').click(); ${W(300)} $('wlPw').value='test-pass'; document.querySelector('[data-act=wl-connect]').click(); ${W(1500)} if (typeof wlPreview!=='undefined' && wlPreview && document.querySelector('[data-act=wl-adopt]')) { document.querySelector('[data-act=wl-adopt]').click(); ${W(1500)} } return [wlOn(), D.activities.filter(a=>!a.archived).length]`, 300],
  ['old-state', `${W(2500)} const xs=D.activities.filter(a=>!a.archived&&a.status!=='Completed'); xs[0].due='2026-12-15'; xs[0].focus=true; xs[1].urgent=true; xs[1].urgentAt=Date.now(); xs[1].focus=true; D.queue=[xs[1].id,xs[0].id]; D.pin={activityId:xs[0].id,at:Date.now()};
     D.commitments.push({id:'c_old1', activityId:xs[0].id, deliverable:'Old commit', forWeek:thisWeek(), madeWeek:thisWeek(), madeAt:Date.now(), status:'pending', target:'2026-12-05'});
     const sh=D.wl.shadow; for (const k of Object.keys(sh.a)) for (const f of ['due','deps','urgent','urgentAt','focus','dueHistory']) delete sh.a[k][f]; delete sh.plan; sh.c={}; D.wl.queue=[];
     await W.save(D); return [xs[0].title, xs[1].title]`, 300],
  ['remote-before', null, 100, M(({ MOCK }) => ({ due: [].concat(...MOCK.state.projects.map(p=>p.activities)).filter(a=>a.due).length, plan: !!MOCK.state.plan, commits: (MOCK.state.commitments||[]).length }))],
  ['restart-poll', `await wlPoll(); ${W(3000)} return D.wl.queue.length`, 300],
  ['remote-after', null, 100, M(({ MOCK }) => { const all=[].concat(...MOCK.state.projects.map(p=>p.activities)); return { due: all.filter(a=>a.due).map(a=>[a.name,a.due]), focus: all.filter(a=>a.focus).map(a=>a.name), urgent: all.filter(a=>a.urgent).map(a=>a.name), plan: MOCK.state.plan, commits: (MOCK.state.commitments||[]).map(c=>c.deliverable) }; })],
];
