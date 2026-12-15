const setNow = (iso) => `const R = window.__RD || (window.__RD = Date); const off = new R('${iso}').getTime() - R.now();
  window.Date = class extends R { constructor(...a) { if (!a.length) super(R.now() + off); else super(...a); } static now() { return R.now() + off; } };`;
const spy = `window.__notes = []; notify = (t, b, tag) => window.__notes.push(t + ' | ' + b);`;
module.exports = [
  ['seed', `document.querySelector('[data-act=seed]').click(); await new Promise(r=>setTimeout(r,400));
     for (const c of overdueWeekItems()) resolveCommitment(c, c.activityId===D.activities[0].id ? 'missed' : 'done', {reason:'urgent'});
     D.flags['planned:'+thisWeek()] = true; save(); await closeDrawer(); ${spy}
     return weekCommitments(thisWeek()).map(c=>[cShort(c),c.carry])`, 900],
  ['wed', `${setNow('2026-12-02T12:00:00+05:30')} tickCheckins(); renderCard(); return [dow(), checkinDue(), window.__notes, banner && banner.html]`, 400],
  ['shot:30-wed-banner', '', 200],
  ['urgent', `const p=D.projects[1]; const a={id:uid(),projectId:p.id,title:'Urgent DG data request',objective:'',status:'Not Started',pct:0,remarks:'',due:null,deps:'',unplanned:true,urgent:true,createdAt:Date.now(),updatedAt:Date.now()}; D.activities.push(a); save(); renderCard(); return [cur.first.a.title, cur.first.s.total, cur.second.a.title, cur.second.s.total]`, 300],
  ['fri', `${setNow('2026-12-04T16:30:00+05:30')} tickCheckins(); renderCard(); return [checkinDue(), window.__notes.slice(-1), banner && banner.html]`, 400],
  ['shot:31-fri-banner', '', 200],
  ['mon', `${setNow('2026-12-07T10:00:00+05:30')} tickCheckins(); renderCard(); return [thisWeek(), checkinDue() && checkinDue().kind, overdueWeekItems().map(cShort), window.__notes.slice(-1)]`, 400],
  ['carry', `for (const c of overdueWeekItems()) resolveCommitment(c, 'missed', {reason:'new'}); return weekCommitments(thisWeek()).map(c=>[cShort(c), c.carry, c.forWeek])`, 300],
  ['open-week', `await openDrawer('week');`, 900],
  ['shot:32-week-slipped', '', 200],
  ['carry2', `${setNow('2026-12-14T10:00:00+05:30')} for (const c of overdueWeekItems()) resolveCommitment(c, 'partial', {reason:'blocked'}); renderCard(); showTab('history'); return weekCommitments(thisWeek()).map(c=>[cShort(c), c.carry])`, 500],
  ['shot:33-history-later', '', 200],
  ['undo', `const c = D.commitments.find(c=>c.forWeek==='2026-12-07' && c.status==='partial'); undoResolve(c); return [c.status, weekCommitments(thisWeek()).length]`, 300],
];
