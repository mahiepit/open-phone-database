// Android build fingerprint: brand/product/device:release/id/incremental:type/tags
const RE = /^([^/\s]+)\/([^/\s]+)\/([^:/\s]+):([^/\s]+)\/([^/\s]+)\/([^:\s]+):([^/\s]+)\/(\S+)$/;

export function parseFingerprint(fp) {
  const m = String(fp ?? '').trim().match(RE);
  if (!m) return null;
  const [, brand, product, device, release, buildId, incremental, type, tags] = m;
  return { brand, product, device, release, buildId, incremental, type, tags };
}

/** Markers that only emulators, generic images or unsigned builds carry. */
export function fingerprintWarnings(fp) {
  const p = parseFingerprint(fp);
  if (!p) return ['malformed'];
  const out = [];
  if (/^(generic|unknown|aosp|android)$/i.test(p.brand) || /^(generic|emulator|emu64|sdk_|vbox|goldfish|ranchu)/i.test(p.device)) {
    out.push('generic-or-emulator');
  }
  if (p.type !== 'user') out.push(`build-type-${p.type}`);
  if (!/release-keys/.test(p.tags)) out.push('not-release-keys');
  return out;
}
