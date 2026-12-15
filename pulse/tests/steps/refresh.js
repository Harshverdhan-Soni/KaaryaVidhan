const M=(f)=>f; const W=(ms)=>`await new Promise(r=>setTimeout(r,${ms}));`;
const s3=require('fs').readFileSync(__dirname+'/sync3.js','utf8').split('\n')[3];
module.exports = eval('['+s3+`
  ['btn', \`${W(2000)} return [!$('tSync').hidden]\`, 200],
  ['web-change', null, 100, M(({ MOCK }) => { const a=MOCK.state.projects[0].activities[0]; a.name='Renamed on web'; MOCK.ut++; return MOCK.ut; })],
  ['click', \`const t0=Date.now(); $('tSync').click(); ${W(1500)} return [D.activities.some(a=>a.title==='Renamed on web'), document.querySelector('.toast') && document.querySelector('.toast').innerText]\`, 200],
  ['again', \`$('tSync').click(); ${W(1500)} return document.querySelector('.toast') && document.querySelector('.toast').innerText\`, 200],
]`);
