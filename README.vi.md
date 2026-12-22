# Open Phone Database

**Cơ sở dữ liệu mở về điện thoại Android và iOS: mã máy, thông số, User-Agent, build fingerprint. Miễn phí, và đối chiếu được với chiếc máy bạn đang cầm.**

[English](README.md) · [**Mở bản web**](https://mahiepit.github.io/open-phone-database/) · [Tải CSV / SQLite](https://github.com/mahiepit/open-phone-database/releases/latest)

![Tra Galaxy S23 Ultra theo mã máy](docs/img/web.jpg)

## Có gì bên trong

| | Số lượng | Thông tin |
| --- | --- | --- |
| Điện thoại, máy tính bảng Android | 39.375 máy, 42.457 mã máy, hơn 3.600 thương hiệu | Hãng, tên bán, tên mã (codename), mã máy |
| ...trong đó đủ thông số phần cứng | 22.006 | Chip, cụm nhân CPU, GPU, RAM, độ phân giải, mật độ điểm ảnh, ABI, phiên bản Android, OpenGL ES |
| iPhone, iPad, iPod touch | 181, từ iPhone đời đầu tới iPhone 18 Pro và iPhone Duo | Identifier, bo mạch, mã A, chip, RAM, màn hình theo pixel và point, ppi, tần số quét, iOS đầu tiên và mới nhất |
| Chip | 259 | Từ mã ra tên thương mại (SM8550 là Snapdragon 8 Gen 2), tiến trình, cụm nhân, xung nhịp, GPU |
| Build fingerprint | 437 | Mỗi máy một mẫu tham chiếu, có ghi nguồn |
| Serial, IMEI, mã vùng | Quy tắc, không phải danh sách | Kiểm tra định dạng serial Apple và Samsung, số kiểm tra IMEI, `VN/A`, `SM-S918B` |

Với mỗi máy, công cụ còn tính ra những gì máy thật sẽ gửi: User-Agent của Chrome, WebView và ứng dụng, client hints, kích thước màn hình mà trình duyệt thấy, WebGL renderer và `navigator.deviceMemory`.

## Cách dùng

**Trên web:** [mahiepit.github.io/open-phone-database](https://mahiepit.github.io/open-phone-database/). Mở bằng điện thoại rồi chọn *Kiểm tra máy này*. Mọi thứ chạy trong trình duyệt, không tải gì lên mạng.

**Bằng dòng lệnh** (Node.js 20 trở lên, không cần cài thêm thư viện):

```
npx github:mahiepit/open-phone-database SM-S918B
```

```
phonedb iPhone16,2                 tra theo identifier, mã máy, tên mã hoặc tên bán
phonedb ua "Mozilla/5.0 (...)"     giải thích một User-Agent
phonedb check --adb                so điện thoại Android đang cắm với dữ liệu
phonedb serial R58N30XXXXX samsung kiểm tra định dạng serial
phonedb imei 490154203237518       kiểm tra IMEI
```

Thêm `--json` vào lệnh bất kỳ để dùng trong script.

**Trong code:**

```js
import { openDatabase, verifyBrowser } from 'open-phone-database';

const db = openDatabase();
db.lookup('SM-S918B')[0].names;        // ["Galaxy S23 Ultra"]
db.profile(db.lookup('iPhone16,2')[0]) // User-Agent, màn hình, WebGL renderer của máy thật
```

**Lấy file dữ liệu:** `data/*.json` trong repo này, hoặc CSV (mở được bằng Excel) và SQLite ở [bản phát hành mới nhất](https://github.com/mahiepit/open-phone-database/releases/latest).

## Máy này có phải máy thật không?

`phonedb check --adb` đọc điện thoại qua cáp USB, không thay đổi gì trên máy, rồi so mã máy, chip, nhân CPU, GPU, RAM, màn hình và fingerprint với dữ liệu của mẫu máy đó. Hàng dựng thường sai nhiều dòng cùng lúc:

```
Verdict: MISMATCH  Samsung Galaxy S23 Ultra
  ok    model                SM-S918B / dm3q
  FAIL  soc                  MT6580 (expected SM8550)
  FAIL  cpu-cores            Cortex-A7 (expected Cortex-X3 + Cortex-A715 + Cortex-A710 + Cortex-A510)
  FAIL  gpu                  Mali-400 MP (expected Adreno 740)
  FAIL  ram                  1900 MB (expected 7399-11602 MB)
```

Hướng dẫn đầy đủ cho iPhone, trình duyệt, máy giả lập và máy cũ: [Cách nhận biết máy thật](docs/identify.vi.md).

**Kết quả khớp chưa phải là bằng chứng.** Các giá trị này do chính điện thoại khai báo, máy đã root có thể giả được. Nếu ứng dụng của bạn cần chắc chắn, hãy dùng Play Integrity, Android Key Attestation hoặc Apple App Attest.

## Dữ liệu đáng tin tới đâu

- Thông số Android lấy từ danh mục thiết bị của Google Play, tức là số liệu do máy thật báo về. Với máy đời cũ, danh mục này đôi khi sai. Bảng chip tự soạn được đối chiếu với nó sau mỗi lần sửa.
- RAM là phần Android dùng được, không phải con số trên hộp. Máy "12 GB" báo khoảng 11.600 MB.
- Apple không công bố RAM của iPhone. Các giá trị này dựa trên kết quả đo đã được đưa tin rộng rãi. Máy nào chưa có số đáng tin (iPad mini chip A20 Pro) thì để trống.
- Kích thước point của iPhone Duo do bên thứ ba đọc từ simulator, đã ghi chú là chưa xác minh.
- "iOS mới nhất" là bản mới nhất tính đến ngày cập nhật dữ liệu, không phải cam kết hỗ trợ sau này.
- 17.369 máy Android cũ hoặc hiếm chỉ có tên và mã, chưa có thông số.
- Không có serial hay IMEI của máy thật, cũng không có công cụ tạo ra chúng, vì đó là định danh của từng người dùng.

Công cụ đã được thử trên 20 điện thoại thật (Galaxy Note9 chạy ROM tùy biến). Cả 20 máy đều khớp mẫu máy và đều bị phát hiện là đang chạy ROM tùy biến. Ngoài ra có một bài kiểm thử cho từng máy trong dữ liệu tự khai đúng thông số của nó, và báo lỗi nếu máy nào bị kết luận nhầm là giả. Rất mong nhận thêm kết quả từ các dòng máy khác.

## Bổ sung hoặc sửa dữ liệu

Sửa các file CSV trong [`data/curated/`](data/curated) rồi chạy:

```
npm run build-data
npm test
```

Xem [CONTRIBUTING.md](CONTRIBUTING.md). Mỗi tháng có một tác vụ tự gom máy mới vào nhánh riêng để duyệt. Danh sách trường dữ liệu ở [docs/schema.md](docs/schema.md).

## Giấy phép

Mã nguồn và các bảng tự soạn: [MIT](LICENSE). Nguồn dữ liệu, giấy phép của từng nguồn và những nguồn cố ý không dùng: [NOTICE.md](NOTICE.md). Dự án không liên kết với hãng nào.

## ❤️ Ủng hộ

Dự án miễn phí. Nếu thấy hữu ích, bạn có thể mời mình ly cà phê:

<table>
<tr>
<td align="center"><b>PayPal</b><br><img src="docs/img/donate-paypal.svg" width="180" alt="PayPal QR"><br><a href="https://paypal.me/thaogia">paypal.me/thaogia</a></td>
<td align="center"><b>BNB (BEP-20) / ETH (ERC-20)</b><br><img src="docs/img/donate-crypto.svg" width="180" alt="BNB / ETH QR"><br><code>0xd09c2E60cbC8526976C436e316630FA64296E824</code></td>
</tr>
</table>

Vui lòng kiểm tra đúng mạng (BNB Smart Chain hoặc Ethereum) trước khi chuyển.

## 🔗 Dự án khác

- **[ControlPhone](https://github.com/mahiepit/ControlPhone)**: điều khiển nhiều điện thoại Android cùng lúc, xem màn hình trực tiếp
- **[ChuotVan](https://github.com/mahiepit/ChuotVan)**: biến văn AI, văn dịch máy thành tiếng Việt tự nhiên
- **[DiaChiMoi](https://github.com/mahiepit/DiaChiMoi)**: chuyển địa chỉ cũ sang đơn vị hành chính mới sau sáp nhập 2025
- **[SkillLint](https://github.com/mahiepit/SkillLint)**: kiểm tra SKILL.md có hợp lệ và chạy được trên mọi agent
- **[PaperViet](https://github.com/mahiepit/PaperViet)**: đọc bài báo khoa học tiếng Anh bằng tiếng Việt
- **[AI Junk Cleaner](https://github.com/mahiepit/ai-junk-cleaner)**: dọn rác do Claude Code, Codex, Cursor và các công cụ AI khác bỏ lại trên Windows
