# Data files

All files are JSON arrays with one record per line. A missing field means the value is unknown.

## `data/android.json`

| Field | Example | Meaning |
| --- | --- | --- |
| `brand` | `samsung` | `ro.product.brand`, or the retail brand when only that is known |
| `maker` | `Samsung` | Manufacturer, when it differs from `brand` |
| `codename` | `dm3q` | `ro.product.device`. `brand` + `codename` is unique |
| `names` | `["Galaxy S23 Ultra"]` | Marketing names, most common first |
| `models` | `["SM-S918B", ...]` | `ro.product.model` values |
| `form` | `phone`, `tablet` | Absent when only the identity is known |
| `soc` | `SM8550` | Key into `soc.json` |
| `socRaw` | `QTI SM8550` | Chip name as listed by Google Play, when different |
| `gpu`, `gpuCores`, `gpuMHz` | `Mali-G68`, `4`, `1000` | |
| `gpuAlt` | `Adreno 619` | GPU name in Google Play when it disagrees with the chip maker |
| `ram` | `[7399, 11602]` | Smallest and largest `MemTotal` in MB |
| `screens` | `["1440x3088"]` | Portrait, in pixels. Foldables have several |
| `dpi` | `[450]` | Screen density. The pixel ratio in a browser is `dpi / 160` |
| `abis`, `sdk`, `gles` | `["arm64-v8a"]`, `[33, 34]`, `3.2` | Android API levels seen on this device |
| `src` | `catalog+devices` | `catalog`: Play device catalog. `devices`: Play supported devices list |

## `data/apple.json`

| Field | Example | Meaning |
| --- | --- | --- |
| `id` | `iPhone16,2` | Hardware identifier (`hw.machine`) |
| `name`, `type`, `released` | `iPhone 15 Pro Max`, `iPhone`, `2023-09-22` | |
| `soc`, `arch`, `cpid`, `boards` | `A17 Pro`, `arm64e`, `0x8130`, `["D84AP"]` | |
| `models` | `["A2849", ...]` | Regulatory model numbers |
| `px`, `pt`, `scale` | `1290x2796`, `430x932`, `3` | Panel pixels, size in points (what `screen.width` reports), pixel ratio |
| `ppi`, `inch`, `hz`, `panel` | `460`, `6.7`, `120`, `OLED` | `hz` is the maximum refresh rate |
| `ram`, `cpuCores`, `gpuCores` | `8192`, `6`, `6` | RAM in MB |
| `os` | `["17.0", "27.3.1"]` | First and latest release version |
| `note` | | Exceptions, for example downsampled displays |

## `data/soc.json`

`code`, `aliases`, `vendor`, `name`, `year` (announced), `nm`, `cores`, `clusters` (`count`, `core`, `ghz`), `gpu`. A cluster without `ghz` runs at different speeds in different versions of the chip. Qualcomm cores are listed under the Arm design they are based on.

## `data/fingerprints.json`

`codename`, `model`, `fingerprint`, `source`. One reference build per device. Phones receive a new fingerprint with every update, so other values are normal.

## `data/cpu-parts.json`

`implementer`, `part`, `maker`, `core`: decodes `/proc/cpuinfo`.
