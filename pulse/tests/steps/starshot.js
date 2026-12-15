module.exports = [
  ['seed', `seedFromReport(); D.flags.welcome=false; save(); renderCard(); const a=D.activities.find(x=>!x.archived&&x.status==='In Progress'); openLog(a); await new Promise(r=>setTimeout(r,300)); $('lgStar').click(); $('lgMins').value=60; $('lgRemark').value='Aligned Project Pulse with the Work Log'; return 1`, 500],
  ['shot:star', '', 300],
];
