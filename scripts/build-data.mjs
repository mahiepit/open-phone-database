// Builds data/*.json from the cached upstream files and the hand-written tables in data/curated.
//
//   node scripts/build-data.mjs            use .cache, download what is missing
//   node scripts/build-data.mjs --refresh  download everything again
import fs from 'node:fs';
import path from 'node:path';
import { CACHE, ROOT, SOURCES, download } from './sources.mjs';
import { csvObjects, gpuKey, parseClusters, parseCsv, parseGpu, parseRam, portrait, socCode } from '../src/normalize.mjs';

const DATA = path.join(ROOT, 'data');
const read = (f) => fs.readFileSync(f);
const cached = (name) => read(path.join(CACHE, SOURCES[name].file));
const curated = (f) => csvObjects(read(path.join(DATA, 'curated', f)).toString('utf8'));
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** Upstream names contain stray tabs, double spaces and trailing blanks. */
const clean = (s) => String(s ?? '').replace(/[\s\u0000-\u001f]+/g, ' ').trim();
const uniq = (list) => [...new Set(list.map(clean).filter(Boolean))];

/** Valid JSON with one record per line, so that git diffs stay readable. */
function writeLines(name, records) {
  fs.writeFileSync(path.join(DATA, name), `[\n${records.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
}

function buildSoc() {
  return curated('soc.csv')
    .map((r) => {
      const clusters = parseClusters(r.cpu);
      return {
        code: r.code,
        ...(r.aliases ? { aliases: r.aliases.split('|') } : {}),
        vendor: r.vendor,
        name: r.name,
        year: Number(r.year),
        ...(r.nm ? { nm: Number(r.nm) } : {}),
        cores: clusters.reduce((n, c) => n + c.count, 0),
        clusters,
        gpu: r.gpu,
      };
    })
    .sort((a, b) => cmp(a.code, b.code));
}

function buildAndroid(socs) {
  const bySoc = new Map(socs.map((s) => [s.code, s]));
  const alias = new Map(socs.flatMap((s) => [s.code, ...(s.aliases ?? [])].map((c) => [c, s.code])));
  const catalog = JSON.parse(cached('playCatalog'));
  const rows = parseCsv(cached('playDevices').toString('utf16le')).slice(1).map((r) => r.map(clean)).map(([brand, name, codename, model]) => ({ brand: brand || 'unknown', name: name || model, codename, model }));

  const byKey = new Map();
  const byCodename = new Map();
  const push = (map, key, row) => (map.get(key) ?? map.set(key, []).get(key)).push(row);
  for (const r of rows) {
    push(byKey, `${r.brand}|${r.codename}`.toLowerCase(), r);
    push(byCodename, r.codename, r);
  }

  // The Android emulator is on Google's list too, but it is not a phone.
  const emulator = /^(generic(_|$)|emu64|emulator)/i;
  const used = new Set();
  const out = new Map();
  for (const c of catalog) {
    let match = byKey.get(`${c.brand}|${c.device}`.toLowerCase()) ?? byKey.get(`${c.manufacturer}|${c.device}`.toLowerCase());
    if (!match) {
      // Fall back to the codename alone, but only when a single brand uses it.
      const same = byCodename.get(c.device) ?? [];
      match = new Set(same.map((r) => r.brand)).size === 1 ? same : [];
    }
    for (const r of match) used.add(r);
    if ((c.formFactor !== 'Phone' && c.formFactor !== 'Tablet') || emulator.test(c.device)) continue;

    const code = socCode(c.processorName);
    const soc = alias.get(code) ?? code;
    const rec = {
      brand: c.brand,
      ...(c.manufacturer !== c.brand ? { maker: c.manufacturer } : {}),
      codename: c.device,
      names: uniq([c.modelName, ...match.map((r) => r.name)]),
      models: uniq(match.map((r) => r.model)).sort(),
      form: c.formFactor.toLowerCase(),
      ...(soc ? { soc } : {}),
      ...(soc && c.processorName.toUpperCase() !== soc ? { socRaw: c.processorName } : {}),
      ...parseGpu(c.gpu),
      ram: parseRam(c.ram),
      screens: uniq(c.screenSizes.map(portrait)),
      dpi: c.screenDensities,
      abis: c.abis,
      sdk: c.sdkVersions,
      gles: c.openGlEsVersions.at(-1),
      src: match.length ? 'catalog+devices' : 'catalog',
    };
    // Play labels some newer Adreno parts by family. Keep the vendor name first and the Play name as an alternative.
    const vendorGpu = bySoc.get(soc)?.gpu;
    if (vendorGpu && rec.gpu && gpuKey(vendorGpu) !== gpuKey(rec.gpu)) {
      rec.gpuAlt = rec.gpu;
      rec.gpu = vendorGpu;
    }
    for (const k of Object.keys(rec)) if (rec[k] == null || (Array.isArray(rec[k]) && !rec[k].length)) delete rec[k];
    out.set(`${c.brand}|${c.device}`, rec);
  }

  // Older or rarer devices that only appear in the public device list: identity without specs.
  const notPhone = /_cheets$|chromebook|chromebox|\btv\b|android tv|google tv|set.?top|\bstb\b|projector|\bwatch\b|smart ?tv/i;
  const rest = new Map();
  for (const r of rows) {
    if (used.has(r) || !r.codename || notPhone.test(`${r.codename} ${r.name} ${r.model}`) || emulator.test(r.codename)) continue;
    push(rest, `${r.brand}|${r.codename}`, r);
  }
  for (const [key, list] of rest) {
    if (out.has(key)) continue;
    out.set(key, {
      brand: list[0].brand,
      codename: list[0].codename,
      names: uniq(list.map((r) => r.name)),
      models: uniq(list.map((r) => r.model)).sort(),
      src: 'devices',
    });
  }
  return [...out.values()].sort((a, b) => cmp(a.brand.toLowerCase(), b.brand.toLowerCase()) || cmp(a.codename, b.codename) || cmp(a.brand, b.brand));
}

const versionKey = (v) => v.split('.').reduce((n, x, i) => n + Number(x) * 1000 ** (3 - i), 0);

function buildApple() {
  const first = (x) => (Array.isArray(x) ? x[0] : x);
  const list = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);

  const os = new Map();
  for (const o of JSON.parse(cached('appleOs'))) {
    if (!/^(iOS|iPadOS|iPhone OS|iPhone Software)$/.test(o.osStr) || o.beta || o.rc || o.internal || !/^\d+(\.\d+)*$/.test(o.version)) continue;
    for (const id of o.deviceMap ?? []) {
      const e = os.get(id) ?? os.set(id, { min: o.version, max: o.version }).get(id);
      if (versionKey(o.version) < versionKey(e.min)) e.min = o.version;
      if (versionKey(o.version) > versionKey(e.max)) e.max = o.version;
    }
  }

  const spec = new Map();
  for (const r of curated('apple.csv')) for (const id of r.ids.split(' ')) spec.set(id.replace('.', ','), r);

  const out = [];
  for (const d of JSON.parse(cached('appleDevices'))) {
    if (!/^(iPhone|iPod touch|iPad.*)$/.test(d.type) || !d.released?.length || /^Unreleased/.test(d.name)) continue;
    for (const id of list(d.identifier).length ? list(d.identifier) : [d.key]) {
      const s = spec.get(id);
      if (!s) {
        console.warn(`no curated specs for ${id} (${d.name})`);
        continue;
      }
      const v = os.get(id);
      out.push({
        id,
        name: d.name,
        type: d.type.startsWith('iPad') ? 'iPad' : d.type,
        released: first(d.released),
        soc: d.soc,
        arch: d.arch,
        boards: list(d.board),
        models: list(d.model),
        ...(d.cpid ? { cpid: d.cpid } : {}),
        px: s.px,
        pt: s.pt,
        scale: Number(s.scale),
        ppi: Number(s.ppi),
        inch: Number(s.inch),
        ...(s.hz ? { hz: Number(s.hz) } : {}),
        panel: s.panel,
        ...(s.ramMB ? { ram: Number(s.ramMB) } : {}),
        ...(s.cpu ? { cpuCores: Number(s.cpu) } : {}),
        ...(s.gpu ? { gpuCores: Number(s.gpu) } : {}),
        ...(v ? { os: [v.min, v.max] } : {}),
        ...(s.note ? { note: s.note } : {}),
      });
    }
  }
  return out.sort((a, b) => cmp(a.released, b.released) || cmp(a.id, b.id));
}

const refresh = process.argv.includes('--refresh');
await download({ force: refresh });

const soc = buildSoc();
const android = buildAndroid(soc);
const apple = buildApple();

const old = path.join(DATA, 'meta.json');
if (fs.existsSync(old)) {
  const prev = JSON.parse(read(old)).counts;
  if (android.length < prev.android * 0.95 || apple.length < prev.apple) {
    throw new Error(`refusing to shrink the database: android ${prev.android} -> ${android.length}, apple ${prev.apple} -> ${apple.length}`);
  }
}

writeLines('soc.json', soc);
writeLines('android.json', android);
writeLines('apple.json', apple);
writeLines('cpu-parts.json', curated('arm-cpu-parts.csv'));

const fpFile = path.join(DATA, 'fingerprints.json');
if (!fs.existsSync(fpFile)) fs.writeFileSync(fpFile, '[]\n');
const known = new Set(soc.map((s) => s.code));
const withSpecs = android.filter((d) => d.form);
const meta = {
  updated: new Date().toISOString().slice(0, 10),
  chromeStable: JSON.parse(cached('chrome')).versions[0].version,
  counts: {
    android: android.length,
    androidWithSpecs: withSpecs.length,
    androidModels: new Set(android.flatMap((d) => d.models ?? [])).size,
    androidBrands: new Set(android.map((d) => d.brand.toLowerCase())).size,
    apple: apple.length,
    soc: soc.length,
    fingerprints: JSON.parse(read(fpFile)).length,
  },
  socCoverage: Number((withSpecs.filter((d) => known.has(d.soc)).length / withSpecs.length).toFixed(3)),
};
fs.writeFileSync(old, `${JSON.stringify(meta, null, 2)}\n`);
console.log(meta);
