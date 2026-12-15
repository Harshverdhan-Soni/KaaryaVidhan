// Builds the Weekly Work Report .docx from the sample report's own formatting (report/report-template.json + report/parts).
const fs = require('fs');
const path = require('path');
const { makeZip } = require('./zip');

const DIR = path.join(__dirname, 'report');
const PARTS = [   // [file in the app, name inside the .docx]
  ['[Content_Types].xml', '[Content_Types].xml'],
  ['_rels/root.rels', '_rels/.rels'],
  ['docProps/app.xml', 'docProps/app.xml'],
  ['docProps/core.xml', 'docProps/core.xml'],
  ['word/_rels/document.xml.rels', 'word/_rels/document.xml.rels'],
  ['word/styles.xml', 'word/styles.xml'],
  ['word/settings.xml', 'word/settings.xml'],
  ['word/numbering.xml', 'word/numbering.xml'],
  ['word/fontTable.xml', 'word/fontTable.xml'],
  ['word/webSettings.xml', 'word/webSettings.xml'],
  ['word/theme/theme1.xml', 'word/theme/theme1.xml'],
];
// Status cell colours, as in the sample (Excel-style good / neutral / bad)
const STATUS_LOOK = {
  'Completed': { fill: 'C6EFCE', color: '006100' },
  'In Progress': { fill: 'FFEB9C', color: '9C6500' },
  'Not Started': { fill: 'FFC7CE', color: '9C0006' },
  'On Hold': { fill: 'D9D9D9', color: '404040' },
};

const xml = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
// text → runs content; new lines become line breaks inside the same cell
const textXml = (s) => String(s == null ? '' : s).split(/\r?\n/).map((l) => `<w:t xml:space="preserve">${xml(l)}</w:t>`).join('<w:br/>');

function para(tpl, text) { return tpl.replace('<w:t xml:space="preserve">@@TEXT@@</w:t>', textXml(text)); }

function cell(col, text, look, band) {
  let tcPr = col.tcPr, rPr = col.rPr;
  if (!look) tcPr = tcPr.replace(/w:fill="[0-9A-Fa-f]{6}"/, `w:fill="${band}"`);   // alternate rows: light blue / white, as in the sample
  if (look) {
    tcPr = tcPr.replace(/w:fill="[0-9A-Fa-f]{6}"/, `w:fill="${look.fill}"`);
    rPr = rPr.replace(/<w:color w:val="[0-9A-Fa-f]{6}"\/>/, `<w:color w:val="${look.color}"/>`);
  }
  const run = text === '' || text == null ? '' : `<w:r>${rPr}${textXml(text)}</w:r>`;
  return `<w:tc>${tcPr}<w:p>${col.pPr}${run}</w:p></w:tc>`;
}
function table(t, rows, statusCol) {
  const body = rows.map((cells, r) => `<w:tr>${t.trPr}${cells.map((c, i) => cell(t.cols[i], c, i === statusCol ? STATUS_LOOK[c] || STATUS_LOOK['In Progress'] : null, r % 2 ? 'FFFFFF' : 'DCE9F7')).join('')}</w:tr>`).join('');
  return `${t.head}${body}</w:tbl>`;
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function niceDate(ymd) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd || '')) return ymd || '';
  const [y, m, d] = ymd.split('-').map(Number);
  return `${String(d).padStart(2, '0')} ${MON[m - 1]} ${y}`;
}

/**
 * r = { from, to (YYYY-MM-DD), projects, member, designation,
 *       ongoing: [{ task, objective, status, pct, remarks }],
 *       planned: [{ activity, deliverable, target (YYYY-MM-DD), deps }] }
 */
function buildDocx(r) {
  const T = JSON.parse(fs.readFileSync(path.join(DIR, 'report-template.json'), 'utf8'));
  const doc = [
    T.prefix,
    para(T.title, 'Weekly Work Report'),
    para(T.line, `Reporting Period: From ${niceDate(r.from)} To ${niceDate(r.to)}`),
    para(T.line, `Project Name: ${r.projects || ''}`),
    para(T.line, `Member Name: ${r.member || ''}`),
    para(T.line, `Designation: ${r.designation || ''}`),
    para(T.sec1, '1. Ongoing Activities'),
    table(T.tbl1, (r.ongoing || []).map((a, i) => [String(i + 1), a.task, a.objective || '', a.status || 'In Progress',
      a.pct === null || a.pct === undefined || a.pct === '' ? '' : `${a.pct}%`, a.remarks || '']), 3),
    T.gap,
    para(T.sec2, '2. Activities Planned for the Ensuing Week'),
    table(T.tbl2, (r.planned || []).map((c, i) => [String(i + 1), c.activity, c.deliverable || '', niceDate(c.target), c.deps || '']), -1),
    T.gap2,
    T.sectPr,
    T.suffix,
  ].join('');
  const files = [{ name: 'word/document.xml', data: doc }];
  for (const [src, name] of PARTS) {
    let data = fs.readFileSync(path.join(DIR, 'parts', src));
    if (name === 'docProps/core.xml') {
      const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
      data = Buffer.from(data.toString('utf8')
        .replace(/<dcterms:created([^>]*)>[^<]*<\/dcterms:created>/, `<dcterms:created$1>${now}</dcterms:created>`)
        .replace(/<dcterms:modified([^>]*)>[^<]*<\/dcterms:modified>/, `<dcterms:modified$1>${now}</dcterms:modified>`), 'utf8');
    }
    files.push({ name, data });
  }
  // [Content_Types].xml must be first in a well-formed package
  files.sort((a, b) => (a.name === '[Content_Types].xml' ? -1 : b.name === '[Content_Types].xml' ? 1 : 0));
  return makeZip(files);
}

module.exports = { buildDocx, niceDate };
