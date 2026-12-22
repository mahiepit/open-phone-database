// Compares what a phone reports about itself with what the database knows about that model.
//
// Verdicts:
//   consistent   every value that could be checked agrees with the claimed model
//   mismatch     at least one value contradicts the claimed model
//   emulator     emulator or generic system image
//   unknown      the model is not in the database, or too little was reported
//
// Everything here is self-reported and can be faked on a rooted device. "consistent" is
// not proof; Play Integrity, Key Attestation and App Attest are the cryptographic checks.
import { gpuKey, portrait, socCode } from './normalize.mjs';
import { fingerprintWarnings, parseFingerprint } from './fingerprint.mjs';
import { deviceMemoryFor, parseUA } from './ua.mjs';
import { inspectSerial } from './serial.mjs';

const same = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
const EMULATOR = /ranchu|goldfish|vbox|genymotion|bluestacks|\bnox(player)?\b|ldplayer|android sdk built for|emulator|sdk_gphone|google_sdk|cuttlefish|waydroid/i;
const SOFT_GPU = /swiftshader|llvmpipe|emulator opengl|virgl|bluestacks|angle \((nvidia|intel|amd|microsoft)|geforce (rtx|gtx|gt |mx|\d)|radeon|intel\(r\)/i;

class Report {
  checks = [];
  add(id, status, expected, actual, note) {
    this.checks.push({ id, status, ...(expected != null ? { expected } : {}), ...(actual != null ? { actual } : {}), ...(note ? { note } : {}) });
  }
  finish(device, extra = {}) {
    const has = (s) => this.checks.some((c) => c.status === s);
    const passed = this.checks.filter((c) => c.status === 'pass').length;
    const verdict = has('emulator') ? 'emulator' : has('fail') ? 'mismatch' : device && passed >= 2 ? 'consistent' : 'unknown';
    return { verdict, device: device ?? null, checks: this.checks, ...extra };
  }
}

/** Parse the output of scripts/collect.sh, plain `getprop`, or both mixed with other commands. */
export function parseDump(text) {
  const src = String(text).replace(/\r/g, '');
  const props = {};
  for (const m of src.matchAll(/^\[([^\]]+)\]: \[(.*?)\]$/gms)) props[m[1]] = m[2];
  const parts = [...src.matchAll(/CPU implementer\s*:\s*(0x[0-9a-f]+)[\s\S]*?CPU part\s*:\s*(0x[0-9a-f]+)/gi)].map((m) => [m[1].toLowerCase(), m[2].toLowerCase()]);
  const mem = src.match(/MemTotal:\s*(\d+)\s*kB/);
  return {
    props,
    cpu: parts,
    ramMB: mem ? Math.round(Number(mem[1]) / 1024) : null,
    size: src.match(/Physical size:\s*(\d+x\d+)/)?.[1] ?? null,
    density: Number(src.match(/Physical density:\s*(\d+)/)?.[1]) || null,
    gles: src.match(/GLES:\s*(.+)/)?.[1]?.trim() ?? null,
  };
}

/** Small brands reuse model codes, so several phones can match equally well. `ties` holds all of them. */
function pickDevice(db, { model, codename, brand }) {
  const byModel = db.models.get(String(model ?? '').trim().toLowerCase())?.filter((d) => !d.id) ?? [];
  const byCode = db.codenames.get(String(codename ?? '').trim().toLowerCase()) ?? [];
  const rank = (d) =>
    (byModel.includes(d) ? 4 : 0) + (codename && same(d.codename, codename) ? 4 : 0) + (brand && (same(d.brand, brand) || same(d.maker, brand)) ? 2 : 0);
  const all = [...new Set([...byModel, ...byCode])].sort((a, b) => rank(b) - rank(a) || Number(!!b.form) - Number(!!a.form));
  return { device: all[0] ?? null, ties: all.filter((d) => rank(d) === rank(all[0])), byModel, byCode };
}

/** Compare with every equally likely phone and keep the best fit: fewest contradictions, then most matches. */
function bestFit(devices, compare) {
  let best = null;
  for (const device of devices) {
    const r = new Report();
    compare(r, device);
    const count = (s) => r.checks.filter((c) => c.status === s).length;
    const score = count('pass') - 100 * count('fail');
    if (!best || score > best.score) best = { device, checks: r.checks, score };
  }
  return best;
}

function checkRam(r, device, mb) {
  if (!mb || !device.ram) return;
  const [lo, hi] = device.ram;
  const text = lo === hi ? `${lo} MB` : `${lo}-${hi} MB`;
  if (mb >= lo * 0.9 && mb <= hi * 1.1) r.add('ram', 'pass', text, `${mb} MB`);
  else if (mb < lo * 0.75) r.add('ram', 'fail', text, `${mb} MB`, 'Much less memory than any known variant.');
  else r.add('ram', 'warn', text, `${mb} MB`, 'Outside the recorded range; may be a variant that is not listed yet.');
}

function checkGpu(r, device, actual) {
  if (!actual || !device.gpu) return;
  const got = gpuKey(actual);
  const want = [device.gpu, device.gpuAlt].filter(Boolean);
  if (want.some((g) => gpuKey(g) === got)) return r.add('gpu', 'pass', device.gpu, actual);
  // Browsers may hide the exact model, for example "Adreno (TM) 7xx" or plain "Mali".
  const family = (s) => /adreno|mali|xclipse|powervr|apple/i.exec(s)?.[0].toLowerCase();
  if (!/\d{3}|[GT]\d{2}/.test(actual) && family(actual) === family(device.gpu)) return r.add('gpu', 'info', device.gpu, actual, 'Only the GPU family is visible.');
  if (/^adreno \d(series|xx)/i.test(device.gpu)) return r.add('gpu', 'info', device.gpu, actual);
  // A name that no rule recognises proves nothing either way.
  if (!/^(adreno\d|mali-|xclipse\d|powervr-|vivante-|apple$)/.test(got ?? '')) return r.add('gpu', 'info', want.join(' / '), actual, 'Unrecognised GPU name.');
  r.add('gpu', 'fail', want.join(' / '), actual);
}

function compareHardware(db, r, device, dump) {
  const p = dump.props;
  const hw = socCode(p['ro.soc.model']);
  const known = db.socs.get(hw)?.code ?? hw;
  if (hw && device.soc) {
    const catalogKnows = db.socs.has(hw) && db.socs.has(device.soc);
    if (known === device.soc) r.add('soc', 'pass', device.soc, p['ro.soc.model']);
    else r.add('soc', catalogKnows ? 'fail' : 'warn', device.soc, p['ro.soc.model'], catalogKnows ? undefined : 'One of the two chip names is not in the SoC table.');
  }
  const soc = db.socOf(device);
  if (dump.cpu.length && soc) {
    const cores = new Map(db.cpuParts.map((c) => [`${c.implementer}:${c.part}`, c.core]));
    const seen = dump.cpu.map(([i, c]) => cores.get(`${i}:${c}`) ?? `${i}:${c}`);
    const base = (c) => c.replace(/^(Krait|Kryo|Denver).*/, '$1').replace('Exynos M2', 'Exynos M1');
    const want = new Set(soc.clusters.map((c) => base(c.core)));
    const strange = [...new Set(seen)].filter((c) => !c.startsWith('0x') && !want.has(base(c)));
    const list = [...new Set(soc.clusters.map((c) => c.core))].join(' + ');
    r.add('cpu-cores', strange.length ? 'fail' : seen.some((c) => c.startsWith('0x')) ? 'info' : 'pass', list, [...new Set(seen)].join(' + '));
    // Idle cores can be offline, so fewer than expected proves nothing.
    if (dump.cpu.length > soc.cores) r.add('cpu-count', 'fail', String(soc.cores), String(dump.cpu.length));
    else r.add('cpu-count', dump.cpu.length === soc.cores ? 'pass' : 'info', String(soc.cores), String(dump.cpu.length));
  }
  checkGpu(r, device, dump.gles && !SOFT_GPU.test(dump.gles) ? dump.gles.split(',')[1]?.trim() ?? dump.gles : null);
  checkRam(r, device, dump.ramMB);
  if (dump.size && device.screens) {
    const got = portrait(dump.size);
    r.add('screen', device.screens.includes(got) ? 'pass' : 'warn', device.screens.join(', '), got, device.screens.includes(got) ? undefined : 'Foldables and phones with adjustable resolution can differ.');
  }
  const sdk = Number(p['ro.build.version.sdk']);
  if (sdk && device.sdk && sdk < device.sdk[0]) r.add('sdk', 'warn', `>= ${device.sdk[0]}`, String(sdk), 'Older Android than any recorded build for this phone.');
}

/** Full check from an adb dump. */
export function verifyAndroidDump(db, input) {
  const dump = typeof input === 'string' ? parseDump(input) : input;
  const p = dump.props;
  const get = (...keys) => keys.map((k) => p[k]).find(Boolean);
  const model = get('ro.product.model', 'ro.product.vendor.model', 'ro.product.system.model');
  const codename = get('ro.product.device', 'ro.product.vendor.device', 'ro.build.product');
  const brand = get('ro.product.brand', 'ro.product.vendor.brand');
  const fingerprint = get('ro.build.fingerprint', 'ro.vendor.build.fingerprint', 'ro.system.build.fingerprint');
  const r = new Report();

  const markers = [p['ro.kernel.qemu'] === '1' && 'ro.kernel.qemu=1', p['ro.boot.qemu'] === '1' && 'ro.boot.qemu=1', ...[p['ro.hardware'], model, codename, p['ro.product.name'], p['ro.board.platform']].filter((v) => v && EMULATOR.test(v))].filter(Boolean);
  if (markers.length) r.add('emulator', 'emulator', null, markers.join(', '));
  if (dump.gles && SOFT_GPU.test(dump.gles)) r.add('gpu-host', 'emulator', null, dump.gles, 'Desktop or software renderer.');

  const picked = pickDevice(db, { model, codename, brand });
  const { byModel, byCode } = picked;
  const fit = bestFit(picked.ties, (report, d) => compareHardware(db, report, d, dump));
  const device = fit?.device ?? null;
  if (!device) r.add('model', 'info', null, [brand, model, codename].filter(Boolean).join(' / ') || 'nothing reported', 'Not in the database. New, regional or uncertified devices can be missing.');
  else if (model && codename) {
    if (byModel.some((d) => same(d.codename, codename))) r.add('model', 'pass', `${device.brand} ${device.names?.[0] ?? ''}`.trim(), `${model} / ${codename}`);
    else if (byModel.length && byCode.length) r.add('model', 'fail', `${model} is ${byModel.map((d) => d.codename).slice(0, 4).join(', ')}`, `${model} / ${codename}`, 'Model code and codename belong to different phones.');
    else r.add('model', 'warn', device.codename, `${model} / ${codename}`, 'Only one of model code and codename is known.');
  }

  const fp = parseFingerprint(fingerprint);
  if (fingerprint) {
    const bad = fingerprintWarnings(fingerprint);
    if (bad.includes('generic-or-emulator')) r.add('fingerprint', 'emulator', null, fingerprint);
    else if (bad.includes('malformed')) r.add('fingerprint', 'fail', 'brand/product/device:release/id/incremental:type/tags', fingerprint);
    else if (bad.length) r.add('fingerprint', 'warn', 'user/release-keys', fingerprint, 'Custom ROM or engineering build.');
    if (fp && !bad.includes('generic-or-emulator')) {
      if (brand && !same(fp.brand, brand)) r.add('fingerprint-brand', 'warn', brand, fp.brand);
      if (codename && fp.device && !same(fp.device, codename)) {
        // Samsung GSI-based builds use "essi", "qssi" or "mssi" as the device part.
        const shared = /^(essi|qssi|mssi|gssi|miproduct|missi|.*_64)/i.test(fp.device);
        r.add('fingerprint-device', shared ? 'info' : 'warn', codename, fp.device, shared ? 'Shared system image.' : undefined);
      } else if (codename) r.add('fingerprint-device', 'pass', codename, fp.device);
      const release = p['ro.build.version.release'];
      if (release && !same(fp.release, release)) r.add('fingerprint-release', 'warn', release, fp.release, 'The fingerprint belongs to another Android version, typical of a custom ROM.');
    }
  }
  const buildType = p['ro.build.type'];
  if (buildType && buildType !== 'user') r.add('build-type', 'warn', 'user', buildType, 'Not a retail build: custom ROM or engineering firmware.');

  if (fit) r.checks.push(...fit.checks);

  const serial = get('ro.serialno', 'ro.boot.serialno');
  if (serial) {
    const s = inspectSerial(serial, brand);
    r.add('serial', s.status === 'placeholder' ? 'warn' : 'info', null, s.format ? `${s.status}: ${s.format}` : s.status, s.notes[0]);
  }
  return r.finish(device, { claimed: { brand, model, codename, fingerprint } });
}

function compareBrowser(db, r, device, s) {
  if (s.webgl && !SOFT_GPU.test(s.webgl)) checkGpu(r, device, s.webgl);
  if (s.screenWidth && s.devicePixelRatio && device.screens) {
    const [w, h] = [s.screenWidth, s.screenHeight].map((v) => v * s.devicePixelRatio).sort((a, b) => a - b);
    const ok = device.screens.some((k) => {
      const [a, b] = k.split('x').map(Number);
      return Math.abs(a / b - w / h) < 0.02 && w <= a * 1.02;
    });
    r.add('screen', ok ? 'pass' : 'warn', device.screens.join(', '), `${Math.round(w)}x${Math.round(h)}`, ok ? undefined : 'Browser zoom and display size settings also change this value.');
  }
  if (s.deviceMemory != null && device.ram) {
    const lo = Math.min(deviceMemoryFor(device.ram[0]), deviceMemoryFor(device.ram[0], { modern: false }));
    const hi = deviceMemoryFor(device.ram[1]);
    r.add('memory', s.deviceMemory >= lo && s.deviceMemory <= hi ? 'pass' : 'warn', lo === hi ? `${lo} GB` : `${lo}-${hi} GB`, `${s.deviceMemory} GB`);
  }
  const soc = db.socOf(device);
  if (s.hardwareConcurrency && soc) r.add('cpu-count', s.hardwareConcurrency === soc.cores ? 'pass' : s.hardwareConcurrency > soc.cores ? 'fail' : 'warn', String(soc.cores), String(s.hardwareConcurrency));
}

/** Check from values a web page can read. All fields are optional. */
export function verifyBrowser(db, s) {
  const r = new Report();
  const ua = parseUA(s.userAgent);
  const isTouchMac = ua.os === 'macOS' && s.maxTouchPoints > 1;
  if (s.webgl && SOFT_GPU.test(s.webgl) && (ua.os === 'Android' || ua.os === 'iOS')) r.add('gpu-host', 'emulator', null, s.webgl, 'Desktop or software renderer behind a phone User-Agent.');

  if (ua.os === 'iOS' || ua.os === 'iPadOS' || isTouchMac) {
    const size = s.screenWidth && portrait(`${s.screenWidth}x${s.screenHeight}`);
    const type = ua.os === 'iOS' ? /^(iPhone|iPod)/ : /^iPad/;
    const candidates = size ? db.apple.filter((d) => type.test(d.type) && portrait(d.pt) === size && (!s.devicePixelRatio || d.scale === Math.round(s.devicePixelRatio))) : [];
    const os = ua.osVersion && !isTouchMac ? Number(ua.osVersion.split('.')[0]) : null;
    const fits = os ? candidates.filter((d) => d.os && Number(d.os[1].split('.')[0]) >= os && Number(d.os[0].split('.')[0]) <= os) : candidates;
    if (size) {
      if (fits.length) r.add('screen', 'pass', null, `${size} @${s.devicePixelRatio ?? '?'}x`, `${fits.length} matching models`);
      else r.add('screen', 'warn', 'a known iPhone or iPad size', `${size} @${s.devicePixelRatio ?? '?'}x`, 'Display Zoom also changes this value.');
    }
    if (s.webgl) r.add('gpu', gpuKey(s.webgl) === 'apple' ? 'pass' : 'fail', 'Apple GPU', s.webgl);
    if (s.maxTouchPoints != null) r.add('touch', s.maxTouchPoints === 5 ? 'pass' : 'fail', '5', String(s.maxTouchPoints));
    if (s.deviceMemory != null) r.add('engine', 'fail', 'no navigator.deviceMemory in WebKit', String(s.deviceMemory), 'Every iOS browser uses WebKit in most regions; this looks like Chromium.');
    return r.finish(fits.length === 1 ? fits[0] : null, { ua, candidates: fits, ...(fits.length && !r.checks.some((c) => /fail|emulator/.test(c.status)) ? { verdict: 'consistent' } : {}) });
  }

  if (ua.os !== 'Android') return r.finish(null, { ua, candidates: [] });
  const model = s.model || ua.model;
  const { ties, byModel } = pickDevice(db, { model });
  const fit = bestFit(ties, (report, d) => compareBrowser(db, report, d, s));
  const device = fit?.device ?? null;
  if (s.model && ua.model && !same(s.model, ua.model)) r.add('model-hints', 'fail', ua.model, s.model, 'User-Agent and client hints name different models.');
  if (!model) r.add('model', 'info', null, 'hidden', 'The User-Agent is reduced and no Sec-CH-UA-Model was provided.');
  else if (device) r.add('model', 'pass', device.names?.[0], model);
  else r.add('model', 'info', null, model, 'Not in the database.');
  if (fit) r.checks.push(...fit.checks);
  if (s.maxTouchPoints === 0) r.add('touch', 'fail', '>= 1', '0', 'A phone always has a touch screen.');
  if (s.platform && !/^(Linux (arm|aarch64)|Android)/i.test(s.platform)) r.add('platform', /x86|i686|Win|Mac/i.test(s.platform) ? 'fail' : 'warn', 'Linux armv8l / armv81 / aarch64', s.platform);
  return r.finish(device, { ua, candidates: byModel });
}
