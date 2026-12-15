module.exports = [
  ['seed', `document.querySelector('[data-act=seed]').click(); await new Promise(r=>setTimeout(r,300)); await closeDrawer(); W.setSize(720);`, 1200],
  ['shot:40-size-s', `return [innerWidth, innerHeight]`, 200],
  ['openS', `await openDrawer('week');`, 900],
  ['shot:41-size-s-drawer', `return [innerWidth, innerHeight]`, 200],
  ['closeS', `await closeDrawer(); openLog();`, 900],
  ['shot:42-size-s-log', '', 200],
  ['esc', `setView('now'); renderCard(); W.setSize(1200);`, 1000],
  ['shot:43-size-l', `return [innerWidth, innerHeight]`, 200],
];
