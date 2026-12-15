/**
 * Fills the official 12-section Weekly Work Report template (the same .docx
 * Work Log used, kept as JSON of its XML parts) with a report model, and zips
 * it into a .docx. Runs in the browser (DOMParser / XMLSerializer).
 */
import { TABLES, SUMMARY_ROWS, OVERALL } from './report.js';
import { RESOURCE_TYPES } from './weekly.js';

const WNS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const kids = (el, name) => [...el.childNodes].filter((c) => c.namespaceURI === WNS && c.localName === name);
const mk = (doc, name) => doc.createElementNS(WNS, `w:${name}`);
const textOf = (el) => [...el.getElementsByTagNameNS(WNS, 't')].map((x) => x.textContent).join('');

function setPara(p, text, look) {
  const doc = p.ownerDocument;
  const runs = kids(p, 'r');
  let r = runs[0];
  runs.slice(1).forEach((x) => p.removeChild(x));
  if (!r) { r = mk(doc, 'r'); p.appendChild(r); }
  [...r.childNodes].forEach((c) => { if (c.localName !== 'rPr') r.removeChild(c); });
  let rPr = kids(r, 'rPr')[0];
  if (look?.plain) {
    if (rPr) r.removeChild(rPr);
    rPr = mk(doc, 'rPr');
    const f = mk(doc, 'rFonts');
    ['ascii', 'hAnsi', 'eastAsia', 'cs'].forEach((k) => f.setAttributeNS(WNS, `w:${k}`, 'Times New Roman'));
    rPr.appendChild(f);
    ['sz', 'szCs'].forEach((k) => { const z = mk(doc, k); z.setAttributeNS(WNS, 'w:val', '24'); rPr.appendChild(z); });
    r.insertBefore(rPr, r.firstChild);
  }
  if (!rPr) {
    const ppr = kids(p, 'pPr')[0], prp = ppr && kids(ppr, 'rPr')[0];
    rPr = prp ? prp.cloneNode(true) : mk(doc, 'rPr');
    r.insertBefore(rPr, r.firstChild);
  }
  if (look) {
    ['b', 'bCs', 'color'].forEach((n) => kids(rPr, n).forEach((x) => rPr.removeChild(x)));
    if (look.bold) { rPr.insertBefore(mk(doc, 'bCs'), rPr.firstChild); rPr.insertBefore(mk(doc, 'b'), rPr.firstChild); }
    if (look.color) { const c = mk(doc, 'color'); c.setAttributeNS(WNS, 'w:val', look.color); rPr.insertBefore(c, kids(rPr, 'sz')[0] || null); }
  }
  String(text ?? '').split('\n').forEach((line, i) => {
    if (i) r.appendChild(mk(doc, 'br'));
    const t = mk(doc, 't');
    t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
    t.textContent = line;
    r.appendChild(t);
  });
}

function setCell(tc, text, fill, look) {
  const ps = kids(tc, 'p');
  ps.slice(1).forEach((x) => tc.removeChild(x));
  setPara(ps[0], text, look);
  if (fill) {
    const pr = kids(tc, 'tcPr')[0], shd = pr && kids(pr, 'shd')[0];
    if (shd) shd.setAttributeNS(WNS, 'w:fill', fill);
  }
}

function bodyRowFromHeader(h) {
  const r = h.cloneNode(true), trPr = kids(r, 'trPr')[0];
  if (trPr) kids(trPr, 'tblHeader').forEach((x) => trPr.removeChild(x));
  kids(r, 'tc').forEach((tc) => kids(tc, 'p').forEach((p) => {
    const ppr = kids(p, 'pPr')[0];
    if (ppr) kids(ppr, 'jc').forEach((x) => ppr.removeChild(x));
    [...p.getElementsByTagNameNS(WNS, 'rPr')].forEach((rp) => ['b', 'bCs', 'color'].forEach((n) => kids(rp, n).forEach((x) => rp.removeChild(x))));
  }));
  return r;
}

const STATUS_LOOK = {
  Completed: { fill: 'C6EFCE', color: '006100' },
  'In Progress': { fill: 'FFEB9C', color: '9C6500' },
  'Not Started': { fill: 'FFC7CE', color: '9C0006' }
};

function fillTable(tbl, items, numbered, statusCol) {
  const rows = kids(tbl, 'tr'), head = rows[0];
  const proto = rows[1] ? rows[1].cloneNode(true) : bodyRowFromHeader(head);
  rows.slice(1).forEach((r) => tbl.removeChild(r));
  items.forEach((it, i) => {
    const r = proto.cloneNode(true), tcs = kids(r, 'tc'), zebra = i % 2 ? 'FFFFFF' : 'DCE9F7';
    const vals = numbered ? [String(i + 1), ...it] : it;
    tcs.forEach((tc, k) => {
      const v = vals[k] || '';
      let look = null, fill = zebra;
      if (statusCol != null && k === statusCol && STATUS_LOOK[v]) { fill = STATUS_LOOK[v].fill; look = { bold: true, color: STATUS_LOOK[v].color }; }
      else if (statusCol != null && k === statusCol) look = { bold: false };
      setCell(tc, v, fill, look);
    });
    tbl.appendChild(r);
  });
}

/* ---------------------------- a stored-only zip ---------------------------- */
let CRC = null;
function crc32(b) {
  if (!CRC) { CRC = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < b.length; i++) crc = CRC[(crc ^ b[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
export function zipStore(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  let off = 0;
  const d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const [n, content] of files) {
    const name = enc.encode(n), data = enc.encode(content), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true);
    h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
    c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
    c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + data.length;
  }
  const cenLen = central.reduce((t, x) => t + x.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cenLen, true); e.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(e.buffer)];
  const out = new Uint8Array(all.reduce((t, x) => t + x.length, 0));
  let p = 0;
  for (const x of all) { out.set(x, p); p += x.length; }
  return out;
}

/** The filled .docx as bytes. The template is loaded on demand (it is ~150 KB). */
export async function reportDocx(m) {
  const tpl = (await import('../assets/wwr-template.json')).default;
  const doc = new DOMParser().parseFromString(tpl['word/document.xml'], 'application/xml');
  const body = doc.getElementsByTagNameNS(WNS, 'body')[0];
  const paras = kids(body, 'p');
  const label = (prefix, value) => paras.forEach((p) => { if (textOf(p).indexOf(prefix) === 0) setPara(p, `${prefix} ${value || ''}`); });
  label('Reporting Period:', `From ${m.from} To ${m.to}`);
  label('Project Name:', m.project);
  label('Member Name:', m.member);
  label('Designation:', m.designation);
  label('Submitted By:', m.submitted);
  label('Date:', m.date);
  label('Signature:', '');

  const bullets = (headPrefix, items) => {
    const all = [...body.childNodes];
    const start = all.findIndex((n) => n.localName === 'p' && textOf(n).indexOf(headPrefix) === 0);
    let proto = null;
    for (let i = start + 1; i < all.length; i++) {
      if (all[i].localName !== 'p') break;
      if (/^-/.test(textOf(all[i]))) { proto = all[i]; break; }
    }
    if (!proto) return;
    const ppr = kids(proto, 'pPr')[0];
    if (ppr) kids(ppr, 'outlineLvl').forEach((x) => ppr.removeChild(x));
    items.forEach((t) => { const p = proto.cloneNode(true); setPara(p, `- ${t}`, { plain: true }); body.insertBefore(p, proto); });
    if (items.length) body.removeChild(proto); else setPara(proto, '');
  };
  bullets('10. Key Achievements', m.achievements);
  bullets('11. Any Other Matter', m.other);

  const T = kids(body, 'tbl');
  const byKey = Object.fromEntries(TABLES.map(([k, , , , numbered]) => [k, numbered]));
  fillTable(T[0], m.ongoing, byKey.ongoing, 3);
  fillTable(T[1], m.deliverables, byKey.deliverables);
  fillTable(T[2], m.targets, byKey.targets);
  fillTable(T[3], m.challenges, byKey.challenges);
  kids(T[4], 'tr').slice(1).forEach((r) => {
    const tcs = kids(r, 'tc'), name = textOf(tcs[0]).trim();
    const rr = RESOURCE_TYPES.includes(name) ? m.resources[name] || {} : {};
    setCell(tcs[1], rr.details || ''); setCell(tcs[2], rr.justification || ''); setCell(tcs[3], rr.priority || '');
  });
  fillTable(T[5], m.planned, byKey.planned);
  fillTable(T[6], m.coordination, byKey.coordination);
  fillTable(T[7], m.risks, byKey.risks);
  fillTable(T[8], m.approvals, byKey.approvals);
  kids(T[9], 'tr').slice(1).forEach((r) => {
    const tcs = kids(r, 'tc'), name = textOf(tcs[0]).trim();
    if (name === 'Overall Progress') {
      const look = { 'On Track': ['C6EFCE', '006100'], 'Minor Delay': ['FFEB9C', '9C6500'], 'Critical Delay': ['FFC7CE', '9C0006'] }[m.overall];
      setCell(tcs[1], OVERALL.map((o) => `${o === m.overall ? '☒' : '☐'} ${o}`).join(' '),
        look ? look[0] : 'FFFFFF', look ? { bold: true, color: look[1] } : { bold: false });
    } else {
      const row = SUMMARY_ROWS.find(([, l]) => l === name);
      setCell(tcs[1], row ? m.summary[row[0]] || '' : '');
    }
  });

  let xml = new XMLSerializer().serializeToString(doc);
  if (xml.indexOf('<?xml') !== 0) xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${xml}`;
  return zipStore(Object.keys(tpl).map((k) => [k, k === 'word/document.xml' ? xml : tpl[k]]));
}

export async function downloadReport(m, who) {
  const bytes = await reportDocx(m);
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `Weekly Work Report - ${who ? `${who} - ` : ''}${m.from} to ${m.to}.docx`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
