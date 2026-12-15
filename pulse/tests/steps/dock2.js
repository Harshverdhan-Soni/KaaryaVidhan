module.exports = [
  ['seed', `document.querySelector('[data-act=seed]').click(); await new Promise(r=>setTimeout(r,400)); await closeDrawer(); $('tDock').click();`, 1500],
  ['icon:60-icon-checkin', '', 200],
  ['calm', `for (const c of overdueWeekItems()) resolveCommitment(c,'done'); addCommitment({activityId:D.activities[14].id, target: addDays(ymd(),2)}); addCommitment({activityId:D.activities[16].id, target: addDays(ymd(),2)}); const c=addCommitment({activityId:D.activities[0].id, target: addDays(ymd(),2)}); resolveCommitment(c,'done'); renderCard(); return weekCommitments(thisWeek()).length`, 800],
  ['icon:61-icon-calm', '', 200],
];
