/* KV Import — read an activities sheet (.xlsx or .csv) and make the template.
   Shared by the KaaryaVidhan Work Log page and Project Pulse. No libraries:
   .xlsx is unzipped with the browser's DecompressionStream("deflate-raw"). */
var KVImport = (function () {
  "use strict";

  // ---------- columns (same as the "New activity" form) ----------
  var COLS = [
    { key: "project", head: "Project", alias: ["project", "project name"] },
    { key: "title", head: "Activity / Task", alias: ["activity / task", "activity/task", "activity", "task", "activity name", "name"] },
    { key: "objective", head: "Objective", alias: ["objective", "objectives", "description"] },
    { key: "status", head: "Status", alias: ["status", "current status"] },
    { key: "pct", head: "% Done", alias: ["% done", "%done", "%", "percent", "percent done", "progress", "% complete", "completion"] },
    { key: "due", head: "Due Date", alias: ["due date", "due", "target date", "deadline"] },
    { key: "deps", head: "Dependencies", alias: ["dependencies", "dependency", "depends on", "waiting on"] },
    { key: "remarks", head: "Remarks", alias: ["remarks", "remark", "notes", "note"] },
    { key: "unplanned", head: "Unplanned (Yes/No)", alias: ["unplanned", "unplanned / new assignment", "new assignment", "unplanned (yes/no)"] },
    { key: "urgent", head: "Urgent (Yes/No)", alias: ["urgent", "urgent (yes/no)"] },
    { key: "active", head: "Active (Yes/No)", alias: ["active", "★ active", "active (yes/no)", "focus"] },
  ];
  var STATUSES = ["Not Started", "In Progress", "Completed", "On Hold"];

  // ---------- zip reading ----------
  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
  function inflate(data) {
    if (typeof DecompressionStream === "undefined") return Promise.reject(new Error("This browser cannot open .xlsx files — save the sheet as CSV and import that."));
    var ds = new DecompressionStream("deflate-raw");
    var stream = new Blob([data]).stream().pipeThrough(ds);
    return new Response(stream).arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
  }
  function unzip(buf) {
    var b = new Uint8Array(buf), eocd = -1;
    for (var i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) if (u32(b, i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) return Promise.reject(new Error("This is not an .xlsx file."));
    var n = u16(b, eocd + 10), off = u32(b, eocd + 16), files = {}, jobs = [];
    var dec = new TextDecoder();
    for (var k = 0; k < n; k++) {
      if (u32(b, off) !== 0x02014b50) break;
      var method = u16(b, off + 10), csize = u32(b, off + 20), nlen = u16(b, off + 28), xlen = u16(b, off + 30), clen = u16(b, off + 32), loc = u32(b, off + 42);
      var name = dec.decode(b.subarray(off + 46, off + 46 + nlen));
      var start = loc + 30 + u16(b, loc + 26) + u16(b, loc + 28);
      var raw = b.subarray(start, start + csize);
      (function (name, method, raw) {
        if (!/^xl\/(sharedStrings\.xml|workbook\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml|styles\.xml)$/.test(name)) return;
        jobs.push((method === 0 ? Promise.resolve(raw) : inflate(raw)).then(function (d) { files[name] = dec.decode(d); }));
      })(name, method, raw);
      off += 46 + nlen + xlen + clen;
    }
    return Promise.all(jobs).then(function () { return files; });
  }
  function xmlDoc(s) { return new DOMParser().parseFromString(s, "application/xml"); }
  function byTag(el, tag) { return Array.prototype.slice.call(el.getElementsByTagNameNS("*", tag)); }
  function colIndex(ref) { var m = /^([A-Z]+)/.exec(ref || ""), n = 0; if (!m) return -1; for (var i = 0; i < m[1].length; i++) n = n * 26 + (m[1].charCodeAt(i) - 64); return n - 1; }

  function readXlsx(buf) {
    return unzip(buf).then(function (files) {
      var shared = [];
      if (files["xl/sharedStrings.xml"]) byTag(xmlDoc(files["xl/sharedStrings.xml"]), "si").forEach(function (si) {
        shared.push(byTag(si, "t").map(function (t) { return t.textContent; }).join(""));
      });
      // date-formatted cells (so a due date typed in Excel is read as a date)
      var dateStyles = {}, pctStyles = {};
      if (files["xl/styles.xml"]) {
        var st = xmlDoc(files["xl/styles.xml"]), custom = {};
        byTag(st, "numFmt").forEach(function (f) { custom[f.getAttribute("numFmtId")] = f.getAttribute("formatCode") || ""; });
        var xfs = byTag(st, "cellXfs")[0];
        if (xfs) byTag(xfs, "xf").forEach(function (xf, i) {
          var id = +xf.getAttribute("numFmtId");
          if ((id >= 14 && id <= 22) || (id >= 45 && id <= 47) || (custom[id] && /[dy]/i.test(custom[id].replace(/\[[^\]]*\]|"[^"]*"/g, "")))) dateStyles[i] = true;
          if (id === 9 || id === 10 || (custom[id] && /%/.test(custom[id]))) pctStyles[i] = true;
        });
      }
      // first sheet in workbook order
      var sheetPath = null;
      try {
        var wb = xmlDoc(files["xl/workbook.xml"]), first = byTag(wb, "sheet")[0];
        var rid = first.getAttribute("r:id") || first.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
        byTag(xmlDoc(files["xl/_rels/workbook.xml.rels"]), "Relationship").forEach(function (r) {
          if (r.getAttribute("Id") === rid) sheetPath = "xl/" + r.getAttribute("Target").replace(/^\/?xl\//, "").replace(/^\//, "");
        });
      } catch (e) {}
      if (!sheetPath || !files[sheetPath]) sheetPath = Object.keys(files).filter(function (k) { return /^xl\/worksheets\//.test(k); }).sort()[0];
      if (!sheetPath) throw new Error("The workbook has no sheets.");
      var rows = [];
      byTag(xmlDoc(files[sheetPath]), "row").forEach(function (r) {
        var ri = (+r.getAttribute("r") || rows.length + 1) - 1, row = [];
        byTag(r, "c").forEach(function (c, ci) {
          var idx = colIndex(c.getAttribute("r")); if (idx < 0) idx = ci;
          var t = c.getAttribute("t"), v = byTag(c, "v")[0], val = "";
          if (t === "s") val = shared[+(v && v.textContent)] || "";
          else if (t === "inlineStr") val = byTag(c, "t").map(function (x) { return x.textContent; }).join("");
          else if (t === "b") val = v && v.textContent === "1" ? "Yes" : "No";
          else if (v) { val = v.textContent; if (t !== "str" && dateStyles[+c.getAttribute("s")] && /^\d+(\.\d+)?$/.test(val)) val = { serial: +val }; else if (t !== "str" && /^-?\d+(\.\d+)?(E-?\d+)?$/i.test(val)) { val = +val; if (pctStyles[+c.getAttribute("s")]) val = { pct: val * 100 }; } }
          row[idx] = val;
        });
        rows[ri] = row;
      });
      return rows.map(function (r) { return r || []; });
    });
  }
  function readCsv(text) {
    var rows = [], row = [], cur = "", q = false, sep = text.indexOf("\t") > -1 && text.indexOf(",") < 0 ? "\t" : ",";
    text = text.replace(/^﻿/, "");
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === sep) { row.push(cur); cur = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
      else cur += ch;
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows;
  }
  function readFile(file) {
    var name = (file.name || "").toLowerCase();
    if (/\.xls$/.test(name)) return Promise.reject(new Error("Old .xls files can't be read — open it in Excel and Save As .xlsx (or CSV)."));
    if (/\.(csv|txt|tsv)$/.test(name)) return file.text().then(readCsv);
    return file.arrayBuffer().then(readXlsx);
  }

  // ---------- turning rows into activities ----------
  function norm(s) { return String(s == null ? "" : s).toLowerCase().replace(/\s+/g, " ").trim(); }
  // for matching names: "SAHAYAK AI", "SahayakAI" and "Sahayak-AI" are the same project
  function key(s) { return String(s == null ? "" : s).toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, ""); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function isoOf(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  var MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  function toDate(v) {
    if (v == null || v === "") return { v: "" };
    if (typeof v === "object" && v.serial != null) v = v.serial;
    if (typeof v === "number") { if (v > 20000 && v < 80000) return { v: isoOf(new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000 + new Date().getTimezoneOffset() * 60000)) }; return { err: "due date not understood" }; }
    var s = String(v).trim(), m;
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) return { v: m[1] + "-" + pad(+m[2]) + "-" + pad(+m[3]) };
    if ((m = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/.exec(s))) { var y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return { v: y + "-" + pad(+m[2]) + "-" + pad(+m[1]) }; }   // dd/mm/yyyy (India)
    if ((m = /^(\d{1,2})[\s\-]+([A-Za-z]{3})[A-Za-z]*[\s\-,]+(\d{4})$/.exec(s)) && MON[m[2].toLowerCase()] != null) return { v: m[3] + "-" + pad(MON[m[2].toLowerCase()] + 1) + "-" + pad(+m[1]) };
    return { err: "due date \"" + s + "\" not understood (use dd/mm/yyyy)" };
  }
  function toPct(v) {
    if (v == null || v === "") return { v: null };
    if (typeof v === "object" && v.pct != null) v = v.pct;   // a cell formatted as % in Excel (100% is stored as 1)
    if (typeof v === "number") return { v: Math.max(0, Math.min(100, Math.round(v > 0 && v < 1 ? v * 100 : v))) };
    var s = String(v).replace("%", "").trim();
    if (!/^\d+(\.\d+)?$/.test(s)) return { err: "% Done \"" + v + "\" is not a number" };
    return { v: Math.max(0, Math.min(100, Math.round(+s))) };
  }
  function toStatus(v) {
    var s = norm(v);
    if (!s) return { v: "" };
    if (/^(not ?started|new|todo|to do|pending|yet to start)$/.test(s)) return { v: "Not Started" };
    if (/^(in ?progress|ongoing|wip|started|working)$/.test(s)) return { v: "In Progress" };
    if (/^(completed?|done|finished|closed)$/.test(s)) return { v: "Completed" };
    if (/^(on ?hold|hold|paused|blocked)$/.test(s)) return { v: "On Hold" };
    return { err: "status \"" + v + "\" should be Not Started, In Progress, Completed or On Hold" };
  }
  function toBool(v) { var s = norm(v); return s === "yes" || s === "y" || s === "true" || s === "1" || s === "✓" || s === "x"; }

  // rows -> { items, errors }; each item has .line (sheet row number) and .issues
  function parse(rows) {
    var hi = -1, map = {};
    for (var r = 0; r < Math.min(rows.length, 15) && hi < 0; r++) {
      var m = {};
      (rows[r] || []).forEach(function (cell, i) {
        var h = norm(cell).replace(/\s*\*$/, "");
        COLS.forEach(function (c) { if (m[c.key] == null && c.alias.indexOf(h) > -1) m[c.key] = i; });
      });
      if (m.title != null) { hi = r; map = m; }
    }
    if (hi < 0) return { items: [], errors: ['No header row found. The sheet needs a column named "Activity / Task" (use the template).'] };
    var items = [];
    for (var k = hi + 1; k < rows.length; k++) {
      var row = rows[k] || [], get = function (key) { var i = map[key]; return i == null ? "" : row[i]; };
      var title = String(get("title") == null ? "" : get("title")).trim();
      var any = row.some(function (x) { return String(x == null ? "" : x).trim() !== ""; });
      if (!any) continue;
      var it = { line: k + 1, issues: [], title: title, project: String(get("project") || "").trim(), objective: String(get("objective") || "").trim(),
        deps: String(get("deps") || "").trim(), remarks: String(get("remarks") || "").trim(), designation: String(get("designation") || "").trim(), group: String(get("group") || "").trim(),
        unplanned: toBool(get("unplanned")), urgent: toBool(get("urgent")), active: map.active == null ? null : toBool(get("active")) };
      if (!title) it.issues.push("Activity / Task is empty");
      var st = toStatus(get("status")), pc = toPct(get("pct")), du = toDate(get("due"));
      if (st.err) it.issues.push(st.err); if (pc.err) it.issues.push(pc.err); if (du.err) it.issues.push(du.err);
      it.status = st.v; it.pct = pc.v; it.due = du.v || "";
      // keep status and % consistent: 100% is Completed and Completed is 100%
      if (it.pct === 100 || it.status === "Completed") { it.status = "Completed"; it.pct = 100; }
      if (!it.status) it.status = it.pct > 0 ? "In Progress" : "Not Started";
      if (it.pct == null) it.pct = 0;
      if (it.pct > 0 && it.status === "Not Started") it.status = "In Progress";
      items.push(it);
    }
    return { items: items, errors: items.length ? [] : ["The sheet has a header row but no activities under it."] };
  }

  // ---------- the template (.xlsx) ----------
  var CRC = null;
  function crc32(d) {
    if (!CRC) { CRC = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
    var x = 0xffffffff; for (var i = 0; i < d.length; i++) x = CRC[(x ^ d[i]) & 0xff] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0;
  }
  function zipStore(files) {
    var enc = new TextEncoder(), parts = [], central = [], off = 0;
    files.forEach(function (f) {
      var name = enc.encode(f[0]), data = enc.encode(f[1]), crc = crc32(data);
      var h = new Uint8Array(30 + name.length), dv = new DataView(h.buffer);
      dv.setUint32(0, 0x04034b50, true); dv.setUint16(4, 20, true); dv.setUint32(14, crc, true); dv.setUint32(18, data.length, true); dv.setUint32(22, data.length, true); dv.setUint16(26, name.length, true); h.set(name, 30);
      var c = new Uint8Array(46 + name.length), cv = new DataView(c.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true); cv.setUint16(28, name.length, true); cv.setUint32(42, off, true); c.set(name, 46);
      parts.push(h, data); central.push(c); off += h.length + data.length;
    });
    var csz = central.reduce(function (s, c) { return s + c.length; }, 0), e = new Uint8Array(22), ev = new DataView(e.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true); ev.setUint32(12, csz, true); ev.setUint32(16, off, true);
    var all = parts.concat(central, [e]), out = new Uint8Array(all.reduce(function (s, p) { return s + p.length; }, 0)), o = 0;
    all.forEach(function (p) { out.set(p, o); o += p.length; });
    return out;
  }
  function x(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function colName(i) { var s = ""; i++; while (i) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function sheetXml(rows, widths, styleRow0, opts) {
    opts = opts || {};
    var cols = "<cols>" + widths.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join("") + "</cols>";
    var body = rows.map(function (r, ri) {
      return '<row r="' + (ri + 1) + '">' + r.map(function (v, ci) {
        var s = ri === 0 && styleRow0 ? ' s="1"' : opts.wrap ? ' s="2"' : "";
        return '<c r="' + colName(ci) + (ri + 1) + '" t="inlineStr"' + s + "><is><t xml:space=\"preserve\">" + x(v) + "</t></is></c>";
      }).join("") + "</row>";
    }).join("");
    var dv = opts.validations ? "<dataValidations count=\"" + opts.validations.length + "\">" + opts.validations.map(function (d) {
      var f = d.formula ? x(d.formula) : '"' + x(d.list.join(",")) + '"';
      var msg = d.error ? ' errorStyle="stop" errorTitle="' + x(d.errorTitle || "Not in the list") + '" error="' + x(d.error) + '"' : "";
      var tip = d.prompt ? ' showInputMessage="1" promptTitle="' + x(d.promptTitle || "") + '" prompt="' + x(d.prompt) + '"' : "";
      return '<dataValidation type="list" allowBlank="1" showErrorMessage="' + (d.strict === false ? "0" : "1") + '"' + msg + tip + ' sqref="' + d.ref + '"><formula1>' + f + '</formula1></dataValidation>';
    }).join("") + "</dataValidations>" : "";
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      (opts.freeze ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : "") +
      cols + "<sheetData>" + body + "</sheetData>" + dv + "</worksheet>";
  }
  // projectNames: the projects the user can import into (already created in the app).
  // The Project column only accepts these names (drop-down from a hidden "Projects" sheet).
  function template(projectNames) {
    var names = [], seen = {};
    (projectNames || []).forEach(function (p) { var k = String(p || "").trim(); if (k && !seen[k.toLowerCase()]) { seen[k.toLowerCase()] = 1; names.push(k); } });
    names.sort(function (a, b) { return a.localeCompare(b); });
    var head = COLS.map(function (c) { return c.head; });
    var rows = [head];
    var help = [
      ["Column", "What to write"],
      ["Project", names.length ? "Pick from the drop-down. It lists only projects that already exist in the app, so names always match. Leave blank to use the project you choose when importing. To add activities to a new project, create the project in the app first, then download a fresh template." :
        "No projects yet. Create your projects in the app first, then download the template again — the Project column only accepts existing projects."],
      ["Activity / Task", "Required. One activity per row."],
      ["Objective", "One line, as in Section 1 of the weekly report."],
      ["Status", "Not Started, In Progress, Completed or On Hold (blank = worked out from % Done)."],
      ["% Done", "0 to 100. 100 means Completed."],
      ["Due Date", "dd/mm/yyyy, or an Excel date. Used by Project Pulse."],
      ["Dependencies", "Who or what it waits on. Used by Project Pulse."],
      ["Remarks", "Optional note."],
      ["Unplanned / Urgent / Active", "Yes or No. Used by Project Pulse (Active = shows in This week)."],
      ["", ""],
      ["Rows for a project that isn't in the app are not imported.", ""],
    ];
    var n = 500, last = Math.max(names.length, 1);
    var hasP = names.length > 0;
    var dvs = [];
    if (hasP) dvs.push({ ref: "A2:A" + n, formula: "Projects!$A$1:$A$" + last, errorTitle: "Project not found",
      error: "Choose a project from the list. Only projects already created in the app can be used — create a new project in the app first, then download a fresh template.",
      promptTitle: "Project", prompt: "Pick a project from the list (blank = the project you choose when importing)." });
    dvs.push({ ref: "D2:D" + n, list: STATUSES }, { ref: "I2:K" + n, list: ["Yes", "No"] });
    var CT = "application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml";
    var files = [
      ["[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="' + CT + '"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="' + CT + '"/><Override PartName="/xl/worksheets/sheet3.xml" ContentType="' + CT + '"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
      ["_rels/.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ["xl/workbook.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Activities" sheetId="1" r:id="rId1"/><sheet name="How to fill" sheetId="2" r:id="rId2"/><sheet name="Projects" sheetId="3" state="hidden" r:id="rId4"/></sheets></workbook>'],
      ["xl/_rels/workbook.xml.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ["xl/styles.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F3864"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
      ["xl/worksheets/sheet1.xml", sheetXml(rows, [30, 34, 34, 14, 9, 13, 20, 24, 14, 12, 12], true, { freeze: true, validations: dvs })],
      ["xl/worksheets/sheet2.xml", sheetXml(help, [26, 100], true, { wrap: true })],
      ["xl/worksheets/sheet3.xml", sheetXml(names.length ? names.map(function (p) { return [p]; }) : [[""]], [40], false, {})],
    ];
    return zipStore(files);
  }

  return { readFile: readFile, readXlsx: readXlsx, readCsv: readCsv, parse: parse, template: template, COLS: COLS, STATUSES: STATUSES, norm: norm, key: key };
})();
if (typeof module !== "undefined") module.exports = KVImport;
