const M = (f) => f;
module.exports = [
  ['hook', null, 100, M(({ wlw }) => { wlw.webContents.session.on('will-download', (_e, item) => { item.setSavePath((process.env.OUT + '/') + item.getFilename()); item.once('done', (_e2, st) => console.log('DOWNLOAD', st, item.getFilename())); }); })],
  ['tab', `document.querySelector('nav.tabs button[data-tab=projects]').click(); await new Promise(r=>setTimeout(r,400)); const c=[...document.querySelectorAll('.proj-card')]; c[4].scrollIntoView(); return c.length`, 300, 'wl'],
  ['wlshot:a1-project-buttons', '', 200],
  ['dl-sahayak', `const b=[...document.querySelectorAll('[data-action=download-project]')].find(b=>b.closest('.proj-card').querySelector('h3').textContent==='SahayakAI'); b.click(); await new Promise(r=>setTimeout(r,200)); return [b.closest('.proj-card').classList.contains('open')]`, 2000, 'wl'],
  ['dl-all', `document.querySelector('[data-action=download-progress]').click(); return 1`, 2000, 'wl'],
];
