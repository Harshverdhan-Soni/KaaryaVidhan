module.exports = [
  ['seed', `seedFromReport(); D.flags.welcome=false; save(); renderCard(); const a=D.activities.find(x=>!x.archived&&x.status==='In Progress'); D.pin={activityId:a.id,at:Date.now()-33*60000}; openLog(a); await new Promise(r=>setTimeout(r,400)); return $('lgMins').value`, 600],
  ['shot:log-mins', '', 300],
  ['light', `document.body.classList.add('light'); return 1`, 200],
];
