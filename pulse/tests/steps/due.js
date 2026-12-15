const L = `[...document.querySelectorAll('#qList .q')]`;
module.exports = [
  ['seed', `seedFromReport(); D.flags.welcome=false; for (const c of overdueWeekItems()) resolveCommitment(c,'done'); const xs=D.activities.filter(a=>isOpenAct(a)&&a.status!=='Completed').slice(0,5); xs.forEach(a=>{a.focus=true; a.due=null;}); xs[0].due=addDays(ymd(),-3); xs[1].due=addDays(ymd(),1); xs[2].due=addDays(ymd(),6); xs[2].pct=20; D.log.push({id:uid(),activityId:xs[2].id,at:Date.now()-10*DAY,pctFrom:0,pctTo:10,statusFrom:'',statusTo:'In Progress',remark:''}); xs[3].dueHistory=[{from:'2026-11-27',to:'2026-12-01'},{from:'2026-12-01',to:'2026-12-08'}]; xs[3].due='2026-12-08'; save(); renderCard(); await openDrawer('week'); return xs.map(a=>[a.title, dueInfo(a)])`, 900],
  ['shot:due-badges', '', 200],
  ['open-chips', `const b=${L}.find(r=>r.querySelector('.dueb.none')).querySelector('.dueb.none'); b.click(); await new Promise(r=>setTimeout(r,200)); return [...document.querySelectorAll('.duechips .rb')].map(x=>x.textContent)`, 200],
  ['shot:due-chips', '', 200],
  ['pick-fri', `const id=document.querySelector('.duechips .rb').dataset.id; document.querySelector('.duechips .rb').click(); await new Promise(r=>setTimeout(r,200)); return [act(id).due, (act(id).dueHistory||[]).length, document.querySelector('.duenudge')&&document.querySelector('.duenudge').innerText]`, 200],
  ['move', `const a=D.activities.find(x=>x.due&&x.focus&&dueInfo(x).kind==='soon'); setDue(a, addDays(a.due,7)); save(); renderTab(); return [a.due, dueInfo(a)]`, 200],
  ['commit-sets-due', `const a=D.activities.find(x=>x.focus&&!x.due&&x.status!=='Completed'); showTab('add',{kind:'commit',activityId:a.id}); await new Promise(r=>setTimeout(r,200)); const f=document.getElementById('theForm'); f.querySelector('[name=target]').value=addDays(ymd(),2); f.requestSubmit(); await new Promise(r=>setTimeout(r,300)); return [a.title, a.due]`, 300],
];
