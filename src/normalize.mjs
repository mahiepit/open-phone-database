// Shared, dependency-free helpers. Runs in Node and in the browser.

const VENDOR_PREFIX =
  /^(QTI|Qualcomm|Mediatek|MediaTek|Spreadtrum|Unisoc|Samsung|HiSilicon|Allwinner|Rockchip|Amlogic|Google|Intel|NVidia|NVIDIA|Marvell|Broadcom|Asr|MStar|Realtek|TI)\s+/i;

/** "QTI SM8550-AB" -> "SM8550", "Mediatek MT6833V/ZA" -> "MT6833", "Samsung s5e8825" -> "S5E8825". */
export function socCode(raw) {
  if (!raw || /^unknown$/i.test(raw)) return null;
  const s = String(raw).replace(VENDOR_PREFIX, '').trim();
  let m = s.match(/^(?:MTK?)(\d{4})/i);
  if (m) return `MT${m[1]}`;
  if (/^MSM8260A/i.test(s)) return 'MSM8260A'; // Krait, unlike the Scorpion-based MSM8260
  m = s.match(/^((?:SM|SDM|MSM|APQ|QCM|QCS|SDA|QM)\d{3,4})(-?(?:AA|AB|AC|Pro)\b)?/i);
  if (m) {
    const base = m[1].toUpperCase();
    // Only old 28 nm parts differ enough between bins to keep the suffix.
    const keep = /^(MSM8974|MSM8930|MSM8996)$/.test(base) && m[2];
    return keep ? base + m[2].replace('-', '').toUpperCase() : base;
  }
  return s.toUpperCase();
}

/** "4x ARM Mali G68 (1000 MHz)" -> { gpu: "Mali-G68", gpuCores: 4, gpuMHz: 1000 }. */
export function parseGpu(raw) {
  if (!raw || /^unknown$/i.test(raw)) return {};
  const m = String(raw).match(/^(?:(\d+)x\s+)?(.*?)(?:\s+\((\d+)\s*MHz\))?$/);
  const name = m[2]
    .replace(/^(Qualcomm|ARM|Imagination Tech|Samsung|NVidia|Vivante)\s+/i, '')
    .replace(/^Mali (?=[TG\d])/, 'Mali-')
    .replace(/^Immortalis (?=G)/, 'Mali-')
    .replace(/^(BXM|DXT|CXTP) /, '$1-')
    .replace(/^Mali-G(\d)-Ultra/, 'Mali-G$1 Ultra')
    .trim();
  const out = { gpu: name };
  if (m[1]) out.gpuCores = Number(m[1]);
  if (m[3]) out.gpuMHz = Number(m[3]);
  return out;
}

/** Reduce any GPU string (catalog, GLES dump, WebGL renderer) to a comparable key. */
export function gpuKey(raw) {
  if (!raw) return null;
  const s = String(raw)
    .replace(/\(TM\)|™|\(R\)/gi, '')
    .replace(/immortalis/gi, 'mali')
    .toLowerCase();
  let m = s.match(/adreno\D{0,3}(\d{3})/);
  if (m) return `adreno${m[1]}`;
  m = s.match(/mali[\s-]*(g\d+|t\d+|\d{3})/);
  if (m) return `mali-${m[1]}`;
  m = s.match(/xclipse\s*(\d+)/);
  if (m) return `xclipse${m[1]}`;
  m = s.match(/(ge\d{4}|gm\d{4}|gx\d{4}|sgx\s*\d{3}|bxm[-\s]\d+[-\s]\d+|dxt[-\s]\d+[-\s]\d+|cxtp[-\s]\d+[-\s]\d+|\bg6\d{3}|gt\d{4})/);
  if (m) return `powervr-${m[1].replace(/\s/g, '-').replace('sgx-', 'sgx')}`;
  m = s.match(/\bgc\s*(\d{3,4})/);
  if (m) return `vivante-gc${m[1]}`;
  if (/apple/.test(s)) return 'apple';
  return s.trim() || null;
}

/** "7399-11602MB" -> [7399, 11602]. */
export function parseRam(raw) {
  const m = String(raw ?? '').match(/^(\d+)(?:-(\d+))?\s*MB$/i);
  if (!m) return null;
  // A few upstream entries report 0 or 1 MB; those are missing values, not measurements.
  const real = [Number(m[1]), Number(m[2] ?? m[1])].filter((mb) => mb >= 128);
  return real.length ? [real[0], real.at(-1)] : null;
}

/** Sort "2992x1344" and "1344x2992" to the same portrait key. */
export function portrait(size) {
  const m = String(size).match(/^(\d+)\s*[x×]\s*(\d+)$/);
  if (!m) return null;
  const [a, b] = [Number(m[1]), Number(m[2])].sort((x, y) => x - y);
  return `${a}x${b}`;
}

/** "1xX3@3.2+2xA715@2.8" -> [{ count: 1, core: "Cortex-X3", ghz: 3.2 }, ...]. */
export function parseClusters(spec) {
  if (!spec) return [];
  return spec.split('+').map((part) => {
    const m = part.trim().match(/^(\d+)x([^@]+?)(?:@([\d.]+))?$/);
    if (!m) throw new Error(`bad CPU cluster: ${part}`);
    let core = m[2];
    if (/^[AX]\d+$/.test(core)) core = `Cortex-${core}`;
    else if (/^M\d$/.test(core)) core = `Exynos ${core}`;
    const out = { count: Number(m[1]), core };
    if (m[3]) out.ghz = Number(m[3]);
    return out;
  });
}

/** Minimal RFC 4180 parser: quotes, escaped quotes, CRLF. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell.replace(/\r$/, ''));
    rows.push(row);
  }
  return rows.filter((r) => r.length > 1 || r[0]);
}

export function csvObjects(text) {
  const [head, ...rows] = parseCsv(text);
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

export const ANDROID_VERSION = {
  14: '4.0', 15: '4.0.3', 16: '4.1', 17: '4.2', 18: '4.3', 19: '4.4', 20: '4.4W', 21: '5.0', 22: '5.1',
  23: '6.0', 24: '7.0', 25: '7.1', 26: '8.0', 27: '8.1', 28: '9', 29: '10', 30: '11', 31: '12', 32: '12L',
  33: '13', 34: '14', 35: '15', 36: '16', 37: '17',
};
