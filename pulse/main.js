const { app, BrowserWindow, ipcMain, screen, shell, globalShortcut, powerMonitor, dialog, Notification, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { createStore } = require('./store');
const { buildDocx } = require('./report');
const { createWorklog } = require('./worklog');
const { createKaarya } = require('./kaarya');

const RATIO = 15 / 2;            // same 15:2 card as Now-Next
const DRAWER = 4.2;              // the dashboard below the card is 4.2 x the card's height
const TAB = 16;                  // the slide tab under the card (px)
const cardH = (w) => Math.round(w / RATIO);
const compactH = (w) => cardH(w) + TAB;
const fullH = (w) => cardH(w) + Math.round(cardH(w) * DRAWER) + TAB;
function lockRatio() { const w = win.getBounds().width; win.setAspectRatio(w / compactH(w)); }
const APP_ID = 'in.harshverdhan.projectpulse';
app.setAppUserModelId(APP_ID);   // lets Windows show the widget's notifications
const DEFAULT_W = 960;

let win = null;
let cfg = { onTop: true, openAtLogin: true, bounds: null, opacity: 0.86 };
let store = null;

const file = (n) => path.join(app.getPath('userData'), n);
function loadJSON(n, fallback) { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch { return fallback; } }
function saveJSON(n, v) { try { fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.writeFileSync(file(n), JSON.stringify(v)); } catch {} }
const publicCfg = () => ({ onTop: cfg.onTop, openAtLogin: cfg.openAtLogin, opacity: cfg.opacity, dataFile: store ? store.file : '', version: require('./package.json').version,
  dock: cfg.dock ? cfg.dock.corner : null, dockAutoTuck: cfg.dockAutoTuck !== false, nnCorner: nowNextDock().corner });

// ---------- Keep the widget on a screen that exists ----------
function isOnScreen(b) {
  return screen.getAllDisplays().some(({ workArea: a }) => {
    const w = Math.min(b.x + b.width, a.x + a.width) - Math.max(b.x, a.x);
    const h = Math.min(b.y + b.height, a.y + a.height) - Math.max(b.y, a.y);
    return w >= Math.min(160, b.width / 3) && h >= Math.min(40, b.height / 2);
  });
}
function homeSpot(display, size) {
  const a = (display || screen.getPrimaryDisplay()).workArea;
  const width = Math.min(size.width, a.width - 16), height = compactH(width);
  return { x: a.x + a.width - width - 24, y: a.y + 24 + 150, width, height };   // a little below Now-Next's spot
}
// ---------- Dashboard panel (window grows downwards) ----------
let expanded = false, shiftedFromY = null, ignoreMoveUntil = 0;
function setBoundsQuiet(b) {
  ignoreMoveUntil = Date.now() + 700;
  win.setResizable(true); win.setBounds(b); win.setResizable(false);
}
function glideY(toY, ms = 220) {
  return new Promise((done) => {
    const from = win.getBounds().y, t0 = Date.now();
    if (from === toY) return done();
    const step = () => {
      if (!win || win.isDestroyed()) return done();
      const k = Math.min(1, (Date.now() - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      setBoundsQuiet({ ...win.getBounds(), y: Math.round(from + (toY - from) * e) });
      if (k < 1) setTimeout(step, 15); else done();
    };
    step();
  });
}
// Opening: the (transparent) window grows first, then the page slides the panel down.
// Closing: the page slides the panel up first, then the window shrinks. So nothing jumps.
let busy = Promise.resolve();
function setExpanded(on) { busy = busy.then(() => doExpand(on)).catch(() => expanded); return busy; }
async function doExpand(on) {
  if (!win || win.isDestroyed()) return expanded;
  const b = win.getBounds(), a = screen.getDisplayMatching(b).workArea;
  if (on && !expanded) {
    win.setAspectRatio(0);
    const h = Math.min(fullH(b.width), a.height);
    setBoundsQuiet({ ...b, height: h });
    if (b.y + h > a.y + a.height) { shiftedFromY = b.y; await glideY(Math.max(a.y, a.y + a.height - h)); }   // not enough room below: lift it
    expanded = true;
  } else if (!on && expanded) {
    setBoundsQuiet({ ...b, height: compactH(b.width) });
    lockRatio();
    if (shiftedFromY !== null) await glideY(shiftedFromY);
    expanded = false; shiftedFromY = null;
  }
  if (win && !win.isDestroyed()) win.webContents.send('expanded', expanded);
  return expanded;
}
function placeWindow(display) {
  if (!win || win.isDestroyed()) return;
  const spot = homeSpot(display, win.getBounds());
  if (expanded) { spot.height = Math.min(fullH(spot.width), (display || screen.getPrimaryDisplay()).workArea.height); shiftedFromY = null; }
  setBoundsQuiet(spot);
}
function rescueIfLost() {
  if (!win || win.isDestroyed()) return;
  if (docked()) return placeDock();
  if (!isOnScreen(win.getBounds())) placeWindow(screen.getPrimaryDisplay());
}
function summon() {
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  if (docked()) { dockSetOpen(true); return; }
  const here = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const b = win.getBounds();
  const onHere = screen.getDisplayMatching(b).id === here.id && isOnScreen(b);
  if (!onHere) placeWindow(here);
  win.show(); win.focus();
}

function createWindow() {
  const wa = screen.getPrimaryDisplay().workArea;
  let b = cfg.bounds || homeSpot(screen.getPrimaryDisplay(), { width: Math.min(DEFAULT_W, wa.width - 48) });
  b = { ...b, height: compactH(b.width) };
  if (!isOnScreen(b)) b = homeSpot(screen.getPrimaryDisplay(), b);
  if (docked()) { b = { ...b, ...cardSpot() }; dockOpen = cfg.dockAutoTuck === false; }   // pinned: start with the card showing
  win = new BrowserWindow({
    ...b, show: !docked() || dockOpen,
    frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false,
    resizable: false, maximizable: false, fullscreenable: false,
    minWidth: 450, minHeight: 60, alwaysOnTop: cfg.onTop, skipTaskbar: false,
    title: 'Project Pulse', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  lockRatio();
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  let t;
  const remember = () => {
    if (Date.now() > ignoreMoveUntil) shiftedFromY = null;          // the user dragged it: keep their spot
    if (docked() && dockOpen && Date.now() > ignoreMoveUntil && win.isVisible()) floatHere();   // dragged the card away from its corner: undock right there
    clearTimeout(t); t = setTimeout(() => {
      if (win.isDestroyed()) return;
      const b = win.getBounds();
      if (docked()) { cfg.bounds = { ...(cfg.bounds || b), width: b.width, height: compactH(b.width) }; saveJSON('config.json', cfg); return; }   // docked: keep the free-floating spot
      cfg.bounds = expanded ? { ...b, height: compactH(b.width), y: shiftedFromY !== null ? shiftedFromY : b.y } : b;
      saveJSON('config.json', cfg);
    }, 400);
  };
  win.on('move', remember); win.on('resize', remember);
  win.webContents.on('did-finish-load', () => { if (docked()) sendDock(dockOpen ? 'reveal' : 'tuck-now'); });
  // docked: clicking anywhere else tucks the card back into its corner (unless pinned, or a save/open dialog is up)
  win.on('blur', () => {
    if (!docked() || !dockOpen || cfg.dockAutoTuck === false || modal) return;
    setTimeout(() => {
      const f = BrowserWindow.getFocusedWindow();
      if (!dockOpen || modal || f === win || (iconWin && f === iconWin)) return;    // clicking the icon toggles by itself
      dockSetOpen(false);
    }, 250);
  });
  if (docked()) createIconWin();
}

// =====================================================================
// CORNER DOCK (from Now-Next v3.4): the widget folds into a small glowing icon stuck to a screen corner.
// Clicking the icon slides the card out beside it; clicking again (or clicking elsewhere) tucks it away.
// Drag the icon to any corner of any screen; right-click it for options.
// Project Pulse keeps out of Now-Next's way: 'auto' never picks Now-Next's corner, and if you choose the
// same corner anyway, the Pulse icon stacks just below (or above) Now-Next's icon.
// =====================================================================
const ICON = 64, DOCK_M = 8, DOCK_GAP = 6;
const CORNERS = { tl: 'Top left', tr: 'Top right', bl: 'Bottom left', br: 'Bottom right' };
let iconWin = null, dockOpen = false, dockQ = Promise.resolve(), lastDockStatus = null, tuckedResolve = null, dragT = null, modal = 0;
const docked = () => !!(cfg.dock && CORNERS[cfg.dock.corner]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Now-Next's own dock setting (its config file sits next to ours in %APPDATA%)
function nowNextDock() {
  try {
    const c = JSON.parse(fs.readFileSync(path.join(app.getPath('appData'), 'Now Next Widget', 'config.json'), 'utf8'));
    if (c.dock && CORNERS[c.dock.corner]) return { corner: c.dock.corner, display: c.dock.display, docked: true };
  } catch {}
  return { corner: 'tr', display: null, docked: false };     // Now-Next's free-floating home is the top-right corner
}
function dockDisplay() {
  if (iconWin && !iconWin.isDestroyed() && !dragT) {
    const b = iconWin.getBounds();
    const d = screen.getAllDisplays().find((x) => x.id === (cfg.dock && cfg.dock.display));
    if (d) return d;
    if (isOnScreen(b)) return screen.getDisplayMatching(b);
  }
  return screen.getAllDisplays().find((d) => d.id === (cfg.dock && cfg.dock.display)) || screen.getPrimaryDisplay();
}
function iconSpot(corner, display) {
  const a = display.workArea, r = corner[1] === 'r', btm = corner[0] === 'b';
  let y = btm ? a.y + a.height - ICON - DOCK_M : a.y + DOCK_M;
  const nn = nowNextDock();
  if (nn.docked && nn.corner === corner && (nn.display == null || nn.display === display.id)) y += (btm ? -1 : 1) * (ICON + DOCK_GAP);   // stack beside Now-Next's icon
  return { x: r ? a.x + a.width - ICON - DOCK_M : a.x + DOCK_M, y, width: ICON, height: ICON };
}
// the card sits right beside the icon, its top (or bottom) edge level with the icon's
function cardSpot() {
  const d = dockDisplay(), a = d.workArea, c = cfg.dock.corner, i = iconSpot(c, d);
  const width = Math.max(450, Math.min((cfg.bounds && cfg.bounds.width) || DEFAULT_W, a.width - ICON - DOCK_M * 2 - DOCK_GAP));
  const height = compactH(width);
  const x = c[1] === 'r' ? i.x - DOCK_GAP - width : i.x + ICON + DOCK_GAP;
  const y = c[0] === 'b' ? i.y + ICON - height : i.y;
  return { x, y: Math.max(a.y, Math.min(y, a.y + a.height - height)), width, height };
}
function sendIcon() {
  if (iconWin && !iconWin.isDestroyed()) iconWin.webContents.send('dock-status', { ...(lastDockStatus || {}), open: dockOpen, corner: cfg.dock && cfg.dock.corner, pinned: cfg.dockAutoTuck === false });
}
function sendDock(phase) { if (win && !win.isDestroyed()) win.webContents.send('dock', { phase, corner: cfg.dock ? cfg.dock.corner : null }); }
function sendCfg() { if (win && !win.isDestroyed()) win.webContents.send('config', publicCfg()); }
function createIconWin() {
  if (iconWin && !iconWin.isDestroyed()) return;
  iconWin = new BrowserWindow({
    ...iconSpot(cfg.dock.corner, dockDisplay()),
    frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false, resizable: false, maximizable: false,
    minimizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, title: 'Project Pulse',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  iconWin.setAlwaysOnTop(true, 'floating');
  iconWin.loadFile(path.join(__dirname, 'renderer', 'dock.html'));
  iconWin.webContents.on('did-finish-load', sendIcon);
  iconWin.on('closed', () => { iconWin = null; });
}
function glideIcon(to, ms = 200) {
  if (!iconWin || iconWin.isDestroyed()) return;
  const f = iconWin.getBounds(), t0 = Date.now();
  const step = () => {
    if (!iconWin || iconWin.isDestroyed()) return;
    const k = Math.min(1, (Date.now() - t0) / ms), e = 1 - Math.pow(1 - k, 3);
    iconWin.setBounds({ x: Math.round(f.x + (to.x - f.x) * e), y: Math.round(f.y + (to.y - f.y) * e), width: ICON, height: ICON });
    if (k < 1) setTimeout(step, 15);
  };
  step();
}
function dockSetOpen(on) { dockQ = dockQ.then(() => doDockOpen(on)).catch(() => {}); return dockQ; }
async function doDockOpen(on) {
  if (!docked() || !win || win.isDestroyed()) return;
  if (on && !dockOpen) {
    sendDock('prep');                                  // page goes to its tucked look first (no flash)
    await wait(40);
    if (expanded) { expanded = false; shiftedFromY = null; }
    setBoundsQuiet(cardSpot()); lockRatio();
    win.show(); win.focus();
    sendDock('reveal');                                // …then slides out from the icon
    dockOpen = true;
  } else if (!on && dockOpen) {
    const done = new Promise((r) => { tuckedResolve = r; });
    sendDock('tuck');                                  // page closes its panel, then slides into the icon
    await Promise.race([done, wait(1800)]);
    tuckedResolve = null;
    if (expanded) await setExpanded(false);
    win.hide(); dockOpen = false;
  }
  sendIcon();
}
function quickTuck() {                                 // no animation (used when dragging the icon)
  if (!dockOpen) return;
  sendDock('tuck-now');
  if (expanded) { expanded = false; shiftedFromY = null; }
  win.hide(); dockOpen = false; sendIcon();
}
function nearestCorner(b) {
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
  const d = screen.getDisplayNearestPoint({ x: Math.round(cx), y: Math.round(cy) }), a = d.workArea;
  return { corner: (cy < a.y + a.height / 2 ? 't' : 'b') + (cx < a.x + a.width / 2 ? 'l' : 'r'), display: d.id };
}
// 'auto': the nearest corner, but never Now-Next's corner (top ↔ bottom swap)
function autoCorner(where) {
  const nn = nowNextDock();
  if (where.corner === nn.corner && (nn.display == null || nn.display === where.display)) return (where.corner[0] === 't' ? 'b' : 't') + where.corner[1];
  return where.corner;
}
async function enterDock(corner) {
  if (!win || win.isDestroyed()) return;
  if (expanded) { win.webContents.send('expanded', false); await setExpanded(false); }
  const where = nearestCorner(win.getBounds());
  cfg.dock = { corner: corner || autoCorner(where), display: where.display };
  saveJSON('config.json', cfg);
  createIconWin();
  dockOpen = true;                                     // the card is showing now: tuck it into the icon
  sendCfg();
  await dockSetOpen(false);
}
async function leaveDock() {
  if (!docked()) return;
  if (dockOpen) await dockSetOpen(false);
  cfg.dock = null; saveJSON('config.json', cfg);
  if (iconWin && !iconWin.isDestroyed()) iconWin.close();
  let b = { ...(cfg.bounds || {}), height: compactH((cfg.bounds && cfg.bounds.width) || DEFAULT_W) };
  if (!b.width || !isOnScreen(b)) b = homeSpot(screen.getPrimaryDisplay(), { width: b.width || DEFAULT_W });
  sendDock('off');
  setBoundsQuiet(b); lockRatio();
  win.show(); win.focus();
  sendCfg();
}
// The user dragged the card away from its corner: it becomes the normal free-floating widget where they drop it
function floatHere() {
  cfg.dock = null; dockOpen = false; saveJSON('config.json', cfg);
  if (iconWin && !iconWin.isDestroyed()) iconWin.close();
  sendDock('off'); sendCfg();
}
function moveDock(corner, display) {
  cfg.dock = { corner, display: display || dockDisplay().id }; saveJSON('config.json', cfg);
  glideIcon(iconSpot(corner, dockDisplay()));
  if (dockOpen && !expanded) setTimeout(() => { if (dockOpen) { setBoundsQuiet(cardSpot()); lockRatio(); sendDock('reveal'); } }, 220);
  sendIcon(); sendCfg();
}
function placeDock() {                                 // screens changed: keep the icon in its corner on a screen that exists
  if (!docked()) return;
  createIconWin();
  const d = dockDisplay();
  if (cfg.dock.display !== d.id) { cfg.dock.display = d.id; saveJSON('config.json', cfg); }
  iconWin.setBounds(iconSpot(cfg.dock.corner, d));
  if (dockOpen && !expanded) { setBoundsQuiet(cardSpot()); lockRatio(); }
}
ipcMain.on('dock-toggle', () => dockSetOpen(!dockOpen));
ipcMain.on('dock-tucked', () => { if (tuckedResolve) tuckedResolve(); });
ipcMain.handle('dock-set', async (_e, corner) => {
  if (!corner) await leaveDock();
  else if (!docked()) await enterDock(corner === 'auto' ? null : corner);
  else moveDock(corner);
  return publicCfg();
});
ipcMain.on('dock-status', (_e, s) => { lastDockStatus = s; sendIcon(); });
ipcMain.on('dock-drag', (_e, on) => {
  if (!iconWin || iconWin.isDestroyed()) return;
  clearInterval(dragT); dragT = null;
  if (on) {
    quickTuck();
    const c = screen.getCursorScreenPoint(), b = iconWin.getBounds(), off = { x: c.x - b.x, y: c.y - b.y };
    dragT = setInterval(() => {
      if (!iconWin || iconWin.isDestroyed()) return clearInterval(dragT);
      const p = screen.getCursorScreenPoint(); iconWin.setBounds({ x: p.x - off.x, y: p.y - off.y, width: ICON, height: ICON });
    }, 16);
  } else {
    const w = nearestCorner(iconWin.getBounds());   // let go: snap to the nearest corner of that screen
    moveDock(w.corner, w.display);
  }
});
// open the card (if tucked) and tell the page to show a dashboard tab
async function openTab(tab) { if (docked() && !dockOpen) await dockSetOpen(true); else summon(); if (win && !win.isDestroyed()) win.webContents.send('open-tab', tab); }
ipcMain.on('dock-menu', () => {
  if (!iconWin || iconWin.isDestroyed()) return;
  Menu.buildFromTemplate([
    { label: dockOpen ? 'Tuck away' : 'Show widget', click: () => dockSetOpen(!dockOpen) },
    { label: 'This week', click: () => openTab('week') },
    { label: 'Weekly report…', click: () => openTab('report') },
    { type: 'separator' },
    ...Object.entries(CORNERS).map(([k, label]) => ({ label, type: 'radio', checked: cfg.dock && cfg.dock.corner === k, click: () => moveDock(k) })),
    { type: 'separator' },
    { label: 'Keep on screen (pin — don\'t tuck when I click elsewhere)', type: 'checkbox', checked: cfg.dockAutoTuck === false,
      click: (m) => { cfg.dockAutoTuck = !m.checked; saveJSON('config.json', cfg); sendCfg(); sendIcon(); if (m.checked) dockSetOpen(true); } },
    { label: 'Undock (free-floating widget)', click: () => leaveDock() },
    { type: 'separator' },
    { label: 'Quit Project Pulse', click: () => app.quit() },
  ]).popup({ window: iconWin });
});

// ---------- IPC ----------
ipcMain.handle('get-config', () => publicCfg());
ipcMain.handle('set-config', (_e, patch) => {
  cfg = { ...cfg, ...patch };
  saveJSON('config.json', cfg);
  if ('dockAutoTuck' in patch) sendIcon();
  if ('onTop' in patch) win.setAlwaysOnTop(!!cfg.onTop, 'floating');
  if ('openAtLogin' in patch) app.setLoginItemSettings({ openAtLogin: !!cfg.openAtLogin });
  return publicCfg();
});
ipcMain.handle('data-load', () => store.load());
ipcMain.handle('data-save', (_e, data) => {
  try { store.save(data); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.on('close', () => app.quit());
ipcMain.on('minimize', () => win.minimize());
ipcMain.handle('set-expanded', (_e, on) => setExpanded(!!on));
ipcMain.on('summon', () => summon());
ipcMain.on('attention', () => {
  if (!win || win.isDestroyed()) return;
  if (docked()) { if (iconWin && !iconWin.isDestroyed()) iconWin.webContents.send('dock-alert'); if (!dockOpen) return; }
  if (win.isMinimized()) win.showInactive();
  if (!isOnScreen(win.getBounds())) placeWindow(screen.getPrimaryDisplay());
  win.flashFrame(true); setTimeout(() => { if (!win.isDestroyed()) win.flashFrame(false); }, 8000);
});
ipcMain.on('set-size', async (_e, w) => {
  if (expanded) { win.webContents.send('expanded', false); await setExpanded(false); }
  const width = Math.max(450, Math.min(1800, Number(w) || DEFAULT_W)), height = compactH(width);
  const b = win.getBounds(), wa = screen.getDisplayMatching(b).workArea;
  const x = Math.min(b.x, wa.x + wa.width - width);
  if (docked()) { cfg.bounds = { ...(cfg.bounds || b), width, height }; saveJSON('config.json', cfg); setBoundsQuiet(cardSpot()); lockRatio(); return; }
  win.setResizable(true); win.setBounds({ x: Math.max(wa.x, x), y: b.y, width, height }); win.setResizable(false);
  lockRatio();
});
// Notifications from the main process (shown even while the window is hidden); clicking one brings the widget back
ipcMain.on('notify', (_e, { title, body, tag, urgent }) => {
  try {
    if (!Notification.isSupported()) return;
    const n = new Notification({ title, body, silent: false, urgency: urgent ? 'critical' : 'normal', timeoutType: urgent ? 'never' : 'default' });
    n.on('click', () => { summon(); if (win && !win.isDestroyed()) win.webContents.send('notify-click', tag || null); });
    n.show();
  } catch {}
});

// Weekly Work Report: build the .docx, ask where to save it
ipcMain.handle('export-report', async (_e, { report, fileName, silentPath }) => {
  try {
    const buf = buildDocx(report);
    let target = silentPath;
    if (!target) {
      const dir = cfg.reportDir && fs.existsSync(cfg.reportDir) ? cfg.reportDir : app.getPath('documents');
      modal++; const r = await dialog.showSaveDialog(win, {
        title: 'Save Weekly Work Report', defaultPath: path.join(dir, fileName || 'Weekly Work Report.docx'),
        filters: [{ name: 'Word document', extensions: ['docx'] }],
      });
      setTimeout(() => modal--, 400);
      if (r.canceled || !r.filePath) return { ok: false, canceled: true };
      target = r.filePath;
      cfg.reportDir = path.dirname(target); saveJSON('config.json', cfg);
    }
    fs.writeFileSync(target, buf);
    return { ok: true, path: target };
  } catch (e) { return { ok: false, error: e.code === 'EBUSY' ? 'That file is open in Word. Close it and try again.' : e.message }; }
});
// Excel import: pick a sheet / save the template
ipcMain.handle('sheet-open', async () => {
  try {
    modal++; const r = await dialog.showOpenDialog(win, { title: 'Import activities from Excel', defaultPath: cfg.sheetDir && fs.existsSync(cfg.sheetDir) ? cfg.sheetDir : app.getPath('documents'),
      properties: ['openFile'], filters: [{ name: 'Excel or CSV', extensions: ['xlsx', 'csv', 'xls'] }] });
    setTimeout(() => modal--, 400);
    if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
    const f = r.filePaths[0]; cfg.sheetDir = path.dirname(f); saveJSON('config.json', cfg);
    return { ok: true, name: path.basename(f), data: new Uint8Array(fs.readFileSync(f)) };
  } catch (e) { return { ok: false, error: e.code === 'EBUSY' ? 'That file is open in Excel. Close it and try again.' : e.message }; }
});
ipcMain.handle('sheet-save', async (_e, { bytes, fileName }) => {
  try {
    modal++; const r = await dialog.showSaveDialog(win, { title: 'Save import template', defaultPath: path.join(cfg.sheetDir && fs.existsSync(cfg.sheetDir) ? cfg.sheetDir : app.getPath('documents'), fileName || 'Activities import template.xlsx'),
      filters: [{ name: 'Excel workbook', extensions: ['xlsx'] }] });
    setTimeout(() => modal--, 400);
    if (r.canceled || !r.filePath) return { ok: false, canceled: true };
    fs.writeFileSync(r.filePath, Buffer.from(bytes)); cfg.sheetDir = path.dirname(r.filePath); saveJSON('config.json', cfg);
    shell.showItemInFolder(r.filePath);
    return { ok: true, path: r.filePath };
  } catch (e) { return { ok: false, error: e.code === 'EBUSY' ? 'That file is open in Excel. Close it and try again.' : e.message }; }
});
ipcMain.on('open-path', (_e, p) => { if (p) shell.openPath(p); });
ipcMain.on('show-in-folder', (_e, p) => { if (p) shell.showItemInFolder(p); });
ipcMain.on('open-data-folder', () => shell.openPath(app.getPath('userData')));
// Backup to / restore from a JSON file the user picks
ipcMain.handle('backup-export', async (_e, data) => {
  modal++; const r = await dialog.showSaveDialog(win, { title: 'Save a copy of your Project Pulse data', defaultPath: path.join(app.getPath('documents'), `Project-Pulse-backup-${new Date().toISOString().slice(0, 10)}.json`), filters: [{ name: 'JSON', extensions: ['json'] }] });
  setTimeout(() => modal--, 400);
  if (r.canceled || !r.filePath) return { ok: false, canceled: true };
  try { fs.writeFileSync(r.filePath, JSON.stringify(data, null, 1)); return { ok: true, path: r.filePath }; } catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.handle('backup-import', async () => {
  modal++; const r = await dialog.showOpenDialog(win, { title: 'Restore Project Pulse data', properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }] });
  setTimeout(() => modal--, 400);
  if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
  try {
    const d = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'));
    if (!d || !Array.isArray(d.projects) || !Array.isArray(d.activities)) throw new Error('That file is not a Project Pulse backup');
    return { ok: true, data: d };
  } catch (e) { return { ok: false, error: e.message }; }
});

// ---------- Sync: KaaryaVidhan (Realtime Database, ID + PIN) or the old Work Log Ledger (Firestore, email + password) ----------
// Both clients have the same interface. New installs use KaaryaVidhan; a PC already connected to the Work Log stays on it
// until its user switches in Settings › Sync (the Work Log is retired once its data is imported into KaaryaVidhan).
const setCfgSaved = (patch) => { cfg = { ...cfg, ...patch }; saveJSON('config.json', cfg); };
const clients = { wl: createWorklog({ getCfg: () => cfg, setCfg: setCfgSaved }), kv: createKaarya({ getCfg: () => cfg, setCfg: setCfgSaved }) };
const backend = () => cfg.backend || process.env.PULSE_BACKEND || ((cfg.wl || {}).uid ? 'wl' : 'kv');
const worklog = () => clients[backend()];
const wlErr = (e) => ({ ok: false, kind: e.kind || 'error', error: e.message });
const wlStatus = () => ({ ...worklog().status(), backend: backend() });
ipcMain.handle('wl-status', () => wlStatus());
ipcMain.handle('wl-backend', (_e, b) => { if (b === 'kv' || b === 'wl') setCfgSaved({ backend: b }); return wlStatus(); });
ipcMain.handle('wl-connect', async (_e, { email, password, referer }) => {
  const c = worklog();
  try { const r = await c.signIn(String(email || '').trim(), String(password || ''), referer); const d = await c.fetchDoc(); return { ok: true, ...r, ...d }; }
  catch (e) { if (e.kind !== 'offline') c.signOut(); return wlErr(e); }
});
ipcMain.handle('wl-disconnect', () => { worklog().signOut(); return wlStatus(); });
ipcMain.handle('wl-fetch', async () => { try { return { ok: true, ...(await worklog().fetchDoc()) }; } catch (e) { return wlErr(e); } });
ipcMain.handle('wl-apply', async (_e, ops) => { try { return { ok: true, ...(await worklog().apply(ops)) }; } catch (e) { return wlErr(e); } });

// Windows only shows notifications for apps with a Start Menu shortcut that carries the app's ID
function ensureStartMenuShortcut() {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  try {
    const lnk = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Project Pulse.lnk');
    const ico = app.isPackaged ? path.join(process.resourcesPath, 'icon.ico') : path.join(__dirname, 'icon.ico');   // outside app.asar, so the Windows shell can read it
    shell.writeShortcutLink(lnk, fs.existsSync(lnk) ? 'replace' : 'create',
      { target: process.execPath, appUserModelId: APP_ID, description: 'Project Pulse', icon: fs.existsSync(ico) ? ico : process.execPath, iconIndex: 0 });
  } catch {}
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => summon());
  app.whenReady().then(() => {
    cfg = { ...cfg, ...loadJSON('config.json', {}) };
    store = createStore(app.getPath('userData'));
    if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!cfg.openAtLogin });
    createWindow();
    ensureStartMenuShortcut();
    screen.on('display-removed', () => setTimeout(rescueIfLost, 600));
    screen.on('display-metrics-changed', () => setTimeout(rescueIfLost, 600));
    screen.on('display-added', () => setTimeout(rescueIfLost, 600));
    powerMonitor.on('resume', () => { setTimeout(rescueIfLost, 1500); if (win && !win.isDestroyed()) win.webContents.send('wake'); });
    powerMonitor.on('unlock-screen', () => { setTimeout(rescueIfLost, 1500); if (win && !win.isDestroyed()) win.webContents.send('wake'); });
    setInterval(rescueIfLost, 60e3);   // safety net
    const hot = () => (docked() ? dockSetOpen(!dockOpen) : summon());   // docked: the shortcut slides the card out / tucks it
    try { if (!globalShortcut.register('Control+Alt+P', hot)) globalShortcut.register('Control+Alt+Shift+P', hot); } catch {}
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => { try { globalShortcut.unregisterAll(); } catch {} });
}

module.exports = { compactH, fullH, cardH };
