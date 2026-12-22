import test from 'node:test';
import assert from 'node:assert/strict';
import {
  androidUserAgents, appleUserAgents, checkImei, decodeApplePart, decodeSamsungModel, deviceMemoryFor, fingerprintWarnings,
  inspectSerial, openDatabase, parseDump, parseFingerprint, parseUA, verifyAndroidDump, verifyBrowser,
} from '../src/index.mjs';

const db = openDatabase();

/** Synthetic dump in the format that scripts/collect.sh prints. */
function dump(props, { parts = [], ram, size, gles } = {}) {
  return [
    ...Object.entries(props).map(([k, v]) => `[${k}]: [${v}]`),
    ...parts.map(([imp, part], i) => `processor\t: ${i}\nCPU implementer\t: ${imp}\nCPU part\t: ${part}\n`),
    ram && `MemTotal:       ${ram * 1024} kB`, size && `Physical size: ${size}`, gles && `GLES: ${gles}`,
  ].filter(Boolean).join('\n');
}
const S23U = {
  'ro.product.brand': 'samsung', 'ro.product.model': 'SM-S918B', 'ro.product.device': 'dm3q', 'ro.soc.model': 'SM8550', 'ro.build.type': 'user',
  'ro.build.version.release': '14', 'ro.build.version.sdk': '34', 'ro.build.fingerprint': 'samsung/dm3qxxx/dm3q:14/UP1A.231005.007/S918BXXS3BXA1:user/release-keys',
};
const CPU_8GEN2 = [...Array(3).fill(['0x41', '0xd46']), ...Array(2).fill(['0x41', '0xd4d']), ...Array(2).fill(['0x41', '0xd47']), ['0x41', '0xd4e']];
const status = (r, id) => r.checks.find((c) => c.id === id)?.status;

test('a genuine phone is consistent', () => {
  const r = verifyAndroidDump(db, dump(S23U, { parts: CPU_8GEN2, ram: 11200, size: '1440x3088', gles: 'Qualcomm, Adreno (TM) 740, OpenGL ES 3.2 V@0676' }));
  assert.equal(r.verdict, 'consistent');
  assert.equal(r.device.codename, 'dm3q');
  for (const id of ['model', 'soc', 'cpu-cores', 'cpu-count', 'gpu', 'ram', 'screen']) assert.equal(status(r, id), 'pass', id);
});

test('a clone with a cheap chip behind a flagship name is a mismatch', () => {
  const r = verifyAndroidDump(db, dump({ ...S23U, 'ro.soc.model': 'MT6580' }, { parts: Array(4).fill(['0x41', '0xc07']), ram: 1900, size: '720x1560', gles: 'ARM, Mali-400 MP, OpenGL ES 2.0' }));
  assert.equal(r.verdict, 'mismatch');
  for (const id of ['soc', 'cpu-cores', 'gpu', 'ram']) assert.equal(status(r, id), 'fail', id);
});

test('model code and codename of different phones is a mismatch', () => {
  const r = verifyAndroidDump(db, dump({ ...S23U, 'ro.product.device': 'husky' }));
  assert.equal(status(r, 'model'), 'fail');
});

test('emulators are recognised', () => {
  const r = verifyAndroidDump(db, dump({
    'ro.product.brand': 'google', 'ro.product.model': 'sdk_gphone64_x86_64', 'ro.product.device': 'emu64xa', 'ro.hardware': 'ranchu', 'ro.kernel.qemu': '1',
    'ro.build.fingerprint': 'google/sdk_gphone64_x86_64/emu64xa:14/UE1A.230829.036/10945196:userdebug/dev-keys',
  }));
  assert.equal(r.verdict, 'emulator');
  const spoofed = verifyAndroidDump(db, dump(S23U, { gles: 'Google (NVIDIA Corporation), Android Emulator OpenGL ES Translator, OpenGL ES 3.1' }));
  assert.equal(spoofed.verdict, 'emulator');
});

test('a custom ROM on real hardware warns but stays consistent', () => {
  const note9 = {
    'ro.product.brand': 'samsung', 'ro.product.model': 'SM-N960F', 'ro.product.device': 'crownlte', 'ro.build.version.release': '13', 'ro.build.version.sdk': '33', 'ro.build.type': 'userdebug',
    'ro.build.fingerprint': db.fingerprints.find((f) => f.codename === 'crownlte').fingerprint,
  };
  const r = verifyAndroidDump(db, dump(note9, { parts: [...Array(4).fill(['0x41', '0xd05']), ...Array(4).fill(['0x53', '0x002'])], ram: 5619, size: '1440x2960', gles: 'ARM, Mali-G72, OpenGL ES 3.2' }));
  assert.equal(r.verdict, 'consistent');
  assert.equal(status(r, 'fingerprint-release'), 'warn');
  assert.equal(status(r, 'build-type'), 'warn');
});

test('unknown phones are reported as unknown, not as fake', () => {
  const r = verifyAndroidDump(db, dump({ 'ro.product.brand': 'acme', 'ro.product.model': 'ACME-9000X', 'ro.product.device': 'acme9000x' }));
  assert.equal(r.verdict, 'unknown');
  assert.equal(verifyAndroidDump(db, '').verdict, 'unknown');
});

test('offline CPU cores are not treated as an error', () => {
  const r = verifyAndroidDump(db, dump(S23U, { parts: CPU_8GEN2.slice(0, 5) }));
  assert.equal(status(r, 'cpu-count'), 'info');
});

test('parseDump accepts Windows line endings', () => {
  const d = parseDump('[ro.product.model]: [Pixel 8]\r\n[ro.product.device]: [shiba]\r\nPhysical size: 1080x2400\r\n');
  assert.equal(d.props['ro.product.device'], 'shiba');
  assert.equal(d.size, '1080x2400');
});

test('User-Agent parsing', () => {
  const reduced = parseUA('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Mobile Safari/537.36');
  assert.deepEqual([reduced.reduced, reduced.model, reduced.osVersion, reduced.browser], [true, null, null, 'Chrome']);
  const wv = parseUA('Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.144 Mobile Safari/537.36');
  assert.deepEqual([wv.model, wv.build, wv.osVersion, wv.webview], ['SM-S918B', 'UP1A.231005.007', '14', true]);
  const dalvik = parseUA('Dalvik/2.1.0 (Linux; U; Android 13; 2201116SG Build/TKQ1.221114.001)');
  assert.equal(dalvik.model, '2201116SG');
  const samsung = parseUA('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36');
  assert.equal(samsung.browser, 'Samsung Internet');
  const old = parseUA('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1');
  assert.deepEqual([old.os, old.osVersion], ['iOS', '17.5']);
  const frozen = parseUA('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Mobile/15E148 Safari/604.1');
  assert.equal(frozen.osVersion, '26');
  assert.equal(parseUA('').os, null);
});

test('expected User-Agents round-trip through the parser', () => {
  const ua = androidUserAgents({ model: 'Pixel 8 Pro', sdk: 34, build: 'UD1A.230803.041', chrome: '146.0.7680.65' });
  assert.equal(parseUA(ua.webview).model, 'Pixel 8 Pro');
  assert.equal(parseUA(ua.app).build, 'UD1A.230803.041');
  assert.ok(parseUA(ua.chrome).reduced);
  assert.equal(ua.clientHints['Sec-CH-UA-Platform-Version'], '"14.0.0"');
  assert.equal(parseUA(appleUserAgents({ type: 'iPhone', os: '17.5' }).safari).osVersion, '17.5');
  assert.equal(parseUA(appleUserAgents({ type: 'iPad', os: '18.1' }).safari).os, 'macOS');
});

test('deviceMemory follows the rounding rules of Chrome', () => {
  assert.deepEqual([11602, 7399, 5643, 3700, 1900].map((mb) => deviceMemoryFor(mb)), [8, 8, 4, 4, 2]);
  assert.equal(deviceMemoryFor(900), 2);
  assert.equal(deviceMemoryFor(900, { modern: false }), 1);
});

test('browser check: iPhone candidates by screen size, and contradictions', () => {
  const iphone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1', screenWidth: 430, screenHeight: 932, devicePixelRatio: 3, webgl: 'Apple GPU', maxTouchPoints: 5 };
  const ok = verifyBrowser(db, iphone);
  assert.equal(ok.verdict, 'consistent');
  assert.deepEqual(ok.candidates.map((d) => d.name).sort(), ['iPhone 14 Pro Max', 'iPhone 15 Plus', 'iPhone 15 Pro Max']);
  assert.equal(verifyBrowser(db, { ...iphone, webgl: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060)' }).verdict, 'emulator');
  assert.equal(verifyBrowser(db, { ...iphone, deviceMemory: 8 }).verdict, 'mismatch');
});

test('browser check: Android phone and a desktop pretending to be one', () => {
  const base = { userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Mobile Safari/537.36', model: 'SM-S918B', screenWidth: 384, screenHeight: 824, devicePixelRatio: 3.75, webgl: 'Adreno (TM) 740', deviceMemory: 8, hardwareConcurrency: 8, maxTouchPoints: 5, platform: 'Linux armv81' };
  assert.equal(verifyBrowser(db, base).verdict, 'consistent');
  // Samsung ships with FHD+ rendering selected: same aspect ratio, fewer pixels.
  assert.equal(status(verifyBrowser(db, { ...base, devicePixelRatio: 2.8125 }), 'screen'), 'pass');
  assert.equal(verifyBrowser(db, { ...base, platform: 'Win32', maxTouchPoints: 0, hardwareConcurrency: 16 }).verdict, 'mismatch');
  assert.equal(verifyBrowser(db, { ...base, model: undefined, webgl: undefined }).verdict, 'unknown');
});

test('fingerprint parsing and warnings', () => {
  const p = parseFingerprint('google/husky/husky:15/AP3A.241005.015/12366759:user/release-keys');
  assert.deepEqual([p.brand, p.device, p.release, p.buildId, p.tags], ['google', 'husky', '15', 'AP3A.241005.015', 'release-keys']);
  assert.deepEqual(fingerprintWarnings('google/husky/husky:15/AP3A.241005.015/12366759:user/release-keys'), []);
  assert.ok(fingerprintWarnings('generic/sdk/generic:11/RSR1/1:userdebug/test-keys').includes('generic-or-emulator'));
  assert.deepEqual(fingerprintWarnings('nonsense'), ['malformed']);
});

test('serial and IMEI formats', () => {
  assert.equal(inspectSerial('0123456789ABCDEF', 'samsung').status, 'placeholder');
  assert.equal(inspectSerial('EMULATOR35X1X9X0', 'google').status, 'placeholder');
  assert.deepEqual(inspectSerial('R00N3000000', 'samsung').made, ['2020-03']);
  assert.match(inspectSerial('00a1b2c3d4e5f607', 'samsung').format, /chip ID/);
  assert.deepEqual(inspectSerial('AAAQ1AAAAAAA', 'apple').made, ['2015, week 27']);
  assert.equal(inspectSerial('ABCDEFGHIO', 'apple').status, 'invalid');
  // 490154203237518 is the documentation example used by the IMEI article on Wikipedia.
  assert.equal(checkImei('490154203237518').valid, true);
  assert.equal(checkImei('49-015420-323751-8').tac, '49015420');
  assert.equal(checkImei('490154203237517').valid, false);
  assert.equal(checkImei('000000000000000').valid, false);
});

test('region codes', () => {
  assert.deepEqual(decodeApplePart('MU793VN/A'), { kind: 'Retail unit', region: 'Vietnam' });
  assert.equal(decodeApplePart('FU793LL/A').kind, 'Refurbished by Apple');
  assert.equal(decodeApplePart('MU793J/A').region, 'Japan');
  assert.equal(decodeApplePart('hello'), null);
  assert.deepEqual(decodeSamsungModel('SM-S918U1'), { series: 'Galaxy S', region: 'United States (unlocked)' });
});

test('search ranks the exact phone first', () => {
  assert.equal(db.search('galaxy s23 ultra')[0].names[0], 'Galaxy S23 Ultra');
  assert.equal(db.search('iphone 15 pro max')[0].id, 'iPhone16,2');
  assert.equal(db.search('A2849')[0].id, 'iPhone16,2');
  assert.equal(db.search('husky')[0].names[0], 'Pixel 8 Pro');
  assert.deepEqual(db.search('zzzz-not-a-phone'), []);
});

test('profile gives a reference for every phone with specs', () => {
  for (const d of db.android.filter((x) => x.form).slice(0, 3000)) assert.doesNotThrow(() => db.profile(d), d.codename);
  for (const d of db.apple) assert.ok(db.profile(d).screen.css, d.id);
  const p = db.profile(db.lookup('SM-S918B')[0], { model: 'SM-S918B' });
  assert.match(p.userAgents.webview, /; SM-S918B/);
  assert.equal(p.cores, 8);
  assert.equal(p.screen[0].css, '384x823', '1440p panel, 1080p rendering');
});
