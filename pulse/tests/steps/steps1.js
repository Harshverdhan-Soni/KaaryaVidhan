module.exports = [
  ['shot:01-welcome', '', 900],
  ['seed', `document.querySelector('[data-act=seed]').click();`, 900],
  ['shot:02-checkin-review', '', 300],
  ['close', `await closeDrawer();`, 900],
  ['shot:03-card-banner', '', 200],
  ['hover', `showWhy(true);`, 300],
  ['shot:04-score-why', `return [cur.first.a.title, cur.first.s.total, cur.second && cur.second.a.title]`, 200],
  ['unhover', `showWhy(false); openLog();`, 300],
  ['logset', `const r=$('lgPct'); r.value=60; r.dispatchEvent(new Event('input')); $('lgRemark').value='Pipeline test on staging';`, 300],
  ['shot:05-log-view', '', 200],
  ['logsave', `$('logForm').requestSubmit(); return [act(cur.first.a.id)?.pct, D.log.length]`, 500],
  ['shot:06-card-after-log', '', 200],
];
