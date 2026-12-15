const M = (f) => f;
module.exports = [
  ['hook', null, 100, M(({ wlw }) => { wlw.webContents.session.on('will-download', (_e, item) => { item.setSavePath((process.env.OUT + '/') + item.getFilename()); item.once('done', (_e2, st) => console.log('DOWNLOAD', st, item.getFilename())); }); })],
  ['tab', `document.querySelector('nav.tabs button[data-tab=projects]').click(); await new Promise(r=>setTimeout(r,400)); return [document.getElementById('dl-from').value, document.getElementById('dl-to').value, document.getElementById('dl-proj').options.length]`, 300, 'wl'],
  ['wlshot:a0-projects-download', '', 200],
  ['click-all', `document.querySelector('[data-action=download-progress]').click(); return 'clicked'`, 2000, 'wl'],
  ['one-project', `const s=document.getElementById('dl-proj'); s.value=s.options[2].value; document.getElementById('dl-from').value='2026-08-01'; document.getElementById('dl-to').value='2026-09-30'; document.querySelector('[data-action=download-progress]').click(); return s.options[2].text`, 2000, 'wl'],
];
module.exports.push(['archived', `const s=document.getElementById('dl-proj'); s.value=''; document.getElementById('dl-from').value='2026-08-01'; document.getElementById('dl-to').value='2026-12-02'; document.getElementById('dl-arch').checked=true; document.querySelector('[data-action=download-progress]').click(); return 'with archived'`, 2000, 'wl']);
