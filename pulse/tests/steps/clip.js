const W=(ms)=>`await new Promise(r=>setTimeout(r,${ms}));`;
module.exports = [
  ['seed', `seedFromReport(); D.flags.welcome=false; const a=D.activities.find(x=>!x.archived&&x.status==='In Progress'); a.title='MoM- Sahayak AI by AGCL read and Start the work on it'; D.pin={activityId:a.id,at:Date.now()};
    D.log.push({id:'t1',activityId:a.id,at:Date.now()-3600e3,pctFrom:10,pctTo:20,statusFrom:'In Progress',statusTo:'In Progress',remark:'x',mins:360});
    save(); renderCard(); return 1`, 400],
  ['size720', null, 800, ({ card }) => { const b=card.getBounds(); card.setBounds({x:b.x,y:b.y,width:720,height:b.height}); return card.getBounds(); }],
  ['open', `openDrawer('week'); ${W(500)} renderCard(); const r=(id)=>{const e=document.getElementById(id)||document.querySelector(id); if(!e) return null; const b=e.getBoundingClientRect(); return [Math.round(b.top),Math.round(b.bottom)]}; const q=(sel)=>{const e=document.querySelector(sel); const b=e.getBoundingClientRect(); return [Math.round(b.left),Math.round(b.top),Math.round(b.width),Math.round(b.height)]}; return {tb:q('#todayM .tb'), txt:q('#todayTxt'), cls:document.getElementById('todayM').className, ss:q('#saveState'), win:innerWidth+'x'+innerHeight, card:r('#viewNow'), eyebrow:r('.eyebrow'), h1:r('#name'), foot:r('.footrow'), meter:r('#todayM')}`, 400],
  ['shot:clip720', '', 300],
];
