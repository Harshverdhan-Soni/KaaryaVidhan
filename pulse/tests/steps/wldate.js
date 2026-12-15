const M = (f) => f;
module.exports = [
  ['old-date', null, 300, M(({ MOCK }) => { MOCK.state.ui.dailyDate = '2026-11-20'; MOCK.state.ui.currentWeek = '2026-11-16'; MOCK.ut++; })],
  ['reload', null, 3000, M(async ({ wlw }) => { wlw.webContents.reload(); })],
  ['after-login', `document.querySelector('nav.tabs button[data-tab=daily]').click(); await new Promise(r=>setTimeout(r,300)); return document.getElementById('daily-date').value`, 300, 'wl'],
  ['remote-change', null, 2000, M(({ MOCK }) => { const p = MOCK.state.projects[0]; MOCK.state.dailyLogs.push({ id: 'log_x1', date: '2026-12-02', projectId: p.id, activityId: p.activities[0].id, pct: 30, status: 'In Progress', hours: 0, note: 'remote change', starAchievement: false }); MOCK.state.ui.dailyDate = '2026-10-01'; MOCK.ut++; })],
  ['after-remote', `return [document.getElementById('daily-date').value, document.body.innerText.includes('remote change')]`, 100, 'wl'],
];
