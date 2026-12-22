// Serial number, IMEI and model-code *format* checks. This module only inspects values
// that the user supplies. It never generates serials or IMEIs, and a well-formed value
// is not proof that a device is genuine.

const PLACEHOLDER = /^(0123456789abcdef|0123456789|1234567890(abcdef)?|123456789|unknown|null|none|0+|f+|(.)\3{5,}|emulator.*|android.*)$/i;

const SAMSUNG_YEAR = { F: 2014, G: 2015, H: 2016, J: 2017, K: 2018, M: 2019, N: 2020, R: 2021, T: 2022, W: 2023, X: 2024, Y: 2025 };
const SAMSUNG_MONTH = '123456789ABC';

// 12-character Apple serials (before 2021). Codes repeat every ten years.
const APPLE_HALF = 'CDFGHJKLMNPQRSTVWXYZ';
const APPLE_WEEK = '123456789CDFGHJKLMNPQRTVWXY';

export function inspectSerial(serial, brand = '') {
  const s = String(serial ?? '').trim();
  const b = brand.toLowerCase();
  const out = { serial: s, brand: b || null, status: 'unknown', format: null, notes: [] };
  if (!s) return { ...out, status: 'invalid', notes: ['Empty serial.'] };
  if (PLACEHOLDER.test(s)) {
    return { ...out, status: 'placeholder', notes: ['Factory placeholder, typical of emulators, engineering boards and cloned phones.'] };
  }

  if (b === 'apple') {
    const u = s.toUpperCase();
    if (/^[A-Z0-9]{12}$/.test(u) && !/[IO]/.test(u)) {
      out.status = 'well-formed';
      out.format = 'Apple, 12 characters (used until 2021)';
      const half = APPLE_HALF.indexOf(u[3]);
      const week = APPLE_WEEK.indexOf(u[4]);
      if (half >= 0 && week >= 0) {
        const year = 2010 + Math.floor(half / 2);
        const w = week + 1 + (half % 2 ? 26 : 0);
        out.made = [year, year + 10].filter((y) => y <= 2021).map((y) => `${y}, week ${w}`);
        out.notes.push('Year code repeats every 10 years, so compare it with the model release date.');
      }
    } else if (/^[A-Z0-9]{8,14}$/.test(u) && !/[IO]/.test(u)) {
      out.status = 'well-formed';
      out.format = 'Apple, randomised (2021 and later, usually 10 characters)';
      out.notes.push('Randomised serials carry no date or factory information.');
    } else {
      out.status = 'invalid';
      out.notes.push('Apple serials use 8-14 letters and digits and never contain I or O.');
    }
    out.notes.push('Confirm at https://checkcoverage.apple.com');
    return out;
  }

  if (b === 'samsung') {
    const u = s.toUpperCase();
    if (/^R[A-Z0-9]{10}$/.test(u)) {
      out.status = 'well-formed';
      out.format = 'Samsung, 11 characters starting with R';
      const y = SAMSUNG_YEAR[u[3]];
      const m = SAMSUNG_MONTH.indexOf(u[4]) + 1;
      if (y && m) out.made = [`${y}-${String(m).padStart(2, '0')}`];
      out.notes.push('Date decoding follows a community-documented pattern, not a Samsung specification.');
    } else if (/^[0-9a-f]{16}$/.test(s)) {
      out.status = 'well-formed';
      out.format = 'Samsung Exynos chip ID, 16 hex digits';
      out.notes.push('Many Exynos phones report the chip ID over adb. It differs from the serial printed on the box, which starts with R.');
    } else {
      out.status = 'unusual';
      out.notes.push('Retail Galaxy phones normally have 11 characters starting with R. Some regions and older units differ.');
    }
    return out;
  }

  out.status = /^[A-Za-z0-9]{6,20}$/.test(s) ? 'plausible' : 'unusual';
  out.notes.push('No public serial format is documented for this brand; only placeholders can be ruled out.');
  return out;
}

export function checkImei(imei) {
  const d = String(imei ?? '').replace(/[\s-]/g, '');
  if (!/^\d{15}$/.test(d)) return { valid: false, reason: 'An IMEI has exactly 15 digits.' };
  if (/^(\d)\1+$/.test(d)) return { valid: false, reason: 'All digits are identical.' };
  let sum = 0;
  for (let i = 0; i < 15; i++) {
    let n = Number(d[i]);
    if (i % 2) n = n * 2 > 9 ? n * 2 - 9 : n * 2;
    sum += n;
  }
  if (sum % 10) return { valid: false, reason: 'Check digit is wrong (Luhn).' };
  return { valid: true, tac: d.slice(0, 8), reason: 'Well-formed. The first 8 digits (TAC) identify the model; the official TAC list is licensed by GSMA and is not included here.' };
}

const APPLE_REGION = {
  VN: 'Vietnam', LL: 'United States', C: 'Canada', J: 'Japan', KH: 'South Korea', CH: 'Mainland China', ZA: 'Singapore / Hong Kong', ZP: 'Hong Kong / Macau',
  TA: 'Taiwan', TH: 'Thailand', MY: 'Malaysia', PA: 'Indonesia', PP: 'Philippines', X: 'Australia / New Zealand', HN: 'India', B: 'United Kingdom / Ireland',
  D: 'Germany', F: 'France', T: 'Italy', Y: 'Spain', AE: 'United Arab Emirates', RU: 'Russia', BZ: 'Brazil', BR: 'Brazil', LZ: 'Chile / Latin America', E: 'Mexico', TU: 'Turkey',
};
const APPLE_KIND = { M: 'Retail unit', F: 'Refurbished by Apple', N: 'Replacement unit', P: 'Personalised (engraved)', 3: 'Demo unit' };

/** "MU793VN/A" -> retail unit, Vietnam. */
export function decodeApplePart(part) {
  const m = String(part ?? '').trim().toUpperCase().match(/^([MFNP3])([A-Z0-9]{3,4}?)([A-Z]{1,2})\/([A-Z])$/);
  if (!m) return null;
  return { kind: APPLE_KIND[m[1]], region: APPLE_REGION[m[3]] ?? `Unknown region code ${m[3]}` };
}

const SAMSUNG_REGION = {
  B: 'Global', F: 'Global', E: 'Asia / India / Middle East', U: 'United States (carrier)', U1: 'United States (unlocked)', W: 'Canada', N: 'South Korea',
  0: 'Mainland China / Hong Kong', M: 'Latin America', G: 'Global (LTE)', Q: 'Japan (unlocked)', D: 'Japan (docomo)', J: 'Japan (au)',
};

/** "SM-S918B" -> Galaxy S series, global variant. */
export function decodeSamsungModel(model) {
  const m = String(model ?? '').trim().toUpperCase().match(/^SM-([A-Z])(\d{3})([A-Z0-9]{1,2})?/);
  if (!m) return null;
  const series = { S: 'Galaxy S', G: 'Galaxy S / J / other (older)', A: 'Galaxy A', M: 'Galaxy M', E: 'Galaxy F', F: 'Galaxy Z', N: 'Galaxy Note', J: 'Galaxy J', T: 'Galaxy Tab', X: 'Galaxy Tab', P: 'Galaxy Tab (S Pen)' }[m[1]] ?? null;
  return { series, region: m[3] ? SAMSUNG_REGION[m[3]] ?? SAMSUNG_REGION[m[3][0]] ?? null : null };
}
