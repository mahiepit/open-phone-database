// User-Agent parsing, and the UA strings a genuine device is expected to send.
import { ANDROID_VERSION } from './normalize.mjs';

export function parseUA(ua) {
  const s = String(ua ?? '').trim();
  const out = { os: null, osVersion: null, model: null, build: null, browser: null, browserVersion: null, mobile: /\bMobile\b/.test(s), webview: false, reduced: false, notes: [] };

  const android = s.match(/Android (\d+(?:\.\d+)*)/);
  const apple = s.match(/\((iPhone|iPad|iPod touch|iPod)[^)]*? OS (\d+(?:_\d+)*)/);
  if (android) {
    out.os = 'Android';
    out.osVersion = android[1];
    const inside = s.match(/\(Linux;(?: U;)? Android [^)]*\)/)?.[0] ?? '';
    const parts = inside.slice(1, -1).split(';').map((x) => x.trim());
    const tail = parts.slice(parts.findIndex((p) => p.startsWith('Android')) + 1).filter((p) => !/^(wv|[a-z]{2}([-_][a-zA-Z]{2})?)$/.test(p));
    if (tail[0] === 'K' && android[1] === '10') {
      out.reduced = true;
      out.osVersion = null;
      out.notes.push('Reduced User-Agent: "Android 10; K" is a constant and says nothing about the real OS or model.');
    } else if (tail[0]) {
      const m = tail[0].match(/^(.*?)(?:\s+Build\/(\S+))?$/);
      out.model = m[1] || null;
      out.build = m[2] ?? null;
    }
    out.webview = /; wv\)/.test(s);
  } else if (apple) {
    out.os = apple[1] === 'iPad' ? 'iPadOS' : 'iOS';
    out.osVersion = apple[2].replace(/_/g, '.');
    out.model = apple[1];
  } else if (/Macintosh/.test(s)) {
    out.os = 'macOS';
    out.notes.push('iPadOS Safari also sends a Macintosh User-Agent. A real Mac reports maxTouchPoints 0; an iPad reports 5.');
  }

  const pick = [
    ['Samsung Internet', /SamsungBrowser\/([\d.]+)/], ['Edge', /Edg(?:A|iOS)?\/([\d.]+)/], ['Opera', /OPR\/([\d.]+)/],
    ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/], ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/], ['Safari', /Version\/([\d.]+).*Safari/],
  ];
  for (const [name, re] of pick) {
    const m = s.match(re);
    if (m) {
      out.browser = name;
      out.browserVersion = m[1];
      break;
    }
  }
  const safariMajor = Number(s.match(/Version\/(\d+)/)?.[1]);
  if (apple && out.browser === 'Safari' && safariMajor >= 26 && Number(out.osVersion.split('.')[0]) === 18) {
    out.notes.push(`Safari ${safariMajor} freezes the OS token at 18_x; the real system is iOS ${safariMajor}.`);
    out.osVersion = String(safariMajor);
  }
  if (/^Dalvik\//.test(s)) out.browser = 'Dalvik (app HTTP client)';
  return out;
}

const KHTML = '(KHTML, like Gecko)';

/** UA strings for an Android model. `build` is optional and left out when unknown. */
export function androidUserAgents({ model, sdk, build, chrome, tablet = false }) {
  const release = ANDROID_VERSION[sdk] ?? String(sdk);
  const major = String(chrome).split('.')[0];
  const mobile = tablet ? '' : 'Mobile ';
  const id = build ? ` Build/${build}` : '';
  return {
    chrome: `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 ${KHTML} Chrome/${major}.0.0.0 ${mobile}Safari/537.36`,
    webview: `Mozilla/5.0 (Linux; Android ${release}; ${model}${id}; wv) AppleWebKit/537.36 ${KHTML} Version/4.0 Chrome/${chrome} ${mobile}Safari/537.36`,
    app: `Dalvik/2.1.0 (Linux; U; Android ${release}; ${model}${id})`,
    clientHints: {
      'Sec-CH-UA-Platform': '"Android"',
      'Sec-CH-UA-Platform-Version': `"${release.replace(/L$/, '')}.0.0"`.replace(/^"(\d+\.\d+)\.0\.0"$/, '"$1.0"'),
      'Sec-CH-UA-Model': `"${model}"`,
      'Sec-CH-UA-Mobile': tablet ? '?0' : '?1',
    },
  };
}

/** UA strings for an Apple device. iPhones never put the model in the UA. */
export function appleUserAgents({ type, os }) {
  const major = Number(String(os).split('.')[0]);
  if (type.startsWith('iPad') && major >= 13) {
    return { safari: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 ${KHTML} Version/${os} Safari/605.1.15` };
  }
  const token = major >= 26 ? '18_7' : String(os).replace(/\./g, '_');
  const head = type.startsWith('iPad') ? `iPad; CPU OS ${token}` : `${type.startsWith('iPod') ? 'iPod touch' : 'iPhone'}; CPU iPhone OS ${token}`;
  if (major < 12) return { safari: null };
  return { safari: `Mozilla/5.0 (${head} like Mac OS X) AppleWebKit/605.1.15 ${KHTML} Version/${os} Mobile/15E148 Safari/604.1` };
}

/** What navigator.deviceMemory should report for a given MemTotal (Chrome on Android). */
export function deviceMemoryFor(mb, { modern = true } = {}) {
  let lower = 256;
  while (lower * 2 <= mb) lower *= 2;
  const nearest = mb - lower <= lower * 2 - mb ? lower : lower * 2;
  const gb = nearest / 1024;
  return Math.min(8, Math.max(modern ? 2 : 0.25, gb));
}
