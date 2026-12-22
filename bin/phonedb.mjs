#!/usr/bin/env node
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { checkImei, decodeApplePart, decodeSamsungModel, fingerprintWarnings, inspectSerial, openDatabase, parseFingerprint, parseUA, verifyAndroidDump, verifyBrowser } from '../src/index.mjs';
import { ANDROID_VERSION } from '../src/normalize.mjs';

const HELP = `phonedb - open database of Android and iOS phones

  phonedb <name | model code | codename | iPhone16,2 | A2849>
                                 look up a device
  phonedb ua "<user agent>"      explain a User-Agent
      --model SM-S918B --screen 384x824@3.75 --gpu "Adreno (TM) 740" --memory 8 --cores 8
  phonedb check <dump.txt | ->   compare a saved device dump with the database
  phonedb check --adb [serial]   the same, read directly from a connected phone (read-only)
      --adb-path <file>          use this adb instead of the one in PATH
  phonedb fingerprint <value>    split and check an Android build fingerprint
  phonedb serial <value> [brand] check a serial number format
  phonedb imei <value>           check an IMEI check digit
  phonedb stats                  size and date of the database

  --json    machine-readable output        --help    this text

Exit codes: 0 ok / consistent, 1 mismatch or emulator, 2 not found or unknown, 3 usage error`;

const args = process.argv.slice(2);
const flags = {};
const rest = [];
const VALUE = new Set(['model', 'screen', 'gpu', 'memory', 'cores', 'touch', 'adb-path', 'chrome']);
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) rest.push(args[i]);
  else {
    const key = args[i].slice(2);
    flags[key] = VALUE.has(key) ? args[++i] : true;
  }
}

function fail(message, code = 3) {
  console.error(message);
  process.exit(code);
}
const print = (rows) => {
  const width = Math.max(...rows.map(([k]) => k.length));
  for (const [k, v] of rows) if (v != null && v !== '') console.log(`  ${k.padEnd(width)}  ${v}`);
};
const range = (list, unit = '') => (list?.[0] === list?.at(-1) ? `${list?.[0]}${unit}` : `${list[0]}-${list.at(-1)}${unit}`);
const clusters = (soc) => soc?.clusters.map((c) => `${c.count}x ${c.core}${c.ghz ? ` ${c.ghz} GHz` : ''}`).join(' + ');

function show(db, d, query) {
  const p = db.profile(d, { model: d.models?.find((m) => m.toLowerCase() === String(query).toLowerCase()), chrome: flags.chrome });
  if (d.id) {
    console.log(`\n${d.name}  (${d.id})`);
    print([
      ['Released', d.released], ['Model numbers', d.models.join(', ')], ['Board', d.boards.join(', ')], ['Chip', `Apple ${d.soc}`.replace('Apple Samsung', 'Samsung')],
      ['CPU / GPU', [d.cpuCores && `${d.cpuCores}-core CPU`, d.gpuCores && `${d.gpuCores}-core GPU`].filter(Boolean).join(', ')],
      ['RAM', d.ram && `${d.ram >= 1024 ? `${d.ram / 1024} GB` : `${d.ram} MB`}`], ['Screen', `${d.px} px, ${d.inch}", ${d.ppi} ppi, ${d.panel}${d.hz ? `, ${d.hz} Hz` : ''}`],
      ['Browser sees', `${d.pt} @${d.scale}x`], ['System', d.os && `${d.os[0]} to ${d.os[1]}`], ['Safari UA', p.userAgents.safari], ['Note', d.note],
    ]);
    return;
  }
  const soc = db.socOf(d);
  console.log(`\n${[...new Set([d.maker ?? d.brand, d.names?.[0]])].filter(Boolean).join(' ')}  (${d.brand}/${d.codename})`);
  print([
    ['Also sold as', d.names?.slice(1).join(', ')], ['Model codes', d.models?.join(', ')], ['Type', d.form],
    ['Chip', soc ? `${soc.vendor} ${soc.name} (${d.soc})${soc.nm ? `, ${soc.nm} nm` : ''}` : d.socRaw ?? d.soc], ['CPU', clusters(soc)],
    ['GPU', d.gpu && `${d.gpu}${d.gpuCores ? ` MP${d.gpuCores}` : ''}${d.gpuMHz ? `, ${d.gpuMHz} MHz` : ''}`], ['RAM', d.ram && range(d.ram, ' MB')],
    ['Screen', d.screens && `${d.screens.join(', ')} px, ${d.dpi?.join('/')} dpi`], ['Browser sees', p.screen?.map((s) => `${s.css} @${s.devicePixelRatio}x`).join(', ')],
    ['Android', d.sdk && `${range(d.sdk.map((v) => ANDROID_VERSION[v] ?? v))} (API ${range(d.sdk)})`], ['ABI', d.abis?.join(', ')], ['OpenGL ES', d.gles],
    ['Chrome UA', p.userAgents?.chrome], ['WebView UA', p.userAgents?.webview], ['Fingerprint', p.fingerprints?.[0]],
  ]);
  if (!d.form) console.log('  (identity only: this device is not in the Play hardware catalog)');
}

const MARK = { pass: 'ok  ', fail: 'FAIL', warn: 'warn', info: 'info', emulator: 'EMU ' };
function showReport(r) {
  const d = r.device;
  console.log(`\nVerdict: ${r.verdict.toUpperCase()}${d ? `  ${d.name ?? `${d.maker ?? d.brand} ${d.names?.[0]}`}` : ''}`);
  for (const c of r.checks) {
    const text = c.expected != null && c.status !== 'pass' ? `${c.actual} (expected ${c.expected})` : c.actual ?? '';
    console.log(`  ${MARK[c.status]}  ${c.id.padEnd(20)} ${text}${c.note ? `  - ${c.note}` : ''}`);
  }
  if (!d && r.candidates?.length) console.log(`  Candidates: ${r.candidates.map((c) => c.name ?? c.names?.[0]).join(', ')}`);
  if (r.verdict === 'consistent') console.log('\n  Values reported by a phone can be faked. Consistent does not mean certified genuine.');
}
const code = (verdict) => ({ consistent: 0, mismatch: 1, emulator: 1 })[verdict] ?? 2;

function readAdb(serial) {
  const adb = flags['adb-path'] ?? 'adb';
  const script = 'getprop; cat /proc/cpuinfo; cat /proc/meminfo | head -n 1; wm size; wm density; dumpsys SurfaceFlinger | grep GLES';
  const res = spawnSync(adb, [...(serial ? ['-s', serial] : []), 'shell', script], { encoding: 'utf8', maxBuffer: 32 << 20, timeout: 30_000 });
  if (res.error?.code === 'ENOENT') fail('adb was not found. Install Android platform-tools or pass --adb-path.');
  if (!res.stdout) fail(res.stderr?.trim() || 'adb returned nothing.');
  return res.stdout;
}

const output = (value, text) => (flags.json ? console.log(JSON.stringify(value, null, 2)) : text());

if (flags.help || !rest.length) {
  console.log(HELP);
  process.exit(flags.help ? 0 : 3);
}

const [cmd, ...params] = rest;
switch (cmd) {
  case 'ua': {
    if (!params[0]) fail('Usage: phonedb ua "<user agent>"');
    const m = flags.screen?.match(/^(\d+)x(\d+)(?:@([\d.]+))?$/);
    if (flags.screen && !m) fail('--screen must look like 384x824@3.75');
    const signals = {
      userAgent: params[0], model: flags.model, webgl: flags.gpu,
      ...(m ? { screenWidth: Number(m[1]), screenHeight: Number(m[2]), devicePixelRatio: m[3] ? Number(m[3]) : undefined } : {}),
      ...(flags.memory ? { deviceMemory: Number(flags.memory) } : {}), ...(flags.cores ? { hardwareConcurrency: Number(flags.cores) } : {}), ...(flags.touch ? { maxTouchPoints: Number(flags.touch) } : {}),
    };
    const report = verifyBrowser(openDatabase(), signals);
    output(report, () => {
      const ua = parseUA(params[0]);
      print([['System', [ua.os, ua.osVersion].filter(Boolean).join(' ')], ['Model', ua.model], ['Browser', [ua.browser, ua.browserVersion].filter(Boolean).join(' ')], ['WebView', ua.webview ? 'yes' : null], ['Note', ua.notes.join(' ')]]);
      showReport(report);
    });
    process.exitCode = code(report.verdict);
    break;
  }
  case 'check': {
    if (!flags.adb && !params[0]) fail('Usage: phonedb check <dump.txt | -> or phonedb check --adb [serial]');
    if (!flags.adb && params[0] !== '-' && !fs.existsSync(params[0])) fail(`File not found: ${params[0]}`);
    const text = flags.adb ? readAdb(params[0]) : fs.readFileSync(params[0] === '-' ? 0 : params[0], 'utf8');
    const report = verifyAndroidDump(openDatabase(), text);
    output(report, () => showReport(report));
    process.exitCode = code(report.verdict);
    break;
  }
  case 'fingerprint': {
    const parsed = parseFingerprint(params[0]);
    const warnings = fingerprintWarnings(params[0]);
    output({ parsed, warnings }, () => {
      if (parsed) print(Object.entries(parsed));
      console.log(warnings.length ? `  Warnings: ${warnings.join(', ')}` : '  Looks like a normal release build.');
    });
    process.exitCode = parsed ? (warnings.length ? 1 : 0) : 3;
    break;
  }
  case 'serial': {
    if (!params[0]) fail('Usage: phonedb serial <value> [brand]');
    const s = inspectSerial(params[0], params[1]);
    output(s, () => print([['Status', s.status], ['Format', s.format], ['Made', s.made?.join(' or ')], ...s.notes.map((n) => ['Note', n])]));
    process.exitCode = /placeholder|invalid/.test(s.status) ? 1 : 0;
    break;
  }
  case 'imei': {
    const r = checkImei(params[0]);
    output(r, () => console.log(`  ${r.valid ? 'Valid format' : 'Invalid'}: ${r.reason}`));
    process.exitCode = r.valid ? 0 : 1;
    break;
  }
  case 'stats': {
    const { meta } = openDatabase();
    output(meta, () => print([['Updated', meta.updated], ...Object.entries(meta.counts).map(([k, v]) => [k, String(v)]), ['SoC coverage', `${(meta.socCoverage * 100).toFixed(1)}%`]]));
    break;
  }
  default: {
    const query = rest.join(' ');
    const db = openDatabase();
    const exact = db.lookup(query);
    const hits = exact.length ? exact : db.search(query, 10);
    const named = hits.filter((d) => [d.name, ...(d.names ?? [])].some((n) => n?.toLowerCase() === query.toLowerCase()));
    const found = !exact.length && named.length === 1 ? named : hits;
    const extra = decodeApplePart(query) ?? decodeSamsungModel(query);
    output({ query, ...(extra ? { code: extra } : {}), devices: found.map((d) => ({ ...d, profile: db.profile(d) })) }, () => {
      if (extra) print(Object.entries(extra).filter(([, v]) => v));
      if (exact.length || found.length === 1) for (const d of found.slice(0, 8)) show(db, d, query);
      else if (found.length) for (const d of found) console.log(`  ${(d.id ?? `${d.brand}/${d.codename}`).padEnd(28)} ${d.name ?? d.names?.join(', ')}`);
      if (exact.length > 8) console.log(`\n  ... and ${exact.length - 8} more devices with this code`);
      if (!found.length && !extra) console.error(`No device matches "${query}".`);
    });
    if (!found.length && !extra) process.exitCode = 2;
  }
}
