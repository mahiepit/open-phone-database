# How to tell a real device

[Tiếng Việt](identify.vi.md)

No single value proves anything. Look for values that contradict each other: a phone can claim any name, but its chip, GPU, screen and memory have to belong to that name too.

## 1. Android phone over USB

Turn on USB debugging, connect the phone, then run `phonedb check --adb`. By hand:

| What | Command (`adb shell ...`) | Compare with |
| --- | --- | --- |
| Model and codename | `getprop ro.product.model`, `getprop ro.product.device` | Both must belong to the same record |
| Chip | `getprop ro.soc.model` (Android 12+), `getprop ro.board.platform` | `soc` |
| CPU cores | `cat /proc/cpuinfo`, lines `CPU implementer` and `CPU part` | `clusters`, decoded with `cpu-parts.json` |
| GPU | `dumpsys SurfaceFlinger \| grep GLES` | `gpu` |
| Memory | `cat /proc/meminfo`, line `MemTotal` | `ram` |
| Screen | `wm size`, `wm density` | `screens`, `dpi` |
| Build | `getprop ro.build.fingerprint` | See below |

Clones usually change the model name and the "About phone" screen. They rarely change `CPU part` and the GPU name.

### Reading a build fingerprint

```
google / husky / husky : 15 / AP3A.241005.015 / 12366759 : user / release-keys
brand   product  device  Android  build ID       build no.  type   signing keys
```

- Retail firmware ends in `user/release-keys`. `userdebug`, `eng`, `test-keys` and `dev-keys` mean a custom ROM or engineering build.
- The Android version should match `ro.build.version.release`. Custom ROMs often keep the fingerprint of an older official build, so a difference points to a custom ROM, not to fake hardware.
- `generic`, `sdk_gphone`, `emu64` or `vbox` mean an emulator.
- Samsung, Xiaomi and others use a shared system image, so the device part may read `essi`, `qssi` or `missi`. That is normal.

## 2. iPhone and iPad

1. Settings > General > About shows the part number, for example `MU793VN/A`. First letter: `M` retail, `F` refurbished by Apple, `N` replacement, `P` personalised. The letters before the slash are the sales region: `VN` Vietnam, `LL` United States, `J` Japan, `ZA` Singapore and Hong Kong.
2. Tap the part number to see the A-number (`A2849`). Look it up: it must give the same model.
3. Enter the serial at [checkcoverage.apple.com](https://checkcoverage.apple.com). Apple shows the model that belongs to it.
4. iOS 15.2 and later list replaced parts under Settings > General > About.

A phone that runs Android behind an iOS look fails at once: it cannot sign in to the App Store as an iPhone, and the web check shows a GPU other than `Apple GPU`.

## 3. From a web page

| Signal | Genuine Android | Genuine iPhone | Suspicious |
| --- | --- | --- | --- |
| `navigator.userAgent` | Chrome always says `Android 10; K` | No model name. From iOS 26 the OS part is frozen at 18_x; read `Version/` | A real model name in a recent Chrome User-Agent outside WebView |
| Model | `userAgentData.getHighEntropyValues(['model'])` over HTTPS | Not available | Differs from the User-Agent |
| WebGL renderer | `Adreno (TM) 740`, `Mali-G715`, `Xclipse 940` | `Apple GPU` | `SwiftShader`, `llvmpipe`, `NVIDIA`, `Intel` |
| Screen × pixel ratio | One of `screens` | `pt` and `scale` of a known model | A size no phone has |
| `hardwareConcurrency` | Core count of the chip | Not reliable | More cores than the chip has |
| `deviceMemory` | 8 at most, rounded | Not available | Present on an "iPhone" |
| `maxTouchPoints` | 5 or more on most phones | 5 | 0 |
| `platform` | `Linux armv8l`, `Linux armv81`, `Linux aarch64` | `iPhone` | `Win32`, `Linux x86_64` |

iPadOS Safari sends a Mac User-Agent. `maxTouchPoints` 5 separates an iPad from a Mac.

Many iPhones share one screen size, so a web page can only narrow the model down. Display Zoom, browser zoom and privacy browsers change these values on genuine phones, so treat one odd value as a question and several as an answer.

## 4. Emulators

`ro.kernel.qemu=1`, hardware `goldfish` or `ranchu`, an x86 ABI, a renderer named `SwiftShader` or `Android Emulator OpenGL ES Translator`, and serials such as `0123456789ABCDEF` or `EMULATOR...`.

## 5. Buying second-hand

1. Dial `*#06#` and compare the IMEI with the box, the SIM tray and Settings. All must agree. `phonedb imei` checks the check digit.
2. Check the serial with the manufacturer. Samsung: `*#06#` also shows it, and it usually starts with `R`. Many Exynos phones report a different, 16-digit chip ID over adb.
3. Run the USB check above.
4. Remove the Google account or iCloud lock before paying.

## 6. When you need proof

Everything above is reported by the phone and can be altered on a rooted device. These checks are signed by hardware and verified on your server:

- [Play Integrity](https://developer.android.com/google/play/integrity) for apps from Google Play
- [Android Key Attestation](https://developer.android.com/privacy-and-security/security-key-attestation) without Play services
- [Apple App Attest](https://developer.apple.com/documentation/devicecheck) on iOS
