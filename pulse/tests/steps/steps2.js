module.exports = [
  ['seed', `document.querySelector('[data-act=seed]').click(); await new Promise(r=>setTimeout(r,500)); await closeDrawer();`, 900],
  ['measure', `const r=(id)=>{const b=document.querySelector(id).getBoundingClientRect();return id+':'+Math.round(b.top)+'-'+Math.round(b.bottom)}; return ['.crystal','.mid','.eyebrow','#name','.foot','.footrow','#ask','#logBtn','.right','#clock','#range','#left'].map(r)`, 200],
  ['shot:03-card-banner', '', 200],
];
