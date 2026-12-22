# Sources and licences

The code and the hand-written tables in `data/curated/` are released under the [MIT licence](LICENSE).
The generated files in `data/` combine those tables with facts from the public sources below, normalised into one schema.

| Source | Used for | Licence |
| --- | --- | --- |
| [Google Play supported devices](https://support.google.com/googleplay/answer/1727131) (`supported_devices.csv`) | Brand, marketing name, codename, model code | Published by Google for public download. No explicit licence is stated |
| [android-device-catalog-parser](https://github.com/hossain-khan/android-device-catalog-parser) by Hossain Khan | Chip, GPU, RAM, screen, density, ABI, API levels, as listed in the Google Play Console device catalog | Apache License 2.0 |
| [AppleDB](https://github.com/littlebyteorg/appledb) | Apple identifiers, boards, A-numbers, release dates, iOS versions | MIT |
| [LineageOS](https://github.com/LineageOS) device trees | One reference build fingerprint per device, only from files with an Apache-2.0 header | Apache License 2.0 |
| [Chrome version history API](https://developer.chrome.com/docs/web-platform/versionhistory/guide) | Current stable Chrome version | Public Google API |

Changes made: records were merged, cleaned, renamed, filtered to phones and tablets, and joined with the curated tables.
Every Android record states its origin in the `src` field, and every fingerprint names its repository in `source`.
Copies of the upstream licences: [Apache-2.0](licenses/Apache-2.0.txt), [AppleDB MIT](licenses/AppleDB-MIT.txt).

## Curated tables

`soc.csv`, `apple.csv` and `arm-cpu-parts.csv` were written for this project. They hold single facts (clock speed, resolution, core count) and no text from other databases. Current iPhone and iPad values were checked against the specification pages on apple.com, and the GPU column is tested against the Google Play data.

## Deliberately not used

GSMArena, DeviceAtlas, 51Degrees, the GSMA TAC database, MobileModels and the LineageOS wiki data are not included. Their terms restrict copying or commercial use, or would impose their own licence on this data. Please do not submit data copied from them.

## Trademarks

Product names belong to their owners and are used only to identify devices. This project is not affiliated with or endorsed by any manufacturer.

## Corrections and removal requests

If you hold rights to something here and want it changed or removed, open an [issue](https://github.com/mahiepit/open-phone-database/issues). `src` and `source` make it possible to remove the records of one source.
