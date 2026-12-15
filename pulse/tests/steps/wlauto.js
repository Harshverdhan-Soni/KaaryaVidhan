const M = (f) => f;
const W = (ms) => `await new Promise(r=>setTimeout(r,${ms}));`;
module.exports = [
  ['setup', null, 1500, M(({ MOCK }) => { const P=MOCK.state.projects; MOCK.state.dailyLogs=[];
    const k=P[0], a0=k.activities[0]; a0.baselineStatus='In Progress'; a0.baselinePct=80;
    const s=P.find(p=>/Sahayak/i.test(p.name)&&!/Finance/.test(p.name)); const sa=s.activities[0];
    MOCK.state.dailyLogs.push({id:'l1',date:'2026-12-01',projectId:k.id,activityId:a0.id,pct:90,status:'In Progress',hours:0.5,note:'built task flow',starAchievement:false});
    MOCK.state.dailyLogs.push({id:'l2',date:'2026-12-03',projectId:k.id,activityId:a0.id,pct:100,status:'Completed',hours:1,note:'Task management module delivered and demonstrated',starAchievement:false});
    MOCK.state.dailyLogs.push({id:'l3',date:'2026-12-02',projectId:s.id,activityId:sa.id,pct:40,status:'In Progress',hours:1,note:'worked on '+sa.name,starAchievement:false});
    MOCK.state.weekData=MOCK.state.weekData||{};
    MOCK.state.weekData['2026-11-23']={reportingFrom:'2026-11-23',reportingTo:'2026-11-29',deliverables:[],progressTargets:[],challenges:[],resourceRequirements:{},plannedNextWeek:[
      {activity:k.name+' - '+a0.name,deliverable:'Working module',target_date:'2026-12-02',dependencies:''},
      {activity:s.name+' - '+sa.name,deliverable:'',target_date:'5 Dec 2026',dependencies:''},
      {activity:'Attend the national workshop',deliverable:'',target_date:'4 Dec 2026',dependencies:''}],intergroupCoordination:[],risks:[],approvalsRequired:[],summary:{}};
    delete MOCK.state.weekData['2026-11-30'];
    MOCK.ut++; return [k.name+' / '+a0.name, s.name+' / '+sa.name]; })],
  ['open', `document.querySelector('nav.tabs button[data-tab=weekly]').click(); ${W(500)} const cards=[...document.querySelectorAll('#panel-weekly .card')]; const rows=(i)=>[...cards[i].querySelectorAll('tbody tr')].map(tr=>[...tr.querySelectorAll('input,textarea')].map(x=>x.value).join(' | ')); return {del: rows(1), tgt: rows(2)}`, 300, 'wl'],
  ['shot', `document.querySelectorAll('#panel-weekly .card')[1].scrollIntoView(); window.scrollBy(0,-150); return 1`, 300, 'wl'], ['wlshot:auto-weekly', '', 200],
  ['edit', `const i=document.querySelector('#panel-weekly .card:nth-of-type(2) tbody textarea[data-field=outcome]') || [...document.querySelectorAll('textarea[data-section=deliverables][data-field=outcome]')][0]; i.value='My own outcome'; i.dispatchEvent(new Event('change',{bubbles:true})); ${W(300)} document.querySelector('nav.tabs button[data-tab=daily]').click(); ${W(200)} document.querySelector('nav.tabs button[data-tab=weekly]').click(); ${W(400)} return [...document.querySelectorAll('textarea[data-section=deliverables][data-field=outcome]')].map(x=>x.value+(x.dataset.autoSrc?' (auto)':' (own)'))`, 300, 'wl'],
  ['drop', `const b=[...document.querySelectorAll('button[data-action=remove-row][data-section=progressTargets]')].pop(); b.click(); ${W(400)} return [...document.querySelectorAll('textarea[data-section=progressTargets][data-field=target]')].map(x=>x.value)`, 300, 'wl'],
  ['stored', null, 100, M(({ MOCK }) => { const w=MOCK.state.weekData['2026-11-30']; return w && { del: w.deliverables, dismissed: w.autoDismissed }; })],
  ['report', `document.querySelector('nav.tabs button[data-tab=generate]').click(); ${W(500)} const d=JSON.parse(document.getElementById('report-json').value); return {del:d.deliverables, tgt:d.progress_targets}`, 300, 'wl'],
];
