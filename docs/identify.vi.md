# Cách nhận biết máy thật

[English](identify.md)

Không có giá trị đơn lẻ nào đủ kết luận. Hãy tìm những giá trị mâu thuẫn nhau: máy có thể tự nhận tên gì cũng được, nhưng chip, GPU, màn hình và bộ nhớ cũng phải thuộc về đúng tên đó.

## 1. Điện thoại Android qua cáp USB

Bật gỡ lỗi USB, cắm máy rồi chạy `phonedb check --adb`. Nếu muốn tự xem:

| Thông tin | Lệnh (`adb shell ...`) | So với |
| --- | --- | --- |
| Mã máy và tên mã | `getprop ro.product.model`, `getprop ro.product.device` | Hai giá trị phải thuộc cùng một máy |
| Chip | `getprop ro.soc.model` (Android 12 trở lên), `getprop ro.board.platform` | `soc` |
| Nhân CPU | `cat /proc/cpuinfo`, dòng `CPU implementer` và `CPU part` | `clusters`, giải mã bằng `cpu-parts.json` |
| GPU | `dumpsys SurfaceFlinger \| grep GLES` | `gpu` |
| Bộ nhớ | `cat /proc/meminfo`, dòng `MemTotal` | `ram` |
| Màn hình | `wm size`, `wm density` | `screens`, `dpi` |
| Bản dựng | `getprop ro.build.fingerprint` | Xem bên dưới |

Hàng dựng thường sửa tên máy và màn hình "Giới thiệu điện thoại", nhưng hiếm khi sửa được `CPU part` và tên GPU.

### Đọc build fingerprint

```
google / husky / husky : 15 / AP3A.241005.015 / 12366759 : user / release-keys
hãng    sản phẩm máy    Android  mã bản dựng    số bản dựng loại  khóa ký
```

- Máy bán lẻ kết thúc bằng `user/release-keys`. Nếu là `userdebug`, `eng`, `test-keys` hoặc `dev-keys` thì máy chạy ROM tùy biến hoặc bản kỹ thuật.
- Phiên bản Android phải khớp `ro.build.version.release`. ROM tùy biến hay giữ fingerprint của bản chính hãng cũ, nên lệch ở đây cho thấy máy đã lên ROM, không có nghĩa phần cứng giả.
- `generic`, `sdk_gphone`, `emu64`, `vbox` là máy giả lập.
- Samsung, Xiaomi và một số hãng dùng chung ảnh hệ thống, nên phần tên máy có thể là `essi`, `qssi`, `missi`. Như vậy là bình thường.

## 2. iPhone và iPad

1. Cài đặt > Cài đặt chung > Giới thiệu có mã máy, ví dụ `MU793VN/A`. Chữ đầu: `M` máy bán lẻ, `F` máy Apple tân trang, `N` máy đổi bảo hành, `P` máy khắc tên. Chữ trước dấu gạch chéo là thị trường: `VN` Việt Nam, `LL` Mỹ, `J` Nhật, `ZA` Singapore và Hồng Kông.
2. Chạm vào mã máy để hiện mã A (`A2849`). Tra mã này, kết quả phải ra đúng mẫu máy.
3. Nhập serial tại [checkcoverage.apple.com](https://checkcoverage.apple.com). Apple sẽ hiện mẫu máy ứng với serial đó.
4. Từ iOS 15.2, linh kiện đã thay được liệt kê trong Cài đặt > Cài đặt chung > Giới thiệu.

Máy Android giả giao diện iOS sẽ lộ ngay: không đăng nhập App Store như iPhone được, và khi kiểm tra trên web thì GPU không phải `Apple GPU`.

## 3. Từ trang web

| Dấu hiệu | Android thật | iPhone thật | Đáng ngờ |
| --- | --- | --- | --- |
| `navigator.userAgent` | Chrome luôn ghi `Android 10; K` | Không có tên mẫu máy. Từ iOS 26, phần hệ điều hành đứng yên ở 18_x, hãy đọc `Version/` | Chrome đời mới (không phải WebView) mà ghi tên máy thật |
| Mã máy | `userAgentData.getHighEntropyValues(['model'])` qua HTTPS | Không có | Khác với User-Agent |
| WebGL renderer | `Adreno (TM) 740`, `Mali-G715`, `Xclipse 940` | `Apple GPU` | `SwiftShader`, `llvmpipe`, `NVIDIA`, `Intel` |
| Màn hình × tỉ lệ điểm ảnh | Một giá trị trong `screens` | `pt` và `scale` của mẫu máy có thật | Kích thước không máy nào có |
| `hardwareConcurrency` | Số nhân của chip | Không đáng tin | Nhiều nhân hơn chip có |
| `deviceMemory` | Tối đa 8, đã làm tròn | Không có | "iPhone" mà lại có |
| `maxTouchPoints` | Đa số từ 5 trở lên | 5 | 0 |
| `platform` | `Linux armv8l`, `Linux armv81`, `Linux aarch64` | `iPhone` | `Win32`, `Linux x86_64` |

Safari trên iPad gửi User-Agent của máy Mac. `maxTouchPoints` bằng 5 là iPad.

Nhiều đời iPhone dùng chung kích thước màn hình, nên trang web chỉ thu hẹp được danh sách. Phóng to màn hình, thu phóng trình duyệt và trình duyệt riêng tư cũng làm đổi các giá trị này trên máy thật. Một giá trị lạ chỉ là nghi vấn, nhiều giá trị lạ cùng lúc mới là câu trả lời.

## 4. Máy giả lập

`ro.kernel.qemu=1`, phần cứng `goldfish` hoặc `ranchu`, ABI x86, renderer tên `SwiftShader` hoặc `Android Emulator OpenGL ES Translator`, serial kiểu `0123456789ABCDEF` hoặc `EMULATOR...`.

## 5. Khi mua máy cũ

1. Bấm `*#06#` rồi so IMEI với hộp, khay SIM và phần Cài đặt. Tất cả phải giống nhau. `phonedb imei` kiểm tra số cuối.
2. Kiểm tra serial với hãng. Với Samsung, `*#06#` cũng hiện serial, thường bắt đầu bằng `R`. Nhiều máy Exynos báo qua adb một mã khác là mã chip dài 16 ký tự.
3. Chạy phần kiểm tra qua USB ở trên.
4. Gỡ tài khoản Google hoặc khóa iCloud trước khi trả tiền.

## 6. Khi cần bằng chứng chắc chắn

Mọi thứ ở trên đều do điện thoại tự báo và có thể bị sửa trên máy đã root. Các cách sau được phần cứng ký và xác minh trên máy chủ của bạn:

- [Play Integrity](https://developer.android.com/google/play/integrity) cho ứng dụng trên Google Play
- [Android Key Attestation](https://developer.android.com/privacy-and-security/security-key-attestation) khi không có dịch vụ Google
- [Apple App Attest](https://developer.apple.com/documentation/devicecheck) trên iOS
