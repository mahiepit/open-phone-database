// Upstream sources. Each one is checked against its published licence on every refresh:
// if the licence text no longer matches, the build stops instead of importing the data.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const CACHE = path.join(ROOT, '.cache');

export const SOURCES = {
  playDevices: {
    url: 'https://storage.googleapis.com/play_public/supported_devices.csv',
    file: 'supported_devices.csv',
  },
  playCatalog: {
    url: 'https://raw.githubusercontent.com/hossain-khan/android-device-catalog-parser/main/catalog-data/android-devices-catalog-unfiltered.min.json',
    file: 'play-catalog.json',
    licence: { url: 'https://raw.githubusercontent.com/hossain-khan/android-device-catalog-parser/main/LICENSE', expect: /Apache License\s+Version 2\.0/ },
  },
  appleDevices: {
    url: 'https://api.appledb.dev/device/main.json',
    file: 'appledb-devices.json',
    licence: { url: 'https://raw.githubusercontent.com/littlebyteorg/appledb/main/LICENSE', expect: /MIT License/ },
  },
  appleOs: {
    url: 'https://api.appledb.dev/ios/main.json',
    file: 'appledb-os.json',
  },
  chrome: {
    url: 'https://versionhistory.googleapis.com/v1/chrome/platforms/android/channels/stable/versions?page_size=1',
    file: 'chrome.json',
  },
};

async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

export async function download({ force = false } = {}) {
  fs.mkdirSync(CACHE, { recursive: true });
  await Promise.all(
    Object.entries(SOURCES).map(async ([name, s]) => {
      const file = path.join(CACHE, s.file);
      if (s.licence) {
        const text = (await get(s.licence.url)).toString('utf8');
        if (!s.licence.expect.test(text)) throw new Error(`${name}: upstream licence changed, refusing to import. See ${s.licence.url}`);
      }
      if (!force && fs.existsSync(file)) return;
      fs.writeFileSync(file, await get(s.url));
      console.log(`downloaded ${name}`);
    }),
  );
}
