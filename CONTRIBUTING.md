# Contributing

Corrections and new devices are welcome, in English or Vietnamese.

## Fix a chip or an Apple device

Edit `data/curated/soc.csv`, `apple.csv` or `arm-cpu-parts.csv`, then:

```
npm run build-data
npm test
```

The first build downloads about 110 MB of public source files into `.cache/`. Commit the CSV together with the regenerated `data/*.json`.

CPU clusters are written as `1xX3@3.2+2xA715@2.8+3xA510@2.0`. Leave out the speed if you are not sure or if it differs between versions of the chip.

## Report a wrong Android record

Those records are generated, so please open an issue instead of editing `android.json`. Attach the output of `phonedb check --adb --json` if you own the phone. **Remove the serial number and IMEI first.**

## Rules for data

- State where a value comes from: the manufacturer's page, a device you own, or a source whose licence allows redistribution.
- Do not copy from GSMArena, DeviceAtlas, 51Degrees, MobileModels, Wikipedia tables or the LineageOS wiki. See [NOTICE.md](NOTICE.md).
- Do not submit serial numbers, IMEIs or other values that identify one phone or its owner.
- Generators for serials or IMEIs, and tools that bypass attestation, are out of scope.
