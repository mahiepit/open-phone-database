// Collects one reference build fingerprint per device from LineageOS device trees.
// Only files that carry an Apache-2.0 header are used.
//
//   GITHUB_TOKEN=... node scripts/fetch-fingerprints.mjs
//
// Without a token GitHub allows 60 API calls an hour, which is enough for one run.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './sources.mjs';
import { parseFingerprint } from '../src/fingerprint.mjs';

const headers = { 'User-Agent': 'open-phone-database', Accept: 'application/vnd.github+json' };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function page(n) {
  const res = await fetch(`https://api.github.com/orgs/LineageOS/repos?per_page=100&type=public&page=${n}`, { headers, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`GitHub API ${res.status} on page ${n}`);
  return res.json();
}

const repos = [];
for (let n = 1, more = true; more; n += 8) {
  const batch = await Promise.all(Array.from({ length: 8 }, (_, i) => page(n + i)));
  for (const list of batch) {
    repos.push(...list.map((r) => r.name));
    if (list.length < 100) more = false;
  }
}
const trees = repos.map((r) => r.match(/^android_device_([^_]+)_(.+)$/)).filter((m) => m && !/-common$|^common/.test(m[2]));
console.log(`${repos.length} repositories, ${trees.length} device trees`);

const out = [];
let next = 0;
async function worker() {
  while (next < trees.length) {
    const [repo, , codename] = trees[next++];
    try {
      const res = await fetch(`https://raw.githubusercontent.com/LineageOS/${repo}/HEAD/lineage_${codename}.mk`, { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) continue;
      const text = await res.text();
      if (!/Apache-2\.0|Apache License/.test(text)) continue;
      const fp = (text.match(/BuildFingerprint=([^\s"\\]+)/) ?? text.match(/BUILD_FINGERPRINT\s*:?=\s*"?([^\s"]+)/))?.[1];
      if (!parseFingerprint(fp)) continue;
      const model = text.match(/^PRODUCT_MODEL\s*:?=\s*(.+?)\s*$/m)?.[1];
      out.push({ codename, fingerprint: fp, ...(model && !/[$(]/.test(model) ? { model } : {}), source: `LineageOS/${repo}` });
    } catch {
      // A missing or slow tree is skipped; the size check below catches a broken run.
    }
  }
}
await Promise.all(Array.from({ length: 32 }, worker));

out.sort((a, b) => (a.codename < b.codename ? -1 : a.codename > b.codename ? 1 : 0));
const file = path.join(ROOT, 'data', 'fingerprints.json');
const before = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).length : 0;
if (out.length < before * 0.9) throw new Error(`only ${out.length} fingerprints, had ${before}; keeping the old file`);
fs.writeFileSync(file, `[\n${out.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
console.log(`${out.length} fingerprints`);
