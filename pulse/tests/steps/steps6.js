module.exports = [
  ['seed', `document.querySelector('[data-act=seed]').click(); await new Promise(r=>setTimeout(r,300)); showTab('report');`, 600],
  ['gen', `document.querySelector('[data-act=r-gen]').click();`, 1500],
  ['res', `return ui.rpt.result`, 100],
];
