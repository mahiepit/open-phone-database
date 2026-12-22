import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDatabase, parseFingerprint } from '../src/index.mjs';
import { csvObjects, gpuKey, parseClusters, parseCsv, parseGpu, parseRam, portrait, socCode } from '../src/normalize.mjs';

const db = openDatabase();
const RAW = (name) => fs.readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8');

test('normalises chip names from different vendors', () => {
  const cases = {
    'QTI SM8550': 'SM8550', 'Qualcomm SM8250-AC': 'SM8250', 'Mediatek MT6833V/ZA': 'MT6833', 'Samsung s5e8825': 'S5E8825', 'Qualcomm MSM8974AC': 'MSM8974AC',
    'Google Tensor G3': 'TENSOR G3', 'Spreadtrum SC9863A': 'SC9863A', 'Mediatek MTK6582M': 'MT6582', Unknown: null,
  };
  for (const [raw, code] of Object.entries(cases)) assert.equal(socCode(raw), code, raw);
});

test('normalises GPU names so that every source compares equal', () => {
  assert.deepEqual(parseGpu('4x ARM Mali G68 (1000 MHz)'), { gpu: 'Mali-G68', gpuCores: 4, gpuMHz: 1000 });
  assert.equal(gpuKey('Qualcomm, Adreno (TM) 740, OpenGL ES 3.2'), gpuKey('Adreno 740'));
  assert.equal(gpuKey('Mali-G715-Immortalis MC11'), gpuKey('Mali-G715'));
  assert.equal(gpuKey('ANGLE (Samsung, Xclipse 940)'), gpuKey('Xclipse 940'));
  assert.notEqual(gpuKey('Adreno 730'), gpuKey('Adreno 740'));
});

test('small parsers', () => {
  assert.deepEqual(parseRam('7399-11602MB'), [7399, 11602]);
  assert.deepEqual(parseRam('512MB'), [512, 512]);
  assert.equal(parseRam('0MB'), null);
  assert.deepEqual(parseRam('0-3038MB'), [3038, 3038]);
  assert.equal(portrait('2992x1344'), '1344x2992');
  assert.deepEqual(parseClusters('1xX3@3.2+3xA510'), [{ count: 1, core: 'Cortex-X3', ghz: 3.2 }, { count: 3, core: 'Cortex-A510' }]);
  assert.deepEqual(parseCsv('a,"b ""x"", c"\r\n1,2\r\n'), [['a', 'b "x", c'], ['1', '2']]);
});

test('Android records are well-formed and unique', () => {
  const seen = new Set();
  for (const d of db.android) {
    const key = `${d.brand}|${d.codename}`;
    assert.ok(d.brand && d.codename && d.names?.length, key);
    assert.ok(!seen.has(key), `duplicate ${key}`);
    seen.add(key);
    if (d.form) assert.match(d.form, /^(phone|tablet)$/);
    if (d.ram) assert.ok(d.ram[0] <= d.ram[1] && d.ram[0] > 100, key);
    for (const s of d.screens ?? []) assert.match(s, /^\d+x\d+$/);
  }
  assert.ok(db.android.length > 35_000);
});

test('no control characters or broken encoding in names', () => {
  // eslint-disable-next-line no-control-regex
  const bad = db.android.filter((d) => /[\u0000-\u001f\ufffd]/.test([...(d.names ?? []), ...(d.models ?? [])].join('')));
  assert.deepEqual(bad.map((d) => d.codename), []);
});

test('Apple records are complete and geometrically consistent', () => {
  for (const d of db.apple) {
    assert.match(d.id, /^(iPhone|iPad|iPod)\d+,\d+$/);
    assert.ok(d.os, `${d.id} has no iOS range`);
    const [w, h] = d.px.split('x').map(Number);
    const [pw, ph] = d.pt.split('x').map(Number);
    // Aspect ratio must agree between points and pixels.
    assert.ok(Math.abs(w / h - pw / ph) < 0.005, `${d.id} aspect ratio`);
    // ppi must agree with resolution and diagonal (published diagonals are rounded).
    assert.ok(Math.abs(Math.hypot(w, h) / d.ppi - d.inch) < 0.17, `${d.id}: ${Math.hypot(w, h) / d.ppi} vs ${d.inch} inch`);
  }
  const missing = db.apple.filter((d) => !d.ram).map((d) => d.id);
  assert.deepEqual(missing, ['iPad19,1', 'iPad19,2'], 'only devices with unpublished RAM may lack it');
});

test('every phone and tablet known to AppleDB has curated specs', () => {
  for (const id of ['iPhone1,1', 'iPhone10,6', 'iPhone16,2', 'iPhone18,4', 'iPhone19,4', 'iPad16,3']) assert.ok(db.lookup(id).length, id);
});

test('SoC table: sane core counts, no code used twice', () => {
  const seen = new Set();
  for (const s of db.soc) {
    assert.ok([1, 2, 4, 6, 7, 8, 9, 10].includes(s.cores), `${s.code} has ${s.cores} cores`);
    assert.ok(s.year >= 2009 && s.year <= new Date().getFullYear() + 1, s.code);
    for (const c of s.clusters) if (c.ghz) assert.ok(c.ghz >= 0.5 && c.ghz <= 5.5, `${s.code} ${c.ghz}`);
    for (const c of [s.code, ...(s.aliases ?? [])]) {
      assert.ok(!seen.has(c), `${c} listed twice`);
      seen.add(c);
    }
  }
});

test('hand-written GPU column agrees with Google Play unless recorded as an alternative', () => {
  for (const d of db.android) {
    const soc = d.form && d.gpu && db.socOf(d);
    if (soc) assert.ok(gpuKey(soc.gpu) === gpuKey(d.gpu) || d.gpuAlt, `${d.codename}: ${d.gpu} vs ${soc.gpu}`);
  }
  // Known naming differences only. A new entry here means the table or the catalog is wrong.
  const odd = new Set(db.android.filter((d) => d.gpuAlt).map((d) => d.soc));
  const allowed = ['QM215', 'SM4635', 'SM6435', 'SM6450', 'SM6475', 'SM6650', 'SM7435', 'SM7550', 'SM7635', 'SM8845', 'HI3620', 'TEGRA 3 T30', 'TEGRA 4 T40'];
  assert.deepEqual([...odd].filter((c) => !allowed.includes(c)), []);
});

test('fingerprints parse, are release builds and carry their source', () => {
  assert.ok(db.fingerprints.length > 300);
  for (const f of db.fingerprints) {
    assert.ok(parseFingerprint(f.fingerprint), f.fingerprint);
    assert.match(f.source, /^LineageOS\/android_device_/);
  }
});

test('meta counts match the files', () => {
  assert.equal(db.meta.counts.android, db.android.length);
  assert.equal(db.meta.counts.apple, db.apple.length);
  assert.equal(db.meta.counts.fingerprints, db.fingerprints.length);
  assert.ok(db.meta.socCoverage > 0.9);
});

test('soc.json and cpu-parts.json are in sync with the CSV files', () => {
  const csv = csvObjects(RAW('curated/soc.csv'));
  assert.deepEqual(csv.map((r) => r.code).sort(), db.soc.map((s) => s.code).sort());
  assert.deepEqual(csvObjects(RAW('curated/arm-cpu-parts.csv')), db.cpuParts);
});
