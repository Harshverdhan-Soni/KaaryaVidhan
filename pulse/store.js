// Local JSON storage in userData: atomic writes and a rolling daily backup (keeps the last 21 days).
const fs = require('fs');
const path = require('path');

function createStore(dir) {
  const file = path.join(dir, 'pulse-data.json');
  const bdir = path.join(dir, 'backups');
  const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  function load() {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
    catch (e) {
      if (e.code === 'ENOENT') return null;
      // damaged file: fall back to the newest backup that reads
      try {
        const b = fs.readdirSync(bdir).filter((n) => /^pulse-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().reverse();
        for (const n of b) { try { return JSON.parse(fs.readFileSync(path.join(bdir, n), 'utf8')); } catch {} }
      } catch {}
      return null;
    }
  }
  function save(data) {
    fs.mkdirSync(dir, { recursive: true });
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data));
    fs.renameSync(tmp, file);
    try {
      fs.mkdirSync(bdir, { recursive: true });
      const today = path.join(bdir, `pulse-${ymd()}.json`);
      fs.copyFileSync(file, today);
      const all = fs.readdirSync(bdir).filter((n) => /^pulse-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort();
      for (const n of all.slice(0, Math.max(0, all.length - 21))) fs.unlinkSync(path.join(bdir, n));
    } catch {}
    return true;
  }
  return { load, save, file, dir };
}

module.exports = { createStore };
