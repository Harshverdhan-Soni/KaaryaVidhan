// Dock test harness: real main.js, mocked screens (mutable), fake Now-Next config, renderer + main-side steps, window screenshots.
const { app, BrowserWindow, dialog, screen } = require('electron');
const fs = require('fs'), path = require('path');
app.setPath('userData', process.env.UD);
app.setPath('appData', process.env.AD);
const OUT = process.env.OUT;
dialog.showSaveDialog = async (_w, o) => ({ canceled: false, filePath: path.join(OUT, path.basename(o.defaultPath)) });
const M = global.__mock = {
  displays: [{ id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 }, scaleFactor: 1 }],
  cursor: { x: 100, y: 100 },
};
const inside = (p, d) => p.x >= d.bounds.x && p.x < d.bounds.x + d.bounds.width && p.y >= d.bounds.y && p.y < d.bounds.y + d.bounds.height;
const nearest = (p) => M.displays.find((d) => inside(p, d)) || M.displays[0];
app.whenReady().then(() => {
  screen.getPrimaryDisplay = () => M.displays[0]; screen.getAllDisplays = () => M.displays.slice();
  screen.getDisplayMatching = (b) => nearest({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
  screen.getDisplayNearestPoint = (p) => nearest(p); screen.getCursorScreenPoint = () => ({ ...M.cursor });
});
require(process.env.APPDIR + '/main.js');
const steps = require(process.env.STEPS);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wins = () => BrowserWindow.getAllWindows();
global.__card = () => wins().find((w) => w.getBounds().width > 100);
global.__icon = () => wins().find((w) => w.getBounds().width === 64);
app.whenReady().then(async () => {
  let win; for (let i = 0; i < 50 && !win; i++) { await sleep(100); win = global.__card(); }
  win.webContents.on('console-message', (_e, lvl, msg, line, src) => { if (lvl >= 2) console.log('CONSOLE', lvl, msg, src + ':' + line); });
  await sleep(1500);
  for (const [name, js, wait, mainFn] of steps) {
    try {
      if (mainFn) { const r = await mainFn({ M, screen, card: global.__card(), icon: global.__icon(), cfg: () => JSON.parse(fs.readFileSync(path.join(process.env.UD, 'config.json'), 'utf8')) }); if (r !== undefined) console.log(name, 'main→', JSON.stringify(r)); }
      if (js) { const r = await win.webContents.executeJavaScript(`(async()=>{${js}})()`); if (r !== undefined) console.log(name, '→', JSON.stringify(r)); }
    } catch (e) { console.log('STEP ERR', name, e.message); }
    await sleep(wait || 500);
    if (name.startsWith('shot:') || name.startsWith('icon:')) {
      const w = name.startsWith('icon:') ? global.__icon() : win;
      if (!w) { console.log('no window for', name); continue; }
      const img = await w.webContents.capturePage();
      fs.writeFileSync(path.join(OUT, name.slice(5) + '.png'), img.toPNG());
    }
  }
  app.quit();
});
