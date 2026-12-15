module.exports = [
  ['seed', `seedFromReport(); D.flags.welcome=false; const a=D.activities.find(x=>!x.archived&&x.status==='In Progress'); D.pin={activityId:a.id,at:Date.now()}; save(); renderCard(); return 1`, 400],
  ['size720', null, 800, ({ card }) => { const b=card.getBounds(); card.setBounds({x:b.x,y:b.y,width:720,height:b.height}); return 1; }],
  ['m', `openDrawer('week'); await new Promise(r=>setTimeout(r,500)); renderCard(); const q=(s)=>{const e=document.querySelector(s); const b=e.getBoundingClientRect(); const cs=getComputedStyle(e); return [s,Math.round(b.left),Math.round(b.top),Math.round(b.width),Math.round(b.height),cs.display,cs.flexDirection,cs.whiteSpace]}; return [document.body.className, q('.mid'), q('#pinMark'),q('#scoreChip'),q('.eyebrow'),q('#todayM'),q('#todayM .tb'),q('#todayTxt'),q('#saveState'),q('#projName')]`, 300],
];
