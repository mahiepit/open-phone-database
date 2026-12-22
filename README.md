# Open Phone Database

**Android and iOS device models, specs, User-Agents and build fingerprints. Free, open, and checkable against the phone in your hand.**

[Tiếng Việt](README.vi.md) · [**Open the web version**](https://mahiepit.github.io/open-phone-database/) · [Download CSV / SQLite](https://github.com/mahiepit/open-phone-database/releases/latest)

![Looking up a Galaxy S23 Ultra by model code](docs/img/web.jpg)

## What is inside

| | Records | What you get |
| --- | --- | --- |
| Android phones and tablets | 39,375 devices, 42,457 model codes, 3,600+ brands | Brand, marketing names, codename, model codes |
| ...of which with full hardware data | 22,006 | Chip, CPU clusters, GPU, RAM, resolution, density, ABI, Android versions, OpenGL ES |
| iPhone, iPad, iPod touch | 181, from the first iPhone to iPhone 18 Pro and iPhone Duo | Identifier, board, A-numbers, chip, RAM, screen in pixels and points, ppi, refresh rate, first and latest iOS |
| Chips | 259 | Code to marketing name (SM8550 is Snapdragon 8 Gen 2), process, clusters, clock speeds, GPU |
| Build fingerprints | 437 | One reference fingerprint per device, with its source |
| Serial, IMEI, region codes | Rules, not lists | Format checks for Apple and Samsung serials, IMEI check digit, `VN/A`, `SM-S918B` |

For every device the tools also work out what a genuine unit is expected to send: Chrome, WebView and app User-Agents, client hints, screen size as the browser sees it, WebGL renderer and `navigator.deviceMemory`.

## Use it

**On the web:** [mahiepit.github.io/open-phone-database](https://mahiepit.github.io/open-phone-database/). Open it on a phone and choose *Check this phone*. Everything runs in the browser and nothing is uploaded.

**On the command line** (Node.js 20 or newer, no dependencies):

```
npx github:mahiepit/open-phone-database SM-S918B
```

```
phonedb iPhone16,2                 look up by identifier, model code, codename or name
phonedb ua "Mozilla/5.0 (...)"     explain a User-Agent
phonedb check --adb                compare a connected Android phone with the database
phonedb serial R58N30XXXXX samsung check a serial number format
phonedb imei 490154203237518       check an IMEI
```

Add `--json` to any command for scripts.

**In your code:**

```js
import { openDatabase, verifyBrowser } from 'open-phone-database';

const db = openDatabase();
db.lookup('SM-S918B')[0].names;        // ["Galaxy S23 Ultra"]
db.profile(db.lookup('iPhone16,2')[0]) // expected User-Agent, screen, WebGL renderer
```

**As plain files:** `data/*.json` in this repository, or CSV and SQLite from the [latest release](https://github.com/mahiepit/open-phone-database/releases/latest).

```sql
SELECT a.name, a.soc_name, a.ram_max_mb FROM android_models m
JOIN android a USING (brand, codename) WHERE m.model = 'SM-S918B' COLLATE NOCASE;
```

## Is this phone real?

`phonedb check --adb` reads a phone over USB, without changing anything on it, and compares model, chip, CPU cores, GPU, RAM, screen and build fingerprint with the record for that model. A clone usually fails several lines at once:

```
Verdict: MISMATCH  Samsung Galaxy S23 Ultra
  ok    model                SM-S918B / dm3q
  FAIL  soc                  MT6580 (expected SM8550)
  FAIL  cpu-cores            Cortex-A7 (expected Cortex-X3 + Cortex-A715 + Cortex-A710 + Cortex-A510)
  FAIL  gpu                  Mali-400 MP (expected Adreno 740)
  FAIL  ram                  1900 MB (expected 7399-11602 MB)
```

The full guide covers iPhones, browsers, emulators and second-hand phones: [How to tell a real device](docs/identify.md).

**A matching result is not proof.** All of these values are reported by the phone itself and can be faked on a rooted device. If your app needs certainty, use Play Integrity, Android Key Attestation or Apple App Attest.

## How reliable is the data

- Android hardware values come from the Google Play device catalog, so they are what real devices reported. For old phones the catalog is sometimes wrong. The hand-written chip table is tested against it on every commit.
- RAM is the memory Android can use, not the number on the box. A "12 GB" phone reports about 11,600 MB.
- Apple does not publish RAM for iPhones. Those values come from widely reported measurements. Where nothing reliable exists (iPad mini with A20 Pro), the field is left out.
- iPhone Duo point sizes are third-party simulator readings and are marked as unverified.
- "Latest iOS" is the newest version at the last data update, not a promise of future support.
- 17,369 older or rare Android devices have names and codes but no hardware data.
- No real serial numbers or IMEIs are included, and there is no generator for them. They identify individual owners.

The checker was tried on 20 physical phones (Galaxy Note9 with a custom ROM). All matched their model, and the custom ROM was reported. A test also feeds every phone in the database its own specs and fails if any of them is called fake. More device reports are welcome.

## Update or correct something

Edit the CSV files in [`data/curated/`](data/curated) and run:

```
npm run build-data
npm test
```

See [CONTRIBUTING.md](CONTRIBUTING.md). A monthly job collects new devices into a branch for review. The field list is in [docs/schema.md](docs/schema.md).

## Licence

Code and curated tables: [MIT](LICENSE). Sources, their licences and what was deliberately left out: [NOTICE.md](NOTICE.md). This project is not affiliated with any manufacturer.

## ❤️ Support

This project is free. If it saves you time, you can buy me a coffee:

<table>
<tr>
<td align="center"><b>PayPal</b><br><img src="docs/img/donate-paypal.svg" width="180" alt="PayPal QR"><br><a href="https://paypal.me/thaogia">paypal.me/thaogia</a></td>
<td align="center"><b>BNB (BEP-20) / ETH (ERC-20)</b><br><img src="docs/img/donate-crypto.svg" width="180" alt="BNB / ETH QR"><br><code>0xd09c2E60cbC8526976C436e316630FA64296E824</code></td>
</tr>
</table>

Please check the network (BNB Smart Chain or Ethereum) before sending.

## 🔗 More projects

- **[ControlPhone](https://github.com/mahiepit/ControlPhone)**: control many Android phones at once from your PC
- **[ChuotVan](https://github.com/mahiepit/ChuotVan)**: turn AI-sounding Vietnamese into natural Vietnamese
- **[DiaChiMoi](https://github.com/mahiepit/DiaChiMoi)**: convert old Vietnamese addresses to the 2025 administrative units
- **[SkillLint](https://github.com/mahiepit/SkillLint)**: lint Agent Skills (SKILL.md) for every coding agent
- **[PaperViet](https://github.com/mahiepit/PaperViet)**: read English research papers in Vietnamese
- **[AI Junk Cleaner](https://github.com/mahiepit/ai-junk-cleaner)**: free Windows cleaner for the junk AI coding tools leave behind
