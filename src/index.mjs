import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PhoneDatabase } from './db.mjs';

const load = (name) => JSON.parse(fs.readFileSync(fileURLToPath(new URL(`../data/${name}.json`, import.meta.url)), 'utf8'));

let cached;
/** Load the bundled data once and return the shared database. */
export function openDatabase() {
  cached ??= new PhoneDatabase({
    android: load('android'),
    apple: load('apple'),
    soc: load('soc'),
    cpuParts: load('cpu-parts'),
    fingerprints: load('fingerprints'),
    meta: load('meta'),
  });
  return cached;
}

export { PhoneDatabase } from './db.mjs';
export { parseUA, androidUserAgents, appleUserAgents, deviceMemoryFor } from './ua.mjs';
export { parseFingerprint, fingerprintWarnings } from './fingerprint.mjs';
export { inspectSerial, checkImei, decodeApplePart, decodeSamsungModel } from './serial.mjs';
export { parseDump, verifyAndroidDump, verifyBrowser } from './verify.mjs';
