const M = (f) => f;
const pulseWrite = (note) => M(({ MOCK }) => { const p = MOCK.state.projects[0], a = p.activities[0]; MOCK.state.dailyLogs.push({ id: 'log_' + Math.random().toString(36).slice(2, 8), date: '2026-12-02', projectId: p.id, activityId: a.id, pct: 40, status: 'In Progress', hours: 0, note, starAchievement: false }); MOCK.ut++; });
module.exports = [
  // 1. half-typed "Log an entry" note while a change arrives from Pulse
  ['type-note', `document.querySelector('nav.tabs button[data-tab=daily]').click(); await new Promise(r=>setTimeout(r,300)); const t=document.getElementById('log-note'); t.focus(); t.value='I am typing a daily note'; t.dispatchEvent(new Event('input',{bubbles:true})); return 'typed'`, 300, 'wl'],
  ['pulse-1', null, 1500, pulseWrite('From Pulse #1')],
  ['note-while-focused', `return [document.getElementById('log-note').value, document.body.innerText.includes('From Pulse #1')]`, 100, 'wl'],
  ['blur', `document.activeElement.blur(); await new Promise(r=>setTimeout(r,2500)); return [document.getElementById('log-note').value, document.body.innerText.includes('From Pulse #1')]`, 100, 'wl'],
  // 2. typing in a Weekly Wrap-up field (saved as you type) while Pulse writes → both survive
  ['wrap', `document.querySelector('nav.tabs button[data-tab=weekly]').click(); await new Promise(r=>setTimeout(r,400)); const f=document.querySelector('#panel-weekly textarea[data-summary]'); f.focus(); f.value='Summary typed in Work Log'; f.dispatchEvent(new Event('input',{bubbles:true})); return f.getAttribute('data-field')||f.id||'textarea'`, 200, 'wl'],
  ['pulse-2', null, 1200, pulseWrite('From Pulse #2')],
  ['more-typing', `const f=document.activeElement; f.value += ' and more'; f.dispatchEvent(new Event('input',{bubbles:true})); return [f.value]`, 2000, 'wl'],
  ['state-2', null, 100, M(({ MOCK }) => ({ pulse2: MOCK.state.dailyLogs.some((l) => l.note === 'From Pulse #2'), typed: JSON.stringify(MOCK.state.weekData).includes('Summary typed in Work Log and more') }))],
  ['still-focused', `return [document.activeElement && document.activeElement.value]`, 100, 'wl'],
];
module.exports.push(
  ['blur-wrap', `document.activeElement.dispatchEvent(new Event('change',{bubbles:true})); document.activeElement.blur(); await new Promise(r=>setTimeout(r,3000)); return [document.querySelector('#panel-weekly textarea[data-summary]').value]`, 200, 'wl'],
  ['state-3', null, 100, ({ MOCK }) => ({ pulse1: MOCK.state.dailyLogs.some((l) => l.note === 'From Pulse #1'), pulse2: MOCK.state.dailyLogs.some((l) => l.note === 'From Pulse #2'), typed: JSON.stringify(MOCK.state.weekData).includes('Summary typed in Work Log and more') })],
);
