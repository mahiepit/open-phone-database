// Writes dist/: CSV files that open in Excel, and a SQLite database.
// SQLite needs Node 22.5 or newer (node:sqlite); CSV works everywhere.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './sources.mjs';
import { openDatabase } from '../src/index.mjs';

const db = openDatabase();
const DIST = path.join(ROOT, 'dist');
fs.mkdirSync(DIST, { recursive: true });

const join = (v) => (Array.isArray(v) ? v.join('; ') : v ?? '');
const TABLES = {
  android: {
    columns: ['brand', 'codename', 'name', 'other_names', 'models', 'form', 'soc', 'soc_name', 'cpu_cores', 'gpu', 'gpu_mhz', 'ram_min_mb', 'ram_max_mb', 'screens', 'dpi', 'api_min', 'api_max', 'abis', 'opengl_es', 'source'],
    rows: db.android.map((d) => {
      const s = db.socOf(d);
      return [d.brand, d.codename, d.names[0], join(d.names.slice(1)), join(d.models), d.form, d.soc, s && `${s.vendor} ${s.name}`, s?.cores, d.gpu, d.gpuMHz, d.ram?.[0], d.ram?.[1], join(d.screens), join(d.dpi), d.sdk?.[0], d.sdk?.at(-1), join(d.abis), d.gles, d.src];
    }),
  },
  apple: {
    columns: ['id', 'name', 'type', 'released', 'soc', 'boards', 'models', 'pixels', 'points', 'scale', 'ppi', 'inch', 'hz', 'panel', 'ram_mb', 'cpu_cores', 'gpu_cores', 'os_min', 'os_max', 'note'],
    rows: db.apple.map((d) => [d.id, d.name, d.type, d.released, d.soc, join(d.boards), join(d.models), d.px, d.pt, d.scale, d.ppi, d.inch, d.hz, d.panel, d.ram, d.cpuCores, d.gpuCores, d.os?.[0], d.os?.[1], d.note]),
  },
  soc: {
    columns: ['code', 'aliases', 'vendor', 'name', 'year', 'process_nm', 'cores', 'clusters', 'gpu'],
    rows: db.soc.map((s) => [s.code, join(s.aliases), s.vendor, s.name, s.year, s.nm, s.cores, s.clusters.map((c) => `${c.count}x ${c.core}${c.ghz ? ` ${c.ghz} GHz` : ''}`).join(' + '), s.gpu]),
  },
  fingerprints: {
    columns: ['codename', 'model', 'fingerprint', 'source'],
    rows: db.fingerprints.map((f) => [f.codename, f.model, f.fingerprint, f.source]),
  },
};

// Spreadsheet programs run cells that start with = + - @ as formulas; names here come from third parties.
const cell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
for (const [name, { columns, rows }] of Object.entries(TABLES)) {
  fs.writeFileSync(path.join(DIST, `${name}.csv`), `\ufeff${[columns, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`);
  console.log(`${name}.csv  ${rows.length} rows`);
}

const sqlite = await import('node:sqlite').catch(() => null);
if (!sqlite) {
  console.log('SQLite skipped: this Node version has no node:sqlite');
} else {
  const file = path.join(DIST, 'phones.sqlite');
  fs.rmSync(file, { force: true });
  const out = new sqlite.DatabaseSync(file);
  for (const [name, { columns, rows }] of Object.entries(TABLES)) {
    out.exec(`CREATE TABLE ${name} (${columns.join(', ')})`);
    const insert = out.prepare(`INSERT INTO ${name} VALUES (${columns.map(() => '?').join(', ')})`);
    out.exec('BEGIN');
    for (const r of rows) insert.run(...r.map((v) => (v === undefined || v === '' ? null : v)));
    out.exec('COMMIT');
  }
  // One row per model code, so that a lookup does not have to split strings.
  out.exec('CREATE TABLE android_models (model TEXT, brand TEXT, codename TEXT)');
  const insert = out.prepare('INSERT INTO android_models VALUES (?, ?, ?)');
  out.exec('BEGIN');
  for (const d of db.android) for (const m of d.models ?? []) insert.run(m, d.brand, d.codename);
  out.exec('COMMIT');
  out.exec('CREATE INDEX i_models ON android_models (model COLLATE NOCASE); CREATE INDEX i_codename ON android (codename); CREATE INDEX i_apple ON apple (id); VACUUM');
  out.close();
  console.log(`phones.sqlite  ${(fs.statSync(file).size / 1e6).toFixed(1)} MB`);
}
