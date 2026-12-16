// The Work Log page's "Export for KaaryaVidhan" button: writes one file with the whole state (runner3, mock Firebase).
// The page's seed data is used as is; the file lands in the test's out folder.
const M = (f) => f;
module.exports = [
  ['hook', null, 100, M(({ wlw }) => { wlw.webContents.session.on('will-download', (_e, item) => { item.setSavePath((process.env.OUT + '/') + item.getFilename()); item.once('done', (_e2, st) => console.log('DOWNLOAD', st, item.getFilename())); }); })],
  ['state', `return [STATE.projects.length, STATE.dailyLogs.length, Object.keys(STATE.weekData).length, !!document.getElementById('kv-export-btn')]`, 300, 'wl'],
  ['wlshot:x1-header', '', 200],
  ['export', `document.getElementById('kv-export-btn').click(); return 'clicked'`, 2500, 'wl'],
];
