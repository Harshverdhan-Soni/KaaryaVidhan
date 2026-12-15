const tick = `renderCard(); renderTab(true); setWl('ok');`;
module.exports = [
  ['seed', `seedFromReport(); D.flags.welcome=false; save(); await openDrawer('add',{kind:'activity'});`, 900],
  ['type-add', `const f=$('theForm'); f.title.focus(); f.title.value='Half-typed activity'; f.title.dispatchEvent(new Event('input',{bubbles:true})); f.objective.value='objective text'; f.objective.dispatchEvent(new Event('input',{bubbles:true})); ${tick} ${tick} return [$('theForm').title.value, $('theForm').objective.value]`, 300],
  ['blur-add', `document.activeElement.blur(); ${tick} return [$('theForm').title.value, $('theForm').objective.value]`, 300],
  ['shot:95-add-kept', '', 100],
  ['week-inline', `showTab('week'); document.querySelector('[data-act=commit]').click(); await new Promise(r=>setTimeout(r,100)); const f=$('theForm'); f.deliverable.focus(); f.deliverable.value='Typing a deliverable'; f.deliverable.dispatchEvent(new Event('input',{bubbles:true})); ${tick} document.activeElement.blur(); ${tick} return $('theForm') && $('theForm').deliverable.value`, 300],
  ['click-done-while-dirty', `const b=document.querySelector('[data-act=c-res]'); b && b.click(); await new Promise(r=>setTimeout(r,100)); return [weekCommitments(thisWeek()).filter(c=>c.status==='done').length, !!$('theForm')]`, 300],
  ['settings', `showTab('settings'); const i=document.querySelector('[data-set=member]'); i.focus(); i.value='Harshverdhan S'; i.dispatchEvent(new Event('input',{bubbles:true})); ${tick} return document.querySelector('[data-set=member]').value`, 300],
  ['report', `showTab('report'); const i=$('rProj'); i.focus(); i.value='Typed projects line'; i.dispatchEvent(new Event('input',{bubbles:true})); ${tick} i.blur(); ${tick} return $('rProj').value`, 300],
  ['normal-refresh', `showTab('week'); const before=document.querySelectorAll('.crow').length; addCommitment({text:'Background item'}); ${tick} return [before, document.querySelectorAll('.crow').length]`, 300],
];
