// Test harness: runs the real main.js headless, drives the renderer, captures screenshots.
const { app, BrowserWindow, dialog } = require('electron');
const fs = require('fs'), path = require('path');
app.setPath('userData', process.env.UD);
const OUT = process.env.OUT;
dialog.showSaveDialog = async (_w, o) => ({ canceled: false, filePath: path.join(OUT, path.basename(o.defaultPath)) });
const { screen } = require('electron');
app.whenReady().then(() => {   // headless has no real screen: fake a 1920x1080 monitor (registered before main.js's own ready handler)
  const disp = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 }, scaleFactor: 1 };
  screen.getPrimaryDisplay = () => disp; screen.getAllDisplays = () => [disp]; screen.getDisplayMatching = () => disp;
  screen.getDisplayNearestPoint = () => disp; screen.getCursorScreenPoint = () => ({ x: 100, y: 100 });
});
require(process.env.APPDIR + '/main.js');
const steps = require(process.env.STEPS);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
app.whenReady().then(async () => {
  let win; for (let i = 0; i < 50 && !win; i++) { await sleep(100); win = BrowserWindow.getAllWindows()[0]; }
  win.webContents.on('console-message', (_e, lvl, msg, line, src) => { if (lvl >= 2) console.log('CONSOLE', lvl, msg, src + ':' + line); });
  await sleep(1500);
  for (const [name, js, wait] of steps) {
    try { if (js) { const r = await win.webContents.executeJavaScript(`(async()=>{${js}})()`); if (r !== undefined) console.log(name, '→', JSON.stringify(r)); } } catch (e) { console.log('STEP ERR', name, e.message); }
    await sleep(wait || 500);
    if (name.startsWith('shot:')) {
      const img = await win.webContents.capturePage();
      fs.writeFileSync(path.join(OUT, name.slice(5) + '.png'), img.toPNG());
      console.log('shot', name, JSON.stringify(win.getBounds()));
    }
  }
  app.quit();
});
