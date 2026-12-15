const W=(ms)=>`await new Promise(r=>setTimeout(r,${ms}));`;
module.exports = [
  ['seed', `seedFromReport(); D.flags.welcome=false; const xs=D.activities.filter(x=>!x.archived&&x.status==='In Progress'); const now=Date.now();
    D.log.push({id:'t1',activityId:xs[0].id,at:now-3*3600e3,pctFrom:30,pctTo:45,statusFrom:'In Progress',statusTo:'In Progress',remark:'Reviewed the VAPT report and fixed 6 medium findings',mins:120,star:true});
    D.log.push({id:'t2',activityId:xs[1].id,at:now-3600e3,pctFrom:60,pctTo:65,statusFrom:'In Progress',statusTo:'In Progress',remark:'Informed the Noida team; follow-up mail to PMU',mins:45});
    D.log.push({id:'t3',activityId:xs[2].id,at:now-600e3,pctFrom:90,pctTo:100,statusFrom:'In Progress',statusTo:'Completed',remark:'',mins:0});
    D.wl={...(D.wl||{}), extraLogs:[{wlId:'w9',date:ymd(),pct:0,status:'',mins:30,note:'Weekly review meeting with FLA',star:false,pName:'',aName:''}], extraMins:{[ymd()]:30}};
    save(); renderCard(); openDrawer('dlog'); return 1`, 1500],
  ['shot:dl-list', '', 300],
  ['edit', `document.querySelector('[data-act=dl-edit][data-k=Lt2]').click(); ${W(300)} return 1`, 300],
  ['shot:dl-edit', '', 300],
  ['conf', `document.querySelector('[data-act=dl-cancel]').click(); ${W(150)} document.querySelector('[data-act=dl-del][data-k=Lt3]').click(); ${W(300)} return 1`, 300],
  ['shot:dl-conf', '', 300],
  ['size720', null, 900, ({ card }) => { const b=card.getBounds(); card.setBounds({x:b.x,y:b.y,width:720,height:b.height}); return 1; }],
  ['shot:dl-720', '', 300],
];
