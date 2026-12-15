// The Project Pulse corner icon. Click → slide the widget out / tuck it away. Drag → another corner. Right-click → options.
const W = window.widget, orb = document.getElementById('orb');
let st = {};
function paint(s) {
  st = s || st;
  const b = document.body;
  b.className = (st.corner && st.corner[1] === 'l' ? 'l' : 'r') + (st.open ? ' open' : '') + (st.pinned ? ' pinned' : '') + (st.red ? ' over' : '');
  if (st.rgb) document.documentElement.style.setProperty('--c', st.rgb);
  const total = st.total || 0, d = total ? (st.done || 0) / total : 0, m = total ? ((st.done || 0) + (st.missed || 0)) / total : 0;
  orb.style.setProperty('--d', d.toFixed(3)); orb.style.setProperty('--m', m.toFixed(3));
  document.getElementById('t').textContent = st.total == null ? '--' : total ? String(st.left) : '—';
  document.getElementById('u').textContent = st.total == null ? '' : total ? 'LEFT' : 'PLAN';
  document.getElementById('due').className = 'dot' + (st.amber ? ' on' : '');
  document.getElementById('chk').className = 'dot' + (st.check ? ' on' : '');
  orb.title = (st.next ? `Work on next: ${st.next}` : 'Project Pulse') +
    (total ? `\nThis week: ${st.done} of ${total} kept · ${st.left} left${st.missed ? ` · ${st.missed} missed` : ''}` : '\nThis week: nothing planned yet') +
    (st.dueTxt ? `\n${st.dueTxt}` : '') + (st.check ? `\n${st.check}` : '') + (st.pinned ? '\nPinned: stays on screen' : '') +
    `\n\nClick: ${st.open ? 'tuck away' : 'show'} · Drag: move to another corner · Right-click: options`;
}
W.onDockStatus(paint);
W.onDockAlert(() => { document.body.classList.remove('alert'); void document.body.offsetWidth; document.body.classList.add('alert'); });

// click vs drag
let down = null, dragging = false;
orb.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; down = { x: e.screenX, y: e.screenY }; dragging = false; orb.setPointerCapture(e.pointerId); });
orb.addEventListener('pointermove', (e) => {
  if (!down || dragging) return;
  if (Math.hypot(e.screenX - down.x, e.screenY - down.y) > 5) { dragging = true; W.dockDrag(true); }
});
const finish = () => { if (!down) return; if (dragging) W.dockDrag(false); else W.dockToggle(); down = null; dragging = false; };
orb.addEventListener('pointerup', finish);
orb.addEventListener('lostpointercapture', () => { if (down && dragging) finish(); else down = null; });
orb.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); W.dockToggle(); } });
window.addEventListener('contextmenu', (e) => { e.preventDefault(); W.dockMenu(); });
paint({});
