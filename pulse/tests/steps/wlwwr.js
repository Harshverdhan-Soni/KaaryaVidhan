const M = (f) => f;
const W = (ms) => `await new Promise(r=>setTimeout(r,${ms}));`;
module.exports = [
  ['setup', null, 1500, M(({ MOCK }) => { const P=MOCK.state.projects; MOCK.state.dailyLogs=[];
    MOCK.state.dailyLogs.push({id:'a1',date:'2026-12-01',projectId:P[0].id,activityId:P[0].activities[0].id,pct:90,status:'In Progress',hours:0.5,note:'built task flow',starAchievement:true});
    MOCK.state.dailyLogs.push({id:'a3',date:'2026-12-02',projectId:P[5].id,activityId:P[5].activities[0].id,pct:100,status:'Completed',hours:1,note:'finished it',starAchievement:false});
    MOCK.state.dailyLogs.push({id:'a2',date:'2026-12-02',projectId:P[1].id,activityId:P[1].activities[0].id,pct:60,status:'In Progress',hours:0.05,note:'tiny',starAchievement:false});
    const mon='2026-11-30'; MOCK.state.weekData=MOCK.state.weekData||{}; const wk=MOCK.state.weekData[mon]; 
    if (wk) { wk.plannedNextWeek=[{activity:'KaaryaVidhan - roles',deliverable:'Role config',target_date:'2026-12-09',dependencies:''}]; wk.summary.overall_progress='On Track'; wk.resourceRequirements.Hardware.details='GPU server'; wk.deliverables=[]; wk.risks=[]; }
    MOCK.geminiReply={remarks:[{i:1,text:'Built the task assignment flow. Next step is role configuration.'}],key_achievements:[{label:'KaaryaVidhan',text:'Task assignment flow ready.'}],major_deliverables:'Completed X.',focus_next_week:'Role configuration.'};
    MOCK.ut++; return !!wk; })],
  ['open', `localStorage.removeItem('kv-gemini-key'); Object.keys(localStorage).filter(k=>k.startsWith('kv-ai-')).forEach(k=>localStorage.removeItem(k)); document.querySelector('nav.tabs button[data-tab=generate]').click(); ${W(500)} const c=document.querySelector('.wwr-card'); c.scrollIntoView(); return c.innerText.slice(0,300)`, 300, 'wl'], ['wlshot:wwr-top', '', 200],
  ['docx1', `const b=window.__wlWwrDocx('2026-11-30'); let s=''; for (let i=0;i<b.length;i+=8192) s+=String.fromCharCode.apply(null, b.subarray(i,i+8192)); return btoa(s)`, 100, 'wl'],
  ['key', `document.querySelector('details.ai-setup').open=true; document.getElementById('ai-key').value='AIzaGOODKEY'; document.querySelector('[data-action=ai-save-key]').click(); ${W(800)} return document.getElementById('ai-model').value`, 300, 'wl'],
  ['gen', `document.querySelector('[data-action=ai-generate]').click(); ${W(1200)} const r=[...document.querySelectorAll('.wwr-doc table')][0].innerText; return [r, document.querySelector('.ai-meta') && document.querySelector('.ai-meta').innerText]`, 300, 'wl'],
  ['prompt', null, 100, M(({ MOCK }) => { const c=MOCK.gemini.calls.slice(-1)[0]; return { tiny:c.prompt.includes('tiny'), has:c.prompt.includes('built task flow'), len:c.prompt.length }; })],
  ['docx2', `const b=window.__wlWwrDocx('2026-11-30'); let s=''; for (let i=0;i<b.length;i+=8192) s+=String.fromCharCode.apply(null, b.subarray(i,i+8192)); return btoa(s)`, 100, 'wl'],
  ['shot', `document.querySelector('.wwr-doc').scrollIntoView(); window.scrollBy(0,-200); return 1`, 300, 'wl'], ['wlshot:wwr-prev', '', 200],
  ['dark', `document.documentElement.setAttribute('data-theme','dark'); document.querySelector('.wwr-card').scrollIntoView(); ${W(200)} return 1`, 300, 'wl'], ['wlshot:wwr-dark', '', 200],
];
