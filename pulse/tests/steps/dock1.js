const B = (w) => w ? w.getBounds() : null;
const st = ({ card, icon, cfg }) => ({ card: B(card), cardVisible: card && card.isVisible(), icon: B(icon), dock: cfg().dock, autoTuck: cfg().dockAutoTuck });
module.exports = [
  ['seed', `document.querySelector('[data-act=seed]').click(); await new Promise(r=>setTimeout(r,400));
    // mark last week so the week has a mix: 1 done, 1 missed (carried), and an overdue commitment this week
    const old = overdueWeekItems(); resolveCommitment(old[0],'done'); resolveCommitment(old[1],'missed',{reason:'urgent',carry:false}); resolveCommitment(old[2],'done'); resolveCommitment(old[3],'partial',{reason:'blocked'});
    addCommitment({activityId: D.activities[3].id, deliverable:'Fix confirmed', target: addDays(ymd(),-1)});
    addCommitment({activityId: D.activities[9].id, deliverable:'EDL list', target: ymd()});
    const c = weekCommitments(thisWeek())[0]; resolveCommitment(c,'missed',{reason:'emergency',carry:false});
    await closeDrawer(); renderCard(); return weekCommitments(thisWeek()).map(c=>[cShort(c),c.status,c.target])`, 900],
  // Now-Next is docked top-right → 'auto' must choose a different corner
  ['nn-config', null, 100, ({}) => { const fs = require('fs'), p = require('path'); const d = p.join(process.env.AD, 'Now Next Widget'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(p.join(d, 'config.json'), JSON.stringify({ dock: { corner: 'tr', display: 1 } })); }],
  ['dock-auto', `$('tDock').click();`, 1400, null],
  ['state1', null, 100, st],
  ['icon:50-icon-tucked', '', 300],
  ['open', `W.dockToggle();`, 900],
  ['state2', null, 100, st],
  ['shot:51-card-docked-open', `return [document.body.className, $('tKeep').hidden, $('tMin').hidden]`, 200],
  ['icon:52-icon-open', '', 100],
  ['hover', null, 100, async ({ icon }) => icon.webContents.executeJavaScript('document.getElementById("orb").title')],
  // pin (keep on screen)
  ['keep', `$('tKeep').click();`, 500],
  ['state3', null, 100, st],
  ['icon:53-icon-pinned', '', 100],
  ['unkeep', `$('tKeep').click();`, 400],
  // same corner as Now-Next → stacks below its icon
  ['move-tr', `cfg = {...cfg, ...(await W.dockSet('tr'))}; dockUi();`, 900],
  ['state4', null, 100, st],
  // drag the icon to the bottom-left
  ['drag', null, 400, async ({ M, icon }) => { M.cursor = { x: 1880, y: 110 }; await icon.webContents.executeJavaScript('W.dockDrag(true)'); await new Promise(r => setTimeout(r, 100)); M.cursor = { x: 300, y: 900 }; await new Promise(r => setTimeout(r, 150)); await icon.webContents.executeJavaScript('W.dockDrag(false)'); }],
  ['state5', null, 100, st],
  // second monitor on the right; move the dock there (bottom-right), then unplug it
  ['plug', null, 300, async ({ M, screen }) => { M.displays.push({ id: 2, bounds: { x: 1920, y: 0, width: 1600, height: 900 }, workArea: { x: 1920, y: 0, width: 1600, height: 860 }, scaleFactor: 1 }); screen.emit('display-added'); }],
  ['drag2', null, 500, async ({ M, icon }) => { M.cursor = { x: 340, y: 1000 }; await icon.webContents.executeJavaScript('W.dockDrag(true)'); await new Promise(r => setTimeout(r, 80)); M.cursor = { x: 3400, y: 800 }; await new Promise(r => setTimeout(r, 120)); await icon.webContents.executeJavaScript('W.dockDrag(false)'); }],
  ['state6', null, 100, st],
  ['unplug', null, 1200, async ({ M, screen }) => { M.displays.pop(); screen.emit('display-removed'); }],
  ['state7', null, 100, st],
  // show the card, open the dashboard from a docked bottom corner, then tuck (panel closes first)
  ['open2', `W.dockToggle();`, 900],
  ['dash', `await openDrawer('week');`, 900],
  ['state8', null, 100, st],
  ['shot:54-docked-dashboard', '', 100],
  ['tuck', `W.dockToggle();`, 1200],
  ['state9', null, 100, st],
  // drag the card itself away → undocks there
  ['open3', `W.dockToggle();`, 900],
  ['dragcard', null, 900, async ({ card }) => { const b = card.getBounds(); card.setBounds({ ...b, x: b.x - 300, y: b.y - 400 }); }],
  ['state10', `return [document.body.className, cfg.dock, $('tKeep').hidden]`, 100, st],
];
