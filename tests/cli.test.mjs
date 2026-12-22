import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/phonedb.mjs', import.meta.url));
const run = (args, input) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8', input, maxBuffer: 16 << 20 });

test('look-up prints the device and exits 0', () => {
  const r = run(['iPhone16,2']);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /iPhone 15 Pro Max/);
  assert.match(r.stdout, /430x932 @3x/);
});

test('--json is valid JSON', () => {
  const r = run(['SM-S918B', '--json']);
  assert.equal(JSON.parse(r.stdout).devices[0].codename, 'dm3q');
});

test('unknown device exits 2, usage errors exit 3', () => {
  assert.equal(run(['zzzz-not-a-phone']).status, 2);
  assert.equal(run([]).status, 3);
  assert.equal(run(['check', 'no-such-file.txt']).status, 3);
  assert.equal(run(['ua', 'x', '--screen', 'big']).status, 3);
});

test('check reads a dump from stdin and exits 1 on an emulator', () => {
  const r = run(['check', '-'], '[ro.kernel.qemu]: [1]\n[ro.hardware]: [ranchu]\n');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /EMULATOR/);
});

test('a missing adb gives a clear message', () => {
  const r = run(['check', '--adb', '--adb-path', 'no-such-adb-binary']);
  assert.equal(r.status, 3);
  assert.match(r.stderr, /adb was not found/);
});
