// Every phone in the database must pass its own check. This catches false accusations:
// a real phone that reports exactly what the database expects may never be called fake.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, verifyAndroidDump, verifyBrowser } from '../src/index.mjs';

const db = openDatabase();
const known = db.android.filter((d) => d.form);
const partOf = new Map(db.cpuParts.map((c) => [c.core, [c.implementer, c.part]]));
const bad = (r) => r.verdict === 'emulator' || r.verdict === 'mismatch';
const explain = (list) =>
  list
    .slice(0, 15)
    .map(([d, r]) => {
      const failed = r.checks.filter((c) => /fail|emulator/.test(c.status)).map((c) => `${c.id} ${c.actual} (${c.expected})`);
      return `${d.brand}/${d.codename} ${r.verdict}: ${failed.join('; ')}`;
    })
    .join('\n');

test('no phone is called fake over USB when it reports its own specs', () => {
  const wrong = [];
  for (const d of known) {
    const soc = db.socOf(d);
    const r = verifyAndroidDump(db, {
      props: { 'ro.product.brand': d.brand, 'ro.product.model': d.models?.[0], 'ro.product.device': d.codename, 'ro.soc.model': d.socRaw ?? d.soc, 'ro.build.version.sdk': String(d.sdk?.at(-1) ?? '') },
      cpu: (soc?.clusters ?? []).flatMap((c) => Array(c.count).fill(partOf.get(c.core))).filter(Boolean),
      ramMB: d.ram?.at(-1) ?? null,
      size: d.screens?.[0] ?? null,
      gles: d.gpu ? `Vendor, ${d.gpuAlt ?? d.gpu}, OpenGL ES` : null,
    });
    if (bad(r)) wrong.push([d, r]);
  }
  assert.equal(wrong.length, 0, `${wrong.length} false alarms\n${explain(wrong)}`);
});

test('no phone is called fake in a browser when it reports its own profile', () => {
  const wrong = [];
  for (const d of known) {
    if (!d.models) continue;
    const p = db.profile(d, { model: d.models[0] });
    const s = p.screen?.[0];
    const [w, h] = s?.css.split('x').map(Number) ?? [];
    const r = verifyBrowser(db, {
      userAgent: p.userAgents?.chrome ?? '', model: d.models[0], webgl: d.gpu ? `ANGLE (Vendor, ${d.gpu}, OpenGL ES 3.2)` : undefined,
      screenWidth: w, screenHeight: h, devicePixelRatio: s?.devicePixelRatio, deviceMemory: p.deviceMemory?.[0],
      hardwareConcurrency: p.cores ?? undefined, maxTouchPoints: 5, platform: 'Linux armv81',
    });
    if (bad(r)) wrong.push([d, r]);
  }
  assert.equal(wrong.length, 0, `${wrong.length} false alarms\n${explain(wrong)}`);
});

test('every iPhone and iPad finds itself among the candidates', () => {
  for (const d of db.apple) {
    const p = db.profile(d);
    if (!p.userAgents.safari) continue;
    const [w, h] = d.pt.split('x').map(Number);
    const r = verifyBrowser(db, { userAgent: p.userAgents.safari, screenWidth: w, screenHeight: h, devicePixelRatio: d.scale, webgl: 'Apple GPU', maxTouchPoints: 5 });
    assert.ok(r.candidates.includes(d), `${d.id}: ${r.candidates.map((c) => c.id)}`);
    assert.equal(r.verdict, 'consistent', d.id);
  }
});
