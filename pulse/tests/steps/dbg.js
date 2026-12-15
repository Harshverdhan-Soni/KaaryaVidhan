const M = (f) => f;
module.exports = [
  ['setup', null, 1500, M(({ MOCK }) => { MOCK.state.commitments=[{id:'c1',activityId:'x',projectId:null,text:'',deliverable:'Demo build',target:'2026-12-04',deps:'',forWeek:'2026-11-30',madeWeek:'2026-11-30',madeAt:1796353849358,status:'pending',reason:null,note:'',carry:1,origin:null,carriedFrom:null,resolvedAt:null,touchedAt:null,autoClosed:null}]; MOCK.ut++; return 1; })],
  ['a', `await new Promise(r=>setTimeout(r,800)); return window.__dbg()`, 100, 'wl'],
  ['doc', `const r=await fetch('/doc').catch(e=>null); return r? (await r.text()).slice(0,200) : 'no shim'`, 100, 'wl'],
];
