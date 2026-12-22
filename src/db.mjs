// In-memory index over the JSON files. Runs in Node and in the browser.
import { ANDROID_VERSION } from './normalize.mjs';
import { androidUserAgents, appleUserAgents, deviceMemoryFor } from './ua.mjs';
import { parseFingerprint } from './fingerprint.mjs';

const norm = (s) => String(s ?? '').trim().toLowerCase();
const add = (map, key, value) => {
  if (!key) return;
  const list = map.get(key);
  if (!list) map.set(key, [value]);
  else if (!list.includes(value)) list.push(value);
};

export class PhoneDatabase {
  constructor({ android, apple, soc, cpuParts, fingerprints, meta }) {
    Object.assign(this, { android, apple, soc, cpuParts, fingerprints, meta });
    this.models = new Map();
    this.codenames = new Map();
    this.appleIds = new Map();
    this.socs = new Map();
    this.fps = new Map();
    for (const d of android) {
      add(this.codenames, norm(d.codename), d);
      for (const m of d.models ?? []) add(this.models, norm(m), d);
    }
    for (const d of apple) {
      this.appleIds.set(norm(d.id), d);
      for (const k of [...d.models, ...d.boards]) add(this.models, norm(k), d);
    }
    for (const s of soc) for (const c of [s.code, ...(s.aliases ?? [])]) this.socs.set(c, s);
    for (const f of fingerprints) add(this.fps, norm(f.codename), f);
  }

  /** Exact match on model code, codename, Apple identifier, A-number or board. */
  lookup(query) {
    const q = norm(query);
    const id = this.appleIds.get(q);
    if (id) return [id];
    const hits = [...(this.models.get(q) ?? []), ...(this.codenames.get(q) ?? [])];
    return [...new Set(hits)];
  }

  /** Free-text search. Every word must match; exact and prefix hits rank first. */
  search(query, limit = 30) {
    const q = norm(query);
    if (!q) return [];
    const exact = this.lookup(q);
    const words = q.split(/\s+/);
    const scored = [];
    const visit = (d, text) => {
      for (const w of words) if (!text.includes(w)) return;
      const names = d.names ?? [d.name];
      let score = names.some((n) => norm(n) === q) ? 100 : names.some((n) => norm(n).startsWith(q)) ? 40 : 0;
      if (d.form || d.px) score += 20;
      if (names.some((n) => norm(n).endsWith(q))) score += 15;
      scored.push([score - Math.min(...names.map((n) => n.length)) / 100, d]);
    };
    this.text ??= new Map(
      [...this.android.map((d) => [d, norm([d.brand, d.maker, d.codename, ...(d.names ?? []), ...(d.models ?? [])].join(' '))]),
        ...this.apple.map((d) => [d, norm(['apple', d.name, d.id, d.soc, ...d.models, ...d.boards].join(' '))])],
    );
    for (const [d, text] of this.text) visit(d, text);
    scored.sort((a, b) => b[0] - a[0]);
    return [...new Set([...exact, ...scored.map((x) => x[1])])].slice(0, limit);
  }

  socOf(device) {
    return device.soc ? this.socs.get(device.soc) ?? null : null;
  }

  fingerprintsOf(device) {
    if (device.id) return [];
    const brand = norm(device.brand);
    return (this.fps.get(norm(device.codename)) ?? []).filter((f) => norm(parseFingerprint(f.fingerprint).brand) === brand);
  }

  /** What a genuine unit is expected to report. A reference to compare against, not proof. */
  profile(device, { model, chrome = this.meta.chromeStable } = {}) {
    if (device.id) {
      const [min, max] = device.os ?? [];
      return {
        kind: 'apple',
        userAgents: max ? appleUserAgents({ type: device.type, os: max }) : {},
        screen: { css: device.pt, devicePixelRatio: device.scale, pixels: device.px },
        webgl: 'Apple GPU',
        maxTouchPoints: 5,
        os: { min, max },
      };
    }
    const soc = this.socOf(device);
    const refs = this.fingerprintsOf(device);
    const ref = refs[0] && parseFingerprint(refs[0].fingerprint);
    const sdk = Number(Object.keys(ANDROID_VERSION).find((k) => ANDROID_VERSION[k] === ref?.release)) || device.sdk?.at(-1);
    const useModel = model ?? device.models?.[0];
    const out = { kind: 'android', cores: soc?.cores ?? null };
    if (sdk && useModel) {
      out.userAgents = androidUserAgents({ model: useModel, sdk, chrome, tablet: device.form === 'tablet', build: ref?.buildId });
    }
    if (device.screens && device.dpi) {
      out.screen = device.dpi.map((dpi) => {
        let [w, h] = device.screens[0].split('x').map(Number);
        const dpr = dpi / 160;
        // Many 1440p phones render at 1080p by default, and the recorded density belongs to that mode.
        if (w === 1440 && h / w > 1.7 && w / dpr > 480) [w, h] = [1080, h * 0.75];
        return { css: `${Math.round(w / dpr)}x${Math.round(h / dpr)}`, devicePixelRatio: Number(dpr.toFixed(4)), dpi };
      });
    }
    if (device.ram) out.deviceMemory = [...new Set(device.ram.map((mb) => deviceMemoryFor(mb)))];
    if (device.gpu) out.webgl = device.gpu.startsWith('Adreno') ? device.gpu.replace('Adreno', 'Adreno (TM)') : device.gpu;
    if (refs.length) out.fingerprints = refs.map((f) => f.fingerprint);
    return out;
  }
}
