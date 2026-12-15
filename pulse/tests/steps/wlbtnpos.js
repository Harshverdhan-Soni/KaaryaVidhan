const W = (ms) => `await new Promise(r=>setTimeout(r,${ms}));`;
module.exports = [
  ['g', `document.querySelector('nav.tabs button[data-tab=generate]').click(); ${W(500)} const p=document.querySelector('details.wwr-prev'), b=document.querySelector('[data-action=wwr-docx]'); b.scrollIntoView({block:'center'}); return !!(p.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)`, 300, 'wl'], ['wlshot:btnpos', '', 200],
];
