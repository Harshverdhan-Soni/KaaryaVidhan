const M = (f) => f;
const W = (ms) => `await new Promise(r=>setTimeout(r,${ms}));`;
module.exports = [
  ['setup', null, 1500, M(({ MOCK }) => { const P=MOCK.state.projects; MOCK.state.dailyLogs=[];
    MOCK.state.dailyLogs.push({id:'a1',date:'2026-12-01',projectId:P[0].id,activityId:P[0].activities[0].id,pct:90,status:'In Progress',hours:0.5,note:'Built task assignment flow',starAchievement:true});
    MOCK.state.dailyLogs.push({id:'a2',date:'2026-12-02',projectId:P[1].id,activityId:P[1].activities[0].id,pct:60,status:'In Progress',hours:0.05,note:'tiny',starAchievement:false});
    MOCK.ut++; try{}catch(e){} })],
  ['open', `localStorage.removeItem('kv-gemini-key'); Object.keys(localStorage).filter(k=>k.startsWith('kv-ai-summary-')).forEach(k=>localStorage.removeItem(k)); document.querySelector('nav.tabs button[data-tab=generate]').click(); ${W(500)} const c=document.querySelector('.ai-card'); c.scrollIntoView(); return c.innerText.slice(0,160)`, 300, 'wl'], ['wlshot:ai-key', '', 200],
  ['badkey', `document.getElementById('ai-key').value='AIzaBAD'; document.querySelector('[data-action=ai-save-key]').click(); ${W(800)} return document.querySelector('.ai-card').innerText.match(/Google did not accept[^\\n]*/)`, 300, 'wl'],
  ['goodkey', `document.querySelector('[data-action=ai-change-key]') && document.querySelector('[data-action=ai-change-key]').click(); ${W(200)} document.getElementById('ai-key').value='AIzaGOODKEY'; document.querySelector('[data-action=ai-save-key]').click(); ${W(800)} return [[...document.getElementById('ai-model').options].map(o=>o.value), document.getElementById('ai-model').value, localStorage.getItem('kv-gemini-key')]`, 300, 'wl'],
  ['gen', `document.querySelector('[data-action=ai-generate]').click(); ${W(1200)} const d=document.getElementById('ai-doc'); d.scrollIntoView(); window.scrollBy(0,-120); return d && d.innerHTML.slice(0,900)`, 300, 'wl'], ['wlshot:ai-doc', '', 200],
  ['prompt', null, 100, M(({ MOCK }) => { const c=MOCK.gemini.calls[0]; return { path:c.path, cfg:c.cfg, hasTiny: c.prompt.includes('tiny'), hasMain: c.prompt.includes('Built task assignment flow'), len: c.prompt.length }; })],
  ['edit', `const d=document.getElementById('ai-doc'); d.querySelector('p').append(' EDITED'); d.dispatchEvent(new Event('input')); document.querySelector('nav.tabs button[data-tab=daily]').click(); ${W(300)} document.querySelector('nav.tabs button[data-tab=generate]').click(); ${W(400)} return document.getElementById('ai-doc').innerText.includes('EDITED')`, 300, 'wl'],
  ['docx', `const b=window.__wlAiDocx(document.getElementById('ai-doc')); let s=''; for (let i=0;i<b.length;i+=8192) s+=String.fromCharCode.apply(null, b.subarray(i,i+8192)); window.__docx=btoa(s); return b.length`, 300, 'wl'],
  ['docxout', `return window.__docx`, 100, 'wl'],
  ['dark', `document.documentElement.setAttribute('data-theme','dark'); ${W(200)} document.querySelector('.ai-card').scrollIntoView(); return 1`, 300, 'wl'], ['wlshot:ai-dark', '', 200],
];
