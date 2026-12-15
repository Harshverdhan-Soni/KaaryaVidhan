module.exports = [
  ['seed', `seedFromReport(); D.flags.welcome=false; const a=D.activities.find(x=>!x.archived&&x.status==='In Progress'); const now=Date.now();
    D.log.push({id:'t1',activityId:a.id,at:now-3600e3,pctFrom:10,pctTo:20,statusFrom:'In Progress',statusTo:'In Progress',remark:'x',mins:120});
    D.log.push({id:'t2',activityId:a.id,at:now-600e3,pctFrom:20,pctTo:25,statusFrom:'In Progress',statusTo:'In Progress',remark:'y',mins:45});
    D.wl = D.wl || {}; D.wl.extraMins = {[ymd()]: 30};
    save(); renderCard(); await new Promise(r=>setTimeout(r,300)); return [$('todayTxt').textContent, $('todayM').className, $('todayFill').style.width, $('todayM').title]`, 500],
  ['shot:pday-card', '', 300],
  ['week', `openDrawer('week'); await new Promise(r=>setTimeout(r,400)); return [...document.querySelectorAll('.dsd')].map(e=>e.className+':'+e.querySelector('small').textContent)`, 300],
  ['shot:pday-week', '', 300],
  ['full', `D.log.push({id:'t3',activityId:D.log[0].activityId,at:Date.now()-60e3,pctFrom:25,pctTo:30,statusFrom:'In Progress',statusTo:'In Progress',remark:'z',mins:300}); renderCard(); return [$('todayTxt').textContent, $('todayM').className]`, 200],
];
