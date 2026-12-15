process.env.PULSE_BACKEND = process.env.PULSE_BACKEND || 'wl';   // these tests use the Work Log (mock Firestore) path
// Sync harness: one mock Firebase (Identity Toolkit + Secure Token + Firestore REST) shared by Project Pulse (real main.js)
// and the real Work Log page (with a tiny Firebase SDK stand-in). Steps can run code in Pulse, in the Work Log page, or here.
const { app, BrowserWindow, protocol, screen } = require('electron');
const fs = require('fs'), path = require('path');
app.setPath('userData', process.env.UD); app.setPath('appData', process.env.AD);
const OUT = process.env.OUT;
const { encode, decode } = require(process.env.APPDIR + '/worklog.js');
const MOCK = global.MOCK = { state: null, ut: 0, offline: false, refererBlock: false, bumpOnce: false, refreshFail: false, log: [], seenReferer: null };
const uts = () => new Date(Date.UTC(2026, 0, 1) + MOCK.ut * 1000).toISOString().replace('.000Z', '.123456Z');
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } });
app.whenReady().then(() => {
  const disp = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 }, scaleFactor: 1 };
  screen.getPrimaryDisplay = () => disp; screen.getAllDisplays = () => [disp]; screen.getDisplayMatching = () => disp; screen.getDisplayNearestPoint = () => disp; screen.getCursorScreenPoint = () => ({ x: 9, y: 9 });
  protocol.handle('https', async (req) => {
    const u = new URL(req.url);
    if (u.host === 'www.gstatic.com') return new Response(u.pathname.includes('app-compat') ? fs.readFileSync(path.join(process.env.WLDIR, 'fbshim.js')) : '', { headers: { 'Content-Type': 'text/javascript' } });
    if (u.host === 'mock.local') {   // the Work Log page's SDK stand-in
      if (u.pathname === '/doc') return J({ state: MOCK.state, updateTime: uts() });
      if (u.pathname === '/set') { const b = JSON.parse(await req.text()); MOCK.state = b.state; MOCK.ut++; MOCK.log.push('page-set'); return J({ ok: 1 }); }
    }
    if (u.host === 'generativelanguage.googleapis.com') {
      const H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: H });
      MOCK.gemini = MOCK.gemini || { calls: [] };
      const key = req.headers.get('x-goog-api-key');
      if (key !== 'AIzaGOODKEY') return new Response(JSON.stringify({ error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT' } }), { status: 400, headers: Object.assign({ 'Content-Type': 'application/json' }, H) });
      if (u.pathname === '/v1beta/models') return new Response(JSON.stringify({ models: [
        { name: 'models/gemini-3.6-flash', displayName: 'Gemini 3.6 Flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3.8-flash', displayName: 'Gemini 3.8 Flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3.5-flash-lite', displayName: 'Gemini 3.5 Flash-Lite', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3.9-flash-preview', displayName: 'Gemini 3.9 Flash Preview', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3.8-flash-image', displayName: 'Image', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-embedding-001', displayName: 'Embedding', supportedGenerationMethods: ['embedContent'] },
      ] }), { headers: Object.assign({ 'Content-Type': 'application/json' }, H) });
      const body = JSON.parse(await req.text());
      MOCK.gemini.calls.push({ path: u.pathname, prompt: body.contents[0].parts[0].text, cfg: body.generationConfig });
      const out = MOCK.geminiReply || { sections: [{ heading: 'AI Application Development and Integration', subsections: [{ heading: 'KaaryaVidhan', points: [{ label: 'AI-enabled task management – 90%', text: 'Worked on task assignment <b>flow</b>. The next step is role configuration.' }] }] }, { heading: 'HMIS Operations and Integration', points: [{ label: 'HMIS Sikkim', text: 'Attended review meeting.' }] }],
        key_achievements: [{ label: 'KaaryaVidhan', text: 'Task assignment flow ready.' }], priorities: [{ label: 'KaaryaVidhan – Roles', text: 'Configure roles.', target: '9 December 2026' }], overall_summary: 'The week focused on KaaryaVidhan.', overall_status: 'On Track' };
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '```json\n' + JSON.stringify(out) + '\n```' }] }, finishReason: 'STOP' }] }), { headers: Object.assign({ 'Content-Type': 'application/json' }, H) });
    }
    if (MOCK.offline) throw new Error('net::ERR_INTERNET_DISCONNECTED');
    MOCK.seenReferer = req.headers.get('referer');
    if (MOCK.refererBlock && !MOCK.seenReferer) return J({ error: { code: 403, message: 'Requests from referer <empty> are blocked.', status: 'PERMISSION_DENIED' } }, 403);
    if (u.host === 'identitytoolkit.googleapis.com') {
      const b = JSON.parse(await req.text());
      if (b.email === 'harshverdhans@cdac.in' && b.password === 'test-pass') return J({ idToken: 'ID-' + Date.now(), refreshToken: 'RT-secret', localId: 'UID1', email: b.email, expiresIn: '3600' });
      return J({ error: { code: 400, message: 'INVALID_LOGIN_CREDENTIALS' } }, 400);
    }
    if (u.host === 'securetoken.googleapis.com') {
      if (MOCK.refreshFail) return J({ error: { code: 400, message: 'TOKEN_EXPIRED' } }, 400);
      return J({ id_token: 'ID2-' + Date.now(), refresh_token: 'RT-secret', user_id: 'UID1', expires_in: '3600' });
    }
    if (u.host === 'firestore.googleapis.com') {
      if (MOCK.revoked || !(req.headers.get('authorization') || '').startsWith('Bearer ID')) return J({ error: { code: 401, status: 'UNAUTHENTICATED', message: 'no auth' } }, 401);
      if (req.method === 'GET') {
        if (!u.pathname.endsWith('/trackers/UID1')) return J({ error: { code: 403, status: 'PERMISSION_DENIED', message: 'denied' } }, 403);
        if (!MOCK.state) return J({ error: { code: 404, status: 'NOT_FOUND', message: 'not found' } }, 404);
        MOCK.log.push('rest-get');
        return J({ name: 'x', fields: { state: encode(MOCK.state), updatedAt: { timestampValue: uts() } }, updateTime: uts() });
      }
      if (u.pathname.endsWith(':commit')) {
        const b = JSON.parse(await req.text()), w = b.writes[0];
        if (MOCK.bumpOnce) { MOCK.bumpOnce = false; MOCK.ut++; MOCK.log.push('bumped'); }
        if (w.currentDocument.updateTime !== uts()) { MOCK.log.push('conflict'); return J({ error: { code: 400, status: 'FAILED_PRECONDITION', message: 'stale' } }, 400); }
        MOCK.state = decode({ mapValue: { fields: { state: w.update.fields.state } } }).state; MOCK.ut++; MOCK.log.push('rest-commit');
        return J({ writeResults: [{ updateTime: uts() }], commitTime: uts() });
      }
    }
    return J({ error: { message: 'unexpected ' + req.url } }, 500);
  });
});
require(process.env.APPDIR + '/main.js');
const steps = require(process.env.STEPS);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
app.whenReady().then(async () => {
  let pulse; for (let i = 0; i < 50 && !pulse; i++) { await sleep(100); pulse = BrowserWindow.getAllWindows()[0]; }
  console.log('pulse up'); const wlw = new BrowserWindow({ x: 0, y: 0, width: 1280, height: 900, show: true, frame: false }); console.log('wl win');
  for (const w of [pulse, wlw]) w.webContents.on('console-message', (_e, lvl, msg, line, src) => { if (lvl >= 2 && !/Autofill|Electron Security/.test(msg)) console.log('CONSOLE', w === wlw ? 'WL' : 'PULSE', msg, (src || '').split('/').pop() + ':' + line); });
  await wlw.loadFile(path.join(process.env.WLDIR, 'index.html')); console.log('wl loaded');
  await sleep(2500);
  for (const [name, js, wait, where] of steps) {
    try {
      let r;
      if (typeof where === 'function') r = await where({ MOCK, pulse, wlw });
      else if (js) r = await (where === 'wl' ? wlw : pulse).webContents.executeJavaScript(`(async()=>{${js}})()`);
      if (r !== undefined) console.log(name, '→', JSON.stringify(r));
    } catch (e) { console.log('STEP ERR', name, e.message); }
    await sleep(wait || 500);
    if (name.startsWith('shot:') || name.startsWith('wlshot:')) {
      const w = name.startsWith('wlshot:') ? wlw : pulse;
      const img = await w.webContents.capturePage();
      fs.writeFileSync(path.join(OUT, name.split(':')[1] + '.png'), img.toPNG());
    }
  }
  app.quit();
});
