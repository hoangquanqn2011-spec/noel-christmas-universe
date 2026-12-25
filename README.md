<p align="center">
  <img src="docs/assets/showcase-banner.svg" alt="NOËL — one clearing, seven gift worlds, a universe of light." width="100%" />
</p>

<p align="center">
  <a href="https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/hoangquanqn2011-spec/noel-christmas-universe/ci.yml?branch=main&style=flat-square&label=CI" /></a>
  <a href="https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/workflows/deploy-pages.yml"><img alt="Deploy" src="https://img.shields.io/github/actions/workflow/status/hoangquanqn2011-spec/noel-christmas-universe/deploy-pages.yml?branch=main&style=flat-square&label=deploy" /></a>
  <a href="https://hoangquanqn2011-spec.github.io/noel-christmas-universe/"><img alt="Live v7.3.1" src="https://img.shields.io/badge/live-v7.3.1-d7b56d?style=flat-square" /></a>
  <a href="docs/P7-GATE.md"><img alt="P7 shipped" src="https://img.shields.io/badge/P7-official%20edition-9fd4f2?style=flat-square" /></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-2f6f5e?style=flat-square" /></a>
  <img alt="WebGL2" src="https://img.shields.io/badge/WebGL2-required-0b1020?style=flat-square" />
  <img alt="Privacy: local only" src="https://img.shields.io/badge/privacy-local--only-2f6f5e?style=flat-square" />
</p>

<h2 align="center">Một khoảng rừng, bảy thế giới, một điều ước.</h2>

<p align="center">
  <strong>NOËL</strong> là một khung cảnh Giáng sinh điện ảnh dựng hoàn toàn bằng
  thủ tục trong WebGL2: một cây thông ba chiều, bảy món quà mở ra bảy thế giới,
  một ngôi sao và bảy lời nhắn song ngữ.
</p>

<p align="center">
  <a href="https://hoangquanqn2011-spec.github.io/noel-christmas-universe/"><strong>Bước vào ánh sáng →</strong></a>
  &nbsp;·&nbsp;
  <a href="docs/ARCHITECTURE.md">Kiến trúc</a>
  &nbsp;·&nbsp;
  <a href="#bắt-đầu">Chạy trên máy</a>
</p>

<img src="docs/assets/showcase-stage.jpg" alt="Sân khấu NOËL: cây thông thủ tục, bảy món quà và ngôi sao trong khoảng rừng tuyết" width="100%" />

<p align="center"><sub>Ảnh chụp 1440 × 900 từ bản dựng v7.3.1.</sub></p>

> **Trạng thái · Status**
> `v7.3.1` — bản bảo trì nhỏ ngay sau `v7.3.0`: nút **Vào khu rừng** trong thiệp
> chia sẻ mở thẳng khoảng rừng khi thiệp hiện trên màn mở đầu, bảo vệ thêm khi
> trình duyệt không cho gọi Web Share, làm mới ảnh tài liệu (thêm ảnh thiệp
> `p4-greeting.jpg`) và lưu benchmark `graphics-7.3-after.json`; không đổi dữ
> liệu, phụ thuộc hay yêu cầu mạng.
>
> `v7.3.0` — **Greeting & Aurora**, bản bảo trì tại
> [bản live](https://hoangquanqn2011-spec.github.io/noel-christmas-universe/):
> thiệp Giáng sinh chia sẻ được qua liên kết `#to=&from=&msg=` với đếm ngược và
> trả lời nhanh, nút **Chia sẻ** gốc khi trình duyệt hỗ trợ cùng **Sao chép liên
> kết** có dự phòng chọn tay; thêm sao băng trong bầu trời cực quang và dải đèn
> thủ tục quấn quanh cây thông theo tier. Không thêm phụ thuộc, khóa lưu trữ,
> analytics hay yêu cầu bên thứ ba; URL fragment được ghi trong
> [`docs/PRIVACY.md`](docs/PRIVACY.md) §8.
>
> `v7.2.0` — **Luminous Atelier**, bản bảo trì cải cách đồ họa toàn diện, tại
> [bản live](https://hoangquanqn2011-spec.github.io/noel-christmas-universe/):
> đủ bảy thế giới thủ tục, vòng hoàn thành với bản đồ thế giới, điều ước cuối
> cùng, âm thanh có hồi âm theo từng thế giới, PWA chạy ngoại tuyến và giấy phép
> MIT. `v7.1.0` thêm mục **Ứng dụng & ngoại tuyến** trong Cài đặt — trạng thái
> trực tuyến/ngoại tuyến, nút cài ứng dụng khi trình duyệt cho phép và nút tải
> lại khi có bản mới. `v7.2.0` dựng lại toàn bộ ánh sáng và bề mặt khoảng rừng
> theo hướng **blue-hour dưới trăng**: bầu trời cực quang, trăng thấp trong
> khung, dãy núi phủ tuyết, mặt đất tuyết có hồ băng và sương trôi, cây thông
> phủ sương với tuyết đọng, dây kim tuyến và ngôi sao lóe sáng, giấy gói hoa văn
> với con dấu sáp, tuyết rơi ba lớp, halation/dither điện ảnh và bảy thế giới
> được tinh chỉnh. Bằng chứng P7 nằm trong [`docs/P7-GATE.md`](docs/P7-GATE.md),
> bằng chứng đồ họa trong
> [`docs/GRAPHICS-OVERHAUL.md`](docs/GRAPHICS-OVERHAUL.md).
> Trải nghiệm chính là **Atelier**: một khoảng rừng tuyết với cây thông thủ tục,
> bảy món quà và một ngôi sao. Mỗi món quà mở ra một thế giới thủ tục riêng — lò
> sưởi than hồng, rừng thông, phòng khách ngà, đài thiên văn, giờ vàng, vườn mận
> và cửa kính băng — trên sân khấu riêng của nó. Bật camera (tùy chọn) để bàn tay
> dẫn camera, vẽ chòm sao bàn tay, lấy nét bằng đầu ngón trỏ và chụm tay kéo nắp
> quà lên. Bộ điều tiết thích ứng (v6.0.0) tự hạ độ phân giải khi khung hình chậm,
> chỉ hạ tier trong chế độ tự động và không bao giờ vượt `ULTRA`. Từ `v6.1.0`, bật
> âm thanh trong Cài đặt để nghe nhạc nền thủ tục theo hợp âm của từng thế giới
> quà, chuông tương tác và hồi âm riêng cho từng thế giới — tổng hợp ngay trên
> máy, không lấy micro.
> Mọi con số hiệu năng nằm trong
> [`docs/P5-GATE.md`](docs/P5-GATE.md), [`docs/P6-GATE.md`](docs/P6-GATE.md),
> [`docs/P7-GATE.md`](docs/P7-GATE.md) và
> [`docs/benchmarks/`](docs/benchmarks/) — không phải lời hứa cho thiết bị của bạn.

---

## Đây không phải một trang Giáng sinh

Không có dashboard. Không có feed. Không có vòng quay may mắn.

Có một khoảng rừng tuyết, một cây thông được dựng từng cành, và bảy món quà xếp
quanh gốc. Bạn bước vào, rê chuột hoặc chạm, và camera lấy nét vào đúng món quà
bạn chọn trong khi phần còn lại của khung hình mềm đi.

NOËL được xây như một cảnh phim — có nhịp, có khoảng lặng, có giới hạn — chứ không
phải một hiệu ứng trình diễn. Cây, quà, tuyết và bầu trời đều được sinh ra bằng
code lúc chạy. Từ `v5.0.0`, ánh sáng môi trường và bề mặt tuyết/vỏ cây lấy từ bảy
file CC0 được tải sẵn lúc build và phục vụ từ chính domain này — không CDN, không
request bên thứ ba lúc chạy.

## Điều làm nên NOËL

| Tính năng                       | Điều bạn cảm nhận                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Một cảnh dựng thủ tục**       | Cây thông nhiều tầng cành, kim phủ sương, bóng thuỷ tinh có nắp vàng, tuyết đọng trên cành, dây kim tuyến, dây đèn xoắn ốc và một ngôi sao lóe bốn cánh. Hình học sinh bằng code.                                                                                                                                                                                                                   |
| **Thiệp Giáng sinh & sao băng** | `v7.3.0`: nút **Gửi thiệp** mở hộp thoại soạn thiệp; liên kết `#to=&from=&msg=` mở thiệp kèm đếm ngược tới Giáng sinh và **Gửi lại một tấm** điền sẵn người gửi; **Chia sẻ** gốc khi trình duyệt hỗ trợ, **Sao chép liên kết** có dự phòng chọn tay; sao băng và dải đèn quấn quanh cây theo tier. Không lưu trữ, không đọc clipboard, không tự chia sẻ.                                            |
| **Luminous Atelier**            | `v7.2.0`: bầu trời blue-hour với cực quang, trăng thấp có quầng, dãy núi phủ tuyết, dải sương mù, mặt đất tuyết có hồ băng, sương trôi và ánh sáng theo từng thế giới — toàn bộ thủ tục, có ngân sách theo tier.                                                                                                                                                                                    |
| **Bảy món quà**                 | Bảy hộp quà đặt tay với bảy hoa văn giấy gói thủ tục, con dấu sáp đóng nổi, nơ bốn vòng có đuôi, tuyết đọng gợn sóng và bóng đổ mềm trên tuyết.                                                                                                                                                                                                                                                     |
| **Bảy thế giới**                | Mỗi món quà mở ra một sân khấu thủ tục riêng trên vòng tròn quanh khoảng rừng: lò sưởi đá, rừng thông, cổng ngà, kính viễn vọng, chân nến vàng, cây mận và cửa băng — không asset nhị phân. Mỗi lần đến có một nhịp thở, parallax tiền cảnh và bố cục riêng cho màn hình dọc.                                                                                                                       |
| **Vòng hoàn thành**             | `v7.0.0`: bản đồ bảy thế giới trong Cài đặt, tiến trình lưu riêng trên máy, liên kết chia sẻ `?gift=ember`, và lời nhắn cuối cùng của ngôi sao khi cả bảy thế giới đã mở.                                                                                                                                                                                                                           |
| **Lấy nét điện ảnh**            | Depth of field thật: chọn quà hoặc sao thì tiêu cự trượt theo, hậu cảnh tan dần.                                                                                                                                                                                                                                                                                                                    |
| **Camera bám bàn tay**          | Bật camera: một tay đổi góc nhìn và độ cao, hai tay kéo gần, pinch mở khẩu độ liên tục. Chụm tay gần nắp quà và kéo lên để mở. Tay rơi khỏi khung hình được giữ mềm 180 ms.                                                                                                                                                                                                                         |
| **Ánh sáng có tầng**            | HDRI CC0 chiếu sáng bề mặt, bóng đổ mềm từ trăng, AgX, bloom, grade phim, halation nhiều mẫu, tách tông lạnh–ấm, vignette, hạt phim kép và dither chống dải màu. Tuyết rơi ba lớp gồm bokeh tiền cảnh trong một lệnh vẽ.                                                                                                                                                                            |
| **Bảy lời nhắn song ngữ**       | Mỗi món quà và ngôi sao giữ một lời nhắn riêng, viết song song tiếng Việt và tiếng Anh.                                                                                                                                                                                                                                                                                                             |
| **Bàn phím và screen reader**   | `1`–`7` mở quà, `0` mở sao, `Esc` đóng. Mỗi mục tiêu là một `<button>` thật với `aria-pressed` và nhãn rõ ràng.                                                                                                                                                                                                                                                                                     |
| **Camera có đồng thuận**        | MediaPipe chạy cục bộ sau thao tác đồng ý rõ ràng. Không auto-start, không ghi hình, không gửi frame đi đâu.                                                                                                                                                                                                                                                                                        |
| **Đo lường công khai**          | Benchmark ghi lại máy, trình duyệt, viewport, tier và percentile — không có "60 FPS" được viết ra khi chưa đo.                                                                                                                                                                                                                                                                                      |
| **Điều tiết thích ứng**         | `v6.0.0`: khung hình chậm liên tục thì hạ độ phân giải theo bậc cố định; chỉ chế độ `AUTO` mới được hạ/nâng tier (trần `ULTRA`, không bao giờ `CINEMATIC`). Tier thủ công không bị thay đổi.                                                                                                                                                                                                        |
| **Âm thanh thủ tục**            | `v6.1.0`: pad nền theo hợp âm từng thế giới quà, chuông tương tác và whoosh chuyển cảnh được tổng hợp bằng Web Audio; mặc định tắt, có công tắc và âm lượng, không lấy micro. `v7.0.0` thêm hồi âm thủ tục riêng cho từng thế giới, pad nhún dưới chuông và tự tạm dừng khi tab bị ẩn.                                                                                                              |
| **PWA ngoại tuyến**             | `v7.0.0`: manifest, biểu tượng và service worker same-origin có phiên bản; lần ghé đầu lưu vỏ ứng dụng để lần sau mở được cả khi mất mạng. `v7.1.0`: Cài đặt hiển thị trạng thái trực tuyến/ngoại tuyến và vỏ ngoại tuyến, nút **Cài ứng dụng** khi trình duyệt mời cài, và nút **Tải lại để cập nhật** khi có bản mới — không tự tải lại. Không push, không đồng bộ nền, không yêu cầu bên thứ ba. |

## Khoảng rừng

| <img src="docs/assets/p4-stage.jpg" alt="Toàn cảnh khoảng rừng" width="480" /> | <img src="docs/assets/p4-gift.jpg" alt="Một món quà đang mở" width="480" />           |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| **Toàn cảnh**<br>Cây thông, bảy món quà, tuyết rơi và bầu trời đêm có trăng.   | **Cận cảnh**<br>Chọn một món quà: nó nhấc lên, ruy băng ấm lên và tiêu cự trượt theo. |

Mỗi món quà có một bảng màu, một kích thước và một góc đặt riêng. Bố cục được
thu hẹp theo viewport để cả bảy món vẫn nằm trong khung hình trên điện thoại.

## Gửi một tấm thiệp

<img src="docs/assets/p4-greeting.jpg" alt="Thiệp Giáng sinh chia sẻ được mở trên khoảng rừng" width="720" />

Từ `v7.3.0`, nút **Gửi thiệp** mở hộp thoại soạn thiệp. Liên kết chia sẻ mã hóa
người nhận, người gửi và lời chúc vào URL fragment `#to=&from=&msg=`; người nhận
mở link thấy tấm thiệp kèm đếm ngược tới Giáng sinh và nút **Gửi lại một tấm** đã
điền sẵn người gửi. Từ `v7.3.1`, bấm **Vào khu rừng** trong thiệp mở thẳng khoảng
rừng kể cả khi thiệp hiện trên màn mở đầu. Không lưu dữ liệu, không đọc
clipboard, không tự chia sẻ.

## Bảy món quà và một ngôi sao

Mỗi món quà mở ra một thế giới riêng: lò sưởi than hồng, rừng thông tĩnh, phòng
khách ngà, đài thiên văn đêm sao băng, giờ vàng, vườn mận và cửa kính băng. Mỗi
bối cảnh nằm trên một sân khấu riêng quanh khoảng rừng và camera tiến vào phía
trước sân khấu đó, nên khung hình đến nơi chỉ còn thế giới ấy. Bối cảnh là hình
học thủ tục dựng một lần lúc mở cảnh, không tải thêm tệp nào.

| Món quà        | Chất liệu                | Lời nhắn mở đầu                             |
| -------------- | ------------------------ | ------------------------------------------- |
| **Than hồng**  | Đỏ rượu vang, nhung mờ   | Điều ấm áp nhất không nằm trong hộp quà.    |
| **Rừng thông** | Xanh rêu, kim tuyến vàng | Có những nơi chỉ dẫn đường khi trời tối.    |
| **Sứ ngà**     | Ngà, lụa đỏ              | Một lời cảm ơn chưa nói vẫn còn nguyên vẹn. |
| **Đêm thẳm**   | Xanh midnight, vàng đồng | Đêm dài không phải để sợ.                   |
| **Kim tuyến**  | Vàng kim, đỏ tía         | Có những món quà chỉ để nhìn thấy nhau.     |
| **Mận chín**   | Tím mận, vàng mật        | Điều đã qua vẫn có thể thơm.                |
| **Sương giá**  | Bạc xanh, đỏ rượu        | Lạnh nhất là lúc tuyết sắp tan.             |
| **Ngôi sao**   | Vàng ấm, phát sáng       | Điều ước không cần đúng chỗ.                |

## Điều khiển

| Đầu vào              | Bạn có thể làm                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------ |
| **Con trỏ / chạm**   | Rê để thấy nhãn từng món quà; click hoặc chạm để mở lời nhắn và lấy nét.                         |
| **Bàn phím**         | `1`–`7` mở quà, `0` mở ngôi sao, `Esc` đóng lời nhắn, đầy đủ đường dẫn focus.                    |
| **Camera + bàn tay** | Một tay dẫn camera và con trỏ, pinch tạo burst và mở khẩu độ, hai tay kéo gần; khung theo tay.   |
| **Liên kết chia sẻ** | `?gift=ember` … `?gift=star` mở thẳng một thế giới; địa chỉ luôn cập nhật theo thế giới đang mở. |
| **Bản đồ thế giới**  | Trong Cài đặt: bảy thế giới và ngôi sao, trạng thái đã mở, nhảy nhanh tới bất kỳ thế giới nào.   |

> **Camera chỉ bật sau khi bạn đồng ý.** Không có auto-start, không có micro, không
> ghi hình và không upload. Frame chỉ tồn tại trong phần tử video ẩn và được xử lý
> cục bộ bởi MediaPipe; nút dừng luôn hiện trên sân khấu. Hand camera chạy bằng
> khung hình tổng hợp trong test; chưa có phép đo trên webcam thật, nên chưa có
> tuyên bố về độ chính xác hay độ trễ — xem
> [`docs/HAND-CAMERA.md`](docs/HAND-CAMERA.md) và [`docs/P3-GATE.md`](docs/P3-GATE.md).

## Bên trong cỗ máy

```mermaid
flowchart LR
  I["Pointer · keyboard · touch"] --> R["InputRouter"]
  C["Camera consent"] --> T["HandTracker<br/>MediaPipe, local"]
  T --> F["FeatureExtractor<br/>OneEuroFilter"]
  F --> G["GestureStateMachine"]
  G --> R
  R --> P["Runtime<br/>one GestureControl"]
  P --> S["AtelierScene<br/>procedural tree · gifts · snow"]
  S --> B["RenderPass → Bokeh → Bloom<br/>→ grade → Output"]
```

- **WebGL2 + Three.js** — một scene, một camera, một composer; DOF, bloom và
  grade chạy trên cùng một đường render.
- **QualityGovernor** — đọc p95 frame time mỗi 0,5 giây, hạ render scale theo
  bậc `1 → 0.85 → 0.72 → 0.6 → 0.5`, có warm-up, dead band và cooldown; chỉ
  `AUTO` được đổi tier và không vượt `ULTRA`. Snapshot nằm trong
  `window.__NOEL__.snapshot().governor` và HUD hiệu năng.
- **Hand camera** — bàn tay dẫn orbit, độ cao, dolly và khẩu độ; tia raycast
  chọn điểm lấy nét. Offset là hàm thuần, không thêm request mạng.
- **Hình học thủ tục** — cây, quà, tuyết, bầu trời và texture đều sinh lúc chạy;
  không asset ngoài, không request mạng.
- **TypeScript thuần** — UI DOM không framework, design system bằng CSS token.
- **Vite + Zod** — build nhanh, settings được validate trước khi hydrate.
- **MediaPipe Tasks** — landmarker tải lazy sau consent, GPU trước, CPU fallback.
- **Vitest + Playwright + axe** — unit, browser journey và kiểm tra accessibility.

Kiến trúc đầy đủ, kể cả lý do đằng sau từng quyết định:
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) ·
[`docs/DECISIONS.md`](docs/DECISIONS.md).

## Hiệu năng, đo hay không nói

| Tier        | Ngân sách chi tiết (kim ở `HIGH`) | Tự động | Ghi chú                           |
| ----------- | --------------------------------: | :-----: | --------------------------------- |
| `LOW`       |                            14.000 |   có    | fallback WebGL2, tắt DOF          |
| `BALANCED`  |                            27.000 |   có    | đồ họa tích hợp                   |
| `HIGH`      |                            40.000 |   có    | mặc định trên máy đủ khả năng     |
| `ULTRA`     |                            58.000 |   có    | trần của chế độ tự động           |
| `CINEMATIC` |                            76.000 |  không  | thủ công, thử nghiệm, có cảnh báo |

Đây là **ngân sách hình học**, không phải cam kết FPS. `AUTO` không bao giờ chọn
`CINEMATIC`; tier chỉ được mở khi thiết bị báo WebGL2 và giới hạn texture cần
thiết. Từ `v6.0.0`, bộ điều tiết thích ứng có thể hạ độ phân giải render (không
đổi kích thước CSS) khi p95 vượt `22 ms` liên tục, và chỉ trong `AUTO` mới hạ
tier khi đã chạm sàn `0.5×`. Chế độ thủ công luôn giữ nguyên tier đã chọn. Đây
là cơ chế an toàn dựa trên bằng chứng tổng hợp; chưa có phép đo trên điện thoại
hay GPU yếu — xem [`docs/DEVICE-MATRIX.md`](docs/DEVICE-MATRIX.md). Mọi phép đo
ghi lại GPU, phiên bản trình duyệt, viewport và tier:

- `npm run benchmark:atelier` — frame time theo tier, draw call, tam giác và focus pull.
- `npm run benchmark:particles` — frame time của engine hạt cũ, theo tier và trạng thái.
- `npm run benchmark:environments` — 12 lần chuyển thế giới của engine cũ.
- `npm run benchmark:gestures` — pipeline JavaScript sau landmark, tách khỏi inference.
- `npm run measure:camera` — đo webcam thật: coverage, inference percentile, FPS của tracker.

Bằng chứng: [`docs/benchmarks/`](docs/benchmarks/) · gate:
[`P1`](docs/P1-GATE.md) · [`P2`](docs/P2-GATE.md) · [`P3`](docs/P3-GATE.md) ·
[`P4`](docs/P4-GATE.md) · [`P5`](docs/P5-GATE.md) · [`P6`](docs/P6-GATE.md) ·
[`P7`](docs/P7-GATE.md).

## Riêng tư theo thiết kế

- Không analytics, không cookie, không telemetry, không fingerprint, không font
  tải từ CDN. Font được bundle cùng ứng dụng.
- Chỉ `localStorage` cho cài đặt (`noel.settings.v1`) và tiến trình đã mở thế giới
  (`noel.visits.v1`); không có tài khoản và không có server ứng dụng.
- Service worker chỉ cache phản hồi same-origin của chính ứng dụng (vỏ HTML, JS/CSS
  đã băm, font, biểu tượng và asset cảnh); không push, không đồng bộ nền.
- Camera chỉ mở sau hai thao tác rõ ràng, xử lý hoàn toàn cục bộ, có nút dừng và
  tự dừng khi tab bị ẩn hoặc WebGL context mất.
- MediaPipe runtime và model là asset same-origin, được tạo bằng
  `npm run setup:assets`; không commit binary vào repository.
- HDRI và texture tuyết/vỏ cây là bảy file CC0 same-origin, được tạo bằng
  `npm run setup:scenery`; không commit binary và không gọi CDN lúc chạy.

Đọc toàn bộ data inventory tại [`docs/PRIVACY.md`](docs/PRIVACY.md).

## Bắt đầu

Yêu cầu: **Node.js >= 22.12**, npm 11+, trình duyệt có WebGL2.

```bash
npm ci
npm run dev
```

Mở <http://localhost:5173>. Ứng dụng bắt đầu bằng tiếng Việt; đổi sang tiếng Anh
bằng **EN** ở góc trên hoặc trong Settings. Bước vào khoảng rừng rồi chọn quà
bằng chuột, chạm hoặc `1`–`7`; `0` mở ngôi sao.

### Camera (P3, tùy chọn)

```bash
npm run setup:assets   # tạo public/mediapipe từ node_modules + model local
npm run measure:camera # đo webcam thật, chỉ ghi số liệu
```

`setup:assets` cần model `hand_landmarker.task`; script tìm theo thứ tự trong
[`scripts/setup-assets.mjs`](scripts/setup-assets.mjs) hoặc nhận
`--model <path>` / `NOEL_HAND_MODEL`.
Asset đã tạo nằm trong `public/mediapipe/` và bị gitignore. Ứng dụng vẫn build
bình thường khi chưa có asset.

### Lệnh

| Lệnh                             | Việc                                                                      |
| -------------------------------- | ------------------------------------------------------------------------- |
| `npm run dev`                    | Vite dev server, cổng 5173                                                |
| `npm run build` / `preview`      | Build production / serve bản build                                        |
| `npm run verify`                 | typecheck, lint, format, unit test, integrity check, build, bundle budget |
| `npm run test:browser`           | Playwright journey + axe                                                  |
| `npm run benchmark:particles`    | Đo hạt theo tier/trạng thái                                               |
| `npm run benchmark:environments` | Đo chuyển thế giới và tài nguyên                                          |
| `npm run benchmark:gestures`     | Đo pipeline gesture bằng landmark tổng hợp                                |
| `npm run benchmark:atelier`      | Đo khung hình, draw call, tam giác và focus pull của Atelier              |
| `npm run benchmark:hand-camera`  | Đo chi phí khung hình của hand camera bằng landmark tổng hợp              |
| `npm run measure:camera`         | Đo webcam thật (cần người và camera)                                      |
| `npm run setup:scenery`          | Tải HDRI + texture CC0 đã pin vào `public/scenery/`                       |
| `npm run package:release`        | Đóng gói `dist/` tất định, kiểm tra 2 lần và ghi `.sha256`                |
| `npm run check`                  | Kiểm tra file, version, i18n, privacy và bằng chứng benchmark             |
| `npm run check:bundle`           | Ngân sách byte raw/gzip của JS/CSS ban đầu và chunk vision lazy           |
| `npm run icons:generate`         | Vẽ lại biểu tượng PWA và ảnh xã hội (không cần thư viện ngoài)            |
| `npm run docs:screenshots`       | Chụp lại ảnh tài liệu                                                     |

`npm run verify` không chạy browser test; CI chạy chúng trong job riêng với
Playwright Chromium.

## Lộ trình

| Phase | Chủ đề                                                         | Trạng thái            |
| ----- | -------------------------------------------------------------- | --------------------- |
| P0    | Nền tảng và pipeline giao hàng                                 | ✅ đã ship            |
| P1    | Particle engine và bảy trạng thái                              | ✅ đã ship            |
| P2    | Bốn thế giới dữ liệu                                           | ✅ đã ship            |
| P3    | Camera đồng thuận và hai bàn tay                               | ✅ đã ship            |
| P4    | Atelier: một cảnh Giáng sinh 3D                                | ✅ đã ship            |
| P5    | Realis: ánh sáng phim, bàn tay mở quà, bảy thế giới            | ✅ đã ship            |
| P6    | Release hardening và handover                                  | ✅ đã ship            |
| P7    | Official Edition: readiness, world depth, completion, platform | ✅ đã ship (`v7.0.0`) |

P4 đã ship dưới dạng `v4.0.0`; `v4.1.0` thêm hand camera; `v4.2.0` thêm bảy
hành trình món quà; `v4.2.1` thêm chòm sao bàn tay và lấy nét bằng đầu ngón trỏ;
`v4.2.2` làm tracking bền hơn qua dropout, pinch liên tục và giữ nút dừng camera
trên màn hình nhỏ; `v4.2.3` đưa mô hình MediaPipe vào bản dựng Pages và Release,
để camera hoạt động trên bản live. `v5.0.0` mở P5 bằng nền tảng render mới: HDRI
CC0 chiếu sáng bề mặt, bóng đổ mềm từ trăng, AgX, texture tuyết và vỏ cây — tất cả
tải sẵn lúc build và phục vụ same-origin. `v5.1.0` thêm thao tác chụm tay kéo nắp
quà: nắp mở theo tay, và hành trình món quà tiếp quản đúng độ mở đó. `v5.2.0` mở
thế giới đầu tiên: món quà ember dựng lên một lò sưởi đá thủ tục — bệ, kệ, ống
khói, than hồng, ngọn lửa và ánh sáng nhấp nháy — hiện ra cùng hành trình và tự
ẩn đi khi rời khỏi món quà. `v5.3.0` hoàn tất vòng bảy thế giới: rừng thông,
cổng ngà, đài thiên văn, chân nến vàng, cây mận và cửa kính băng, mỗi bối cảnh
được dựng một lần lúc mở cảnh và chỉ hiện khi món quà của nó được chọn.
`v6.0.0` đóng P6: bộ điều tiết độ phân giải/chất lượng thích ứng, đóng gói
release tất định kèm SHA-256, quy trình rollback/sự cố đã diễn tập, tài liệu
bàn giao, ma trận thiết bị và giao thức hiệu chuẩn webcam. Các phép đo thiết bị
di động, nhiệt/battery và webcam thật vẫn được ghi rõ là chưa đo.
`v6.1.0` (bản bảo trì sau P6) thêm âm thanh thủ tục: pad nền đổi hợp âm theo
từng thế giới quà, chuông tương tác và whoosh chuyển cảnh, tổng hợp bằng Web
Audio trên máy — mặc định tắt, có công tắc và âm lượng, và không bao giờ mở micro.
`v6.2.0` (bản bảo trì sau P6) thêm bộ scenery CC0 đầy đủ gồm 18 file (15,45 MiB
trong ngân sách 16 MiB) và đá PBR dựng sẵn tại lò sưởi.
`v7.0.0` đóng P7 — **Official Edition**: mỗi thế giới quà có sân khấu riêng, nhịp
thở khi đến, parallax tiền cảnh và bố cục riêng cho màn hình dọc; bản đồ thế giới,
tiến trình lưu riêng, liên kết `?gift=` và lời nhắn cuối cùng của ngôi sao khi mở
đủ bảy thế giới; hồi âm thủ tục theo từng thế giới, pad nhún dưới chuông và tạm
dừng khi ẩn tab; PWA chạy ngoại tuyến same-origin; bảng ghi công và giấy phép MIT.
`v7.1.0` (bản bảo trì) thêm vòng đời PWA trong Cài đặt — cài ứng dụng, trạng thái
trực tuyến/ngoại tuyến, vỏ ngoại tuyến và thông báo cập nhật chờ tải lại — và
lưu bản đo DPR cao `2560 × 1440` trên máy tham chiếu vào kho benchmark.
`v7.2.0` (bản bảo trì **Luminous Atelier**) là cuộc cải cách đồ họa toàn diện:
ánh sáng blue-hour dưới trăng, cực quang, dãy núi, tuyết có hồ băng và sương,
cây phủ sương với tuyết đọng và dây kim tuyến, quà có hoa văn và con dấu sáp,
tuyết rơi ba lớp, grade phim nâng cấp và bảy thế giới được tinh chỉnh; không
thêm phụ thuộc, yêu cầu mạng hay dữ liệu lưu mới. Trải nghiệm chính là một
khoảng rừng 3D dựng thủ công bằng code. Bằng chứng và phần chưa đo nằm trong
[`docs/P5-GATE.md`](docs/P5-GATE.md), [`docs/P6-GATE.md`](docs/P6-GATE.md),
[`docs/P7-GATE.md`](docs/P7-GATE.md),
[`docs/GRAPHICS-OVERHAUL.md`](docs/GRAPHICS-OVERHAUL.md),
[`docs/GIFT-PASSAGES.md`](docs/GIFT-PASSAGES.md) và
[`docs/HAND-CAMERA.md`](docs/HAND-CAMERA.md).
`v7.3.0` (bản bảo trì **Greeting & Aurora**) thêm thiệp Giáng sinh chia sẻ được
qua URL fragment `#to=&from=&msg=` (đếm ngược, trả lời nhanh), Web Share gốc kèm
sao chép liên kết dự phòng, sao băng trong bầu trời cực quang và dải đèn thủ tục
quanh cây thông theo tier; không thêm phụ thuộc, khóa lưu trữ hay analytics, URL
fragment được ghi trong [`docs/PRIVACY.md`](docs/PRIVACY.md) §8. `v7.3.1` tinh
chỉnh nút vào khu rừng của thiệp chia sẻ, làm mới ảnh tài liệu và lưu benchmark
`graphics-7.3-after.json`; không đổi bề mặt dữ liệu. Chi tiết phase:
[`docs/ROADMAP.md`](docs/ROADMAP.md).

## Tài liệu

| Tài liệu                                                     | Nội dung                                      |
| ------------------------------------------------------------ | --------------------------------------------- |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)               | Luồng render, simulation, input và lifecycle  |
| [`docs/DECISIONS.md`](docs/DECISIONS.md)                     | ADR: những lựa chọn và cái giá của chúng      |
| [`docs/P0`](docs/P0-GATE.md)…[`P7`](docs/P7-GATE.md)         | Gate criteria và bằng chứng từng phase        |
| [`docs/HANDOVER.md`](docs/HANDOVER.md)                       | Checklist bàn giao cho maintainer / AI agent  |
| [`docs/RELEASE-RUNBOOK.md`](docs/RELEASE-RUNBOOK.md)         | Release, rollback, sự cố và trạng thái ký tag |
| [`docs/DEVICE-MATRIX.md`](docs/DEVICE-MATRIX.md)             | Ma trận thiết bị, giao thức nhiệt/battery     |
| [`docs/GESTURE-CALIBRATION.md`](docs/GESTURE-CALIBRATION.md) | Ngưỡng gesture và giao thức hiệu chuẩn webcam |
| [`docs/benchmarks/README.md`](docs/benchmarks/README.md)     | Lưu trữ bằng chứng benchmark và giới hạn      |
| [`docs/ASSETS.md`](docs/ASSETS.md)                           | Mọi asset, nguồn, licence và cách pin         |
| [`docs/HAND-CAMERA.md`](docs/HAND-CAMERA.md)                 | Mapping tay → camera, focus và khung theo tay |
| [`docs/GIFT-PASSAGES.md`](docs/GIFT-PASSAGES.md)             | Bảy thế giới, timing, skip và accessibility   |
| [`docs/GRAPHICS-OVERHAUL.md`](docs/GRAPHICS-OVERHAUL.md)     | Cải cách đồ họa Luminous Atelier (v7.2.0)     |
| [`docs/PRIVACY.md`](docs/PRIVACY.md)                         | Data inventory và chính sách camera           |
| [`docs/ROADMAP.md`](docs/ROADMAP.md)                         | Bảy phase và điều kiện đóng gate              |
| [`CHANGELOG.md`](CHANGELOG.md)                               | Mọi thay đổi người dùng nhìn thấy             |
| [`AGENTS.md`](AGENTS.md)                                     | Hợp đồng cho contributor người và AI          |

## Đóng góp

Đọc [`AGENTS.md`](AGENTS.md) trước khi mở nhánh. Tóm tắt: một thay đổi logic
trên một PR, conventional commit, `npm run verify` và `npm run test:browser` phải
xanh, `main` chỉ nhận qua pull request, và không merge/tag thay con người.

Nếu bạn tìm thấy lỗi hoặc muốn đề xuất một hướng art direction, mở issue kèm
browser, GPU, viewport và cách tái hiện. Đừng gửi ảnh hoặc video có mặt người
trong đó.

## English

NOËL is a cinematic Christmas clearing built with WebGL2, Three.js and
TypeScript. A procedural fir, seven hand-placed gifts and a star stand in a
moonlit snow field; selecting a gift pulls depth-of-field focus and opens a
bilingual message.

- **Greeting & Aurora (v7.3.0 maintenance):** a floating **Send a card** dialog
  composes a greeting shared through the URL fragment `#to=&from=&msg=`, opens
  incoming cards with a Christmas countdown and reply prefill, uses native Web
  Share when available and falls back to clipboard copy or manual selection.
  Shooting stars cross the blue-hour aurora sky (off with reduced motion and
  faded during passages) and a tier-gated additive light ribbon winds around the
  fir. No new dependency, storage key, analytics or third-party request; see
  [`docs/PRIVACY.md`](docs/PRIVACY.md) §8 and ADR-047.
- **Greeting polish (v7.3.1 maintenance):** a shared card opened over the intro
  enters the clearing in one click, synchronous Web Share failures stay
  recoverable with the visible link, documentation screenshots add the shared
  card capture (`docs/assets/p4-greeting.jpg`), and
  `docs/benchmarks/graphics-7.3-after.json` archives the reference run (`293`
  clearing draws, p95 `16.9 ms`, `0` console errors). No data-surface change.
- **Luminous Atelier (v7.2.0 maintenance):** a procedural graphics overhaul of
  the clearing and seven worlds — blue-hour sky with an aurora curtain and a low
  framed moon, snow-capped mountain ridge ring, mist band, snow ground with a
  frozen pond and drifting mist, frosted fir with snow clumps, garland and star
  flare, patterned gift wrap with wax seals and rebuilt bows, three-layer
  snowfall, multi-tap halation and dithering, and retuned world staging, lights
  and blue-hour palettes. See [`docs/GRAPHICS-OVERHAUL.md`](docs/GRAPHICS-OVERHAUL.md)
  and the `graphics-7.2-before/after.json` benchmarks.
- **PWA lifecycle (v7.1.0 maintenance):** Settings → App & offline shows online
  or offline state and whether the same-origin shell is ready, offers **Install
  app** when the browser fires `beforeinstallprompt`, and offers **Reload to
  update** after a newer worker takes control. State is in memory only and an
  update never reloads the scene without the visitor. The high-DPR reference
  archive `docs/benchmarks/p7-atelier-hidpi.json` records `2560 × 1440`, DPR `2`
  on the reference RTX 5060 Laptop host (`auto`/`high` p95 `16.9 ms`, `ultra`
  `17 ms`, `cinematic` `33.2 ms`, stages `17–17.1 ms`), one machine at the 60 Hz
  cap — not a mobile or true-4K claim.
- **P7 — Official Edition shipped as `v7.0.0`:** live at
  [hoangquanqn2011-spec.github.io/noel-christmas-universe](https://hoangquanqn2011-spec.github.io/noel-christmas-universe/).
  The seven worlds stand on separate stages with an arrival beat, foreground
  parallax and portrait-aware composition. A world atlas in Settings, a local
  visit record (`noel.visits.v1`), `?gift=` deep links and a star finale complete
  the journey. The audio engine now has a procedural reverb per world, pad
  ducking under chimes and suspends on a hidden tab. A versioned same-origin
  service worker and manifest make the app installable and offline-capable
  after the first visit, and the credits panel names every licence. See
  [`docs/P7-GATE.md`](docs/P7-GATE.md) for evidence and the not-measured list.
- **Separate stages (v6.2.0 maintenance):** each gift's world now stands on its
  own stage on a ring around the clearing, and the arrival camera lands on the
  clearing-facing side looking outward, so the tree and gift row leave the
  frame. Procedural fallback, local-only privacy and all input paths are
  unchanged; see [`docs/GIFT-PASSAGES.md`](docs/GIFT-PASSAGES.md).
- **Procedural audio (v6.1.0):** an output-only Web Audio engine adds a quiet
  pad that follows each gift's chord, bell transients and a passage whoosh, with
  a sound switch and volume in Settings. Nothing is captured or downloaded;
  sound is off by default and the context is created only inside a gesture.
- **Adaptive governor (v6.0.0):** every `0.5 s` the pure `QualityGovernor` reads
  p95 frame time, warms up for `4` samples, lowers render scale in fixed steps
  under sustained slow frames (`p95 > 22 ms`) and raises it back under headroom.
  Only `AUTO` may step the effective tier down/up, capped at its starting tier
  and `ULTRA`; `CINEMATIC` is never automatic and manual tiers are never
  rewritten. The HUD and `snapshot().governor` expose the state. No physical
  mobile or low-end device measurement exists yet; see
  [`docs/DEVICE-MATRIX.md`](docs/DEVICE-MATRIX.md).
- **Release hardening (v6.0.0):** `npm run package:release` builds a deterministic
  ZIP of `dist/` twice, verifies byte equality and writes a sibling `.sha256`;
  the Release workflow checks tag provenance, packages, and publishes both
  assets. Rollback is a `workflow_dispatch` of Deploy GitHub Pages with
  `ref=<tag>`; the flow and incident/postmortem templates were exercised in a
  live rollback drill. Tags are annotated but not cryptographically signed (no
  signing key is configured); the runbook is in
  [`docs/RELEASE-RUNBOOK.md`](docs/RELEASE-RUNBOOK.md).
- **Pinch-grab:** with the optional camera on, pinching near a lid and pulling
  upward opens that gift. The lid follows the hand up to 62% of its travel, a
  short pull settles back, and a real pull hands the current aperture to the
  gift passage so the lid never snaps. Pointer, keyboard and touch still open a
  gift directly. The grab thresholds are covered by unit tests and a synthetic
  browser journey; real-webcam reliability is not claimed.
- **Filmic foundation:** the clearing is lit by a pinned CC0 HDRI through a PMREM
  environment, tone-mapped with AgX, and grounded by PCF soft shadows. Snow and
  bark read CC0 albedo/normal/roughness maps, gift wrap carries procedural paper
  grain, and the whole set is downloaded at build time and served from this
  origin. A build without it keeps the procedural look and reports
  `realis.hdri: false`.
- **Gift passages:** opening any of the seven gifts carries the clearing into
  that gift's own world — palette, lights, film grade, motes and a camera move —
  then reveals its message. The journey is 2.2 s, skippable by button or Escape,
  and reduced motion jumps straight to arrival while keeping the palette. Since
  `v5.3.0`, every gift raises an authored procedural set: a fieldstone hearth,
  a snow-capped pine stand, an ivory arch, a brass telescope, a gold candelabra,
  a blossoming plum tree or an ice door. Each set is built once at scene start
  on its own stage around the clearing and the arrival camera frames only that
  stage, with a one-shot arrival beat, foreground parallax and portrait framing;
  no binary asset is involved.
- **Hand camera:** with the optional camera on, one hand frames the orbit and
  height, two hands dolly by spread, and a continuously read pinch opens the
  bokeh aperture. A fine constellation traces the fingers, and the index fingertip
  racks focus to the tree, a gift or the star; a pinch focuses the tether midpoint
  and a selection keeps priority. A short dropout coasts the last pose for up to
  180 ms, and two on-screen frames follow the palms and stay on small screens. A
  persistent Stop control stays reachable on mobile. The MediaPipe runtime and
  the pinned hand model ship with the build, so the camera loads both from the
  same origin.
- **The clearing stays mostly procedural:** tree geometry, gifts, sky, snowfall
  and gift wrap are generated at runtime. The only bundled binaries are the local
  MediaPipe hand landmarker, the 18 CC0 scenery files and the generated PWA icons
  and social preview; there are no runtime third-party requests.
- **P3 is shipped:** consent-gated MediaPipe tracking, one-hand pointer, pinch
  and push bursts, two-hand scale/rotation, plus a pointer/keyboard/touch
  fallback. No accuracy or latency claim is made until it is measured on a real
  camera.
- **Privacy:** local-only camera processing, no recording, no upload,
  `localStorage` only (`noel.settings.v1` and `noel.visits.v1`), a same-origin
  offline cache, no microphone, no analytics or third-party runtime requests.
- **Performance:** capability budgets, not promises. Measured evidence lives in
  [`docs/P5-GATE.md`](docs/P5-GATE.md), [`docs/P6-GATE.md`](docs/P6-GATE.md),
  [`docs/P7-GATE.md`](docs/P7-GATE.md) and
  [`docs/benchmarks/README.md`](docs/benchmarks/README.md); the P7 readiness
  benchmark records `1440 × 900` DPR 1 and the `v7.1.0` archive adds one
  `2560 × 1440` DPR 2 run on the reference desktop, both at the 60 Hz display
  cap. Mobile, low-end, true 4K, thermal, battery and real-webcam calibration
  remain explicitly unmeasured.

```bash
npm ci
npm run dev
```

Read [`AGENTS.md`](AGENTS.md), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and
the current gate before contributing. Human approval is required for merge and
release.

## Versioning và rollback

- `main` được bảo vệ và chỉ nhận thay đổi qua pull request.
- Release là annotated tag (`v0.1.0` … `v7.3.1`) kèm GitHub Release, cùng
  `noel-vX.Y.Z-dist.zip` tất định và file `.sha256`.
- Mỗi release tái lập được từ tag bằng `npm ci && npm run build`; gói release
  được kiểm tra tất định bằng `npm run package:release`.
- Rollback: chạy lại **Deploy GitHub Pages** trên tag trước
  (`gh workflow run deploy-pages.yml --ref main -f ref=v7.3.0`), hoặc revert
  merge commit. Quy trình đầy đủ, mẫu sự cố/postmortem và trạng thái ký tag nằm
  trong [`docs/RELEASE-RUNBOOK.md`](docs/RELEASE-RUNBOOK.md). Không xóa tag đã
  release; ghi lại sự cố.
- Tag hiện là annotated nhưng **chưa được ký mật mã** vì repository chưa có khóa
  ký; workflow Release cảnh báo điều này thay vì che giấu. Không có tuyên bố
  "signed release" cho tới khi có tag xác minh được.

## License

Mã nguồn và tác phẩm thủ tục của NOËL được phát hành theo giấy phép
[MIT](LICENSE) — quyết định của chủ dự án chốt cho `v7.0.0`. Tài nguyên bên thứ ba
giữ giấy phép riêng: Three.js (MIT), MediaPipe Tasks Vision (Apache-2.0), ảnh HDRI
và texture snow/bark của Poly Haven (CC0 1.0), phông Playfair Display và
Be Vietnam Pro qua Fontsource (SIL OFL 1.1). Tag phát hành là annotated nhưng
chưa ký mật mã vì repository chưa có khóa ký.

## Credits

Built with [Three.js](https://threejs.org/), [Vite](https://vite.dev/),
[TypeScript](https://www.typescriptlang.org/),
[MediaPipe Tasks](https://ai.google.dev/edge/mediapipe/solutions/guide),
[Vitest](https://vitest.dev/), [Playwright](https://playwright.dev/) and
[axe-core](https://github.com/dequelabs/axe-core). Typography: Playfair Display
and Be Vietnam Pro via Fontsource (SIL OFL 1.1). Scenery: Poly Haven HDRI, snow
and bark textures (CC0 1.0). Biểu tượng PWA, ảnh xã hội và benchmark trong repo
do dự án tự tạo. Bảng ghi công đầy đủ có trong **Cài đặt → Ghi công và giấy
phép**.

---

<p align="center">
  <a href="https://github.com/hoangquanqn2011-spec/noel-christmas-universe/stargazers"><img alt="Star NOËL" src="https://img.shields.io/github/stars/hoangquanqn2011-spec/noel-christmas-universe?style=social" /></a>
</p>

<p align="center"><em>Nếu NOËL khiến bạn dừng lại một nhịp, một ngôi sao giúp người khác tìm thấy nó.</em></p>
