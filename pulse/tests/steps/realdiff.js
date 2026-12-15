const fs=require('fs');
const data=fs.readFileSync((process.env.PULSE_DATA || require('path').join(process.env.APPDATA||'', 'Project Pulse', 'pulse-data.json')),'utf8');
module.exports=[
 ['load', `const x=${JSON.stringify(data)}; Object.keys(D).forEach(k=>delete D[k]); Object.assign(D, JSON.parse(x)); WLS.connected=true; WLS.uid=D.wl.uid; return [D.activities.length, D.wl.queue.length]`, 300],
 ['diff', `try { wlFlush = async()=>{}; wlScheduleFlush=()=>{}; wlDiff(); } catch(e) { return 'THROW: '+e.message+' | '+(e.stack||'').split('\\n').slice(0,4).join(' / '); } const q=D.wl.queue; const c={}; q.forEach(o=>c[o.t]=(c[o.t]||0)+1); return {on: wlOn(), c, plan: D.wl.shadow.plan, ex: q.filter(o=>o.t==='editActivity').slice(0,2)}`, 200],
];
