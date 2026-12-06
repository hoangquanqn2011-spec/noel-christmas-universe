<p align="center">
  <img src="docs/assets/showcase-banner.svg" alt="NOËL — Christmas Interactive Universe. A universe of light, particles and motion." width="100%" />
</p>

<p align="center">
  <a href="https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/hoangquanqn2011-spec/noel-christmas-universe/ci.yml?branch=main&style=flat-square&label=CI" /></a>
  <a href="https://github.com/hoangquanqn2011-spec/noel-christmas-universe/actions/workflows/deploy-pages.yml"><img alt="Deploy" src="https://img.shields.io/github/actions/workflow/status/hoangquanqn2011-spec/noel-christmas-universe/deploy-pages.yml?branch=main&style=flat-square&label=deploy" /></a>
  <a href="https://hoangquanqn2011-spec.github.io/noel-christmas-universe/"><img alt="Live v0.3.0" src="https://img.shields.io/badge/live-v0.3.0-d7b56d?style=flat-square" /></a>
  <a href="https://github.com/hoangquanqn2011-spec/noel-christmas-universe/pull/23"><img alt="P3 in review" src="https://img.shields.io/badge/P3-in_review-9fd4f2?style=flat-square" /></a>
  <img alt="WebGL2" src="https://img.shields.io/badge/WebGL2-required-0b1020?style=flat-square" />
  <img alt="Privacy: local only" src="https://img.shields.io/badge/privacy-local--only-2f6f5e?style=flat-square" />
</p>

<h2 align="center">Một vũ trụ Giáng sinh, tạo nên từ chính bạn.</h2>

<p align="center">
  <strong>NOËL</strong> là một nhạc cụ ánh sáng điện ảnh: bảy hình dạng hạt, bốn thế giới
  Giáng sinh và một sân khấu WebGL2 phản ứng với bàn tay, con trỏ và bàn phím.
</p>

<p align="center">
  <a href="https://hoangquanqn2011-spec.github.io/noel-christmas-universe/"><strong>Bước vào vũ trụ →</strong></a>
  &nbsp;·&nbsp;
  <a href="docs/ARCHITECTURE.md">Kiến trúc</a>
  &nbsp;·&nbsp;
  <a href="#bắt-đầu">Chạy trên máy</a>
</p>

<img src="docs/assets/showcase-stage.jpg" alt="Sân khấu NOËL: cây thông ánh sáng trong thế giới Hoàng kim" width="100%" />

<p align="center"><sub>Ảnh chụp 1440 × 900 từ bản dựng P3, đã ẩn giao diện để thấy rõ tác phẩm.</sub></p>

> **Trạng thái · Status**
> `v0.3.0` (P2) đang chạy tại [bản live](https://hoangquanqn2011-spec.github.io/noel-christmas-universe/).
> P3 — camera đồng thuận và điều khiển hai tay — đang ở [PR #23](https://github.com/hoangquanqn2011-spec/noel-christmas-universe/pull/23),
> chưa lên bản live. Nhánh `feat/world-foundation` thêm **một** sân khấu tuyết 3D
> quanh hệ hạt; đây là bản dựng chưa phát hành, không phải bốn thế giới 3D hoàn
> chỉnh. Mọi con số hiệu năng nằm trong [`docs/`](docs/) và không phải lời hứa cho
> thiết bị của bạn.

---

## Đây không phải một trang Giáng sinh

Không có dashboard. Không có feed. Không có vòng quay may mắn.

Có một khoảng tối, một cỗ máy hạt chạy bằng GPU, và bốn cách để ánh sáng kể câu
chuyện Giáng sinh. Bạn bước vào, đổi thế giới, đổi hình dạng, rồi dùng tay hoặc
con trỏ để khuấy động nó. Mọi thứ còn lại được để cho ánh sáng.

NOËL được xây như một nhạc cụ — có nhịp, có khoảng lặng, có giới hạn — chứ không
phải một hiệu ứng trình diễn. Đó là lý do mỗi thế giới có một bảng màu, một chất
liệu và một nhịp chuyển riêng; mỗi hình dạng có một silhouette riêng; và mọi
chuyển động đều có thể dừng lại.

## Điều làm nên NOËL

| Tính năng                  | Điều bạn cảm nhận                                                                                                                  |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| **Bảy hình dạng ánh sáng** | Cây thông, Pháo hoa, Thiên hà, Tuyết, Cực quang, Ngôi sao, Món quà. Bảy silhouette, bảy cách để cùng một hệ hạt trở nên khác biệt. |
| **Bốn thế giới**           | Hoàng kim, Băng giá, Cổ điển, Cyber. Chuyển thế giới bằng crossfade 1.2 giây, không dựng lại scene, không cấp phát thêm GPU.       |
| **Sân khấu có chiều sâu**  | Bản chưa phát hành: một khoảng rừng tuyết procedural, mặt đất gợn sóng, thông, trăng, cực quang và tuyết rơi có parallax thật.     |
| **GPGPU thật**             | Mô phỏng vị trí và vận tốc bằng ping-pong render target; một lệnh vẽ instanced cho toàn bộ hạt.                                    |
| **Camera có đồng thuận**   | P3: MediaPipe chạy cục bộ sau thao tác đồng ý rõ ràng. Không auto-start, không ghi hình, không gửi frame đi đâu.                   |
| **Tiếng Việt trước**       | Mặc định tiếng Việt, đủ key tiếng Anh, bàn phím đầy đủ, focus nhìn thấy, tôn trọng reduced motion.                                 |
| **Đo lường công khai**     | Benchmark ghi lại máy, trình duyệt, viewport, tier và percentile — không có "60 FPS" được viết ra khi chưa đo.                     |

## Bốn thế giới

| <img src="docs/assets/p2-golden.jpg" alt="Giáng sinh Hoàng kim" width="480" />       | <img src="docs/assets/p2-frozen.jpg" alt="Giáng sinh Băng giá" width="480" />              |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| **Hoàng kim**<br>Ánh nến hổ phách, bụi vàng lơ lửng, những vòm sáng như thánh đường. | **Băng giá**<br>Băng lam, bạc và sương giá — một buổi tối tĩnh đến mức nghe được ánh sáng. |

| <img src="docs/assets/p2-classic.jpg" alt="Giáng sinh Cổ điển" width="480" />           | <img src="docs/assets/p2-cyber.jpg" alt="Giáng sinh Cyber" width="480" />                    |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| **Cổ điển**<br>Thông xanh, đỏ son và vàng ấm — Giáng sinh như một ký ức còn nguyên vẹn. | **Cyber**<br>Đêm midnight, cyan và magenta, nhịp sáng chính xác như một thành phố tương lai. |

<p align="center"><sub>Ảnh mobile: <a href="docs/assets/p2-mobile-golden.jpg">Hoàng kim</a> · <a href="docs/assets/p2-mobile-frozen.jpg">Băng giá</a> · <a href="docs/assets/p2-mobile-classic.jpg">Cổ điển</a> · <a href="docs/assets/p2-mobile-cyber.jpg">Cyber</a>. Art direction và bằng chứng chuyển cảnh: <a href="docs/P2-GATE.md">P2 gate</a>.</sub></p>

## Sân khấu 3D đầu tiên (chưa phát hành)

| <img src="docs/assets/world-golden.jpg" alt="Khoảng rừng tuyết 3D trong thế giới Hoàng kim" width="640" /> | <img src="docs/assets/world-cyber.jpg" alt="Khoảng rừng tuyết 3D trong thế giới Cyber" width="640" /> |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Hoàng kim**                                                                                              | **Cyber**                                                                                             |

Đây là nhánh `feat/world-foundation`, chưa nằm trong bản live: một khoảng rừng
tuyết procedural bao quanh cây hạt, với camera phối cảnh, sương mù, trăng, thông
và tuyết rơi có chiều sâu. Bốn thế giới ở trên vẫn là bốn bảng màu chứ chưa phải
bốn môi trường 3D riêng. Không có texture, GLTF, physics hay post-processing
trong lát cắt này. Chi tiết, ngân sách theo tier và số đo:

- [Kiến trúc sân khấu](docs/WORLD.md)
- [Số đo thô](docs/benchmarks/world.json)

## Bảy hình dạng

| <img src="docs/assets/p1-tree.jpg" alt="Cây thông" width="230" /> | <img src="docs/assets/p1-explosion.jpg" alt="Pháo hoa" width="230" /> | <img src="docs/assets/p1-galaxy.jpg" alt="Thiên hà" width="230" /> | <img src="docs/assets/p1-snowfall.jpg" alt="Tuyết" width="230" /> |
| ----------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------- |
| **Cây thông**                                                     | **Pháo hoa**                                                          | **Thiên hà**                                                       | **Tuyết**                                                         |

| <img src="docs/assets/p1-aurora.jpg" alt="Cực quang" width="230" /> | <img src="docs/assets/p1-star.jpg" alt="Ngôi sao" width="230" /> | <img src="docs/assets/p1-gift.jpg" alt="Món quà" width="230" /> |
| ------------------------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------- |
| **Cực quang**                                                       | **Ngôi sao**                                                     | **Món quà**                                                     |

Mỗi hình dạng là một target generation khác nhau trong worker, không phải một
texture đổi màu. Chuyển trạng thái là một morph có thời lượng, không phải cắt
cảnh.

## Điều khiển

| Đầu vào              | Bạn có thể làm                                                                               |
| -------------------- | -------------------------------------------------------------------------------------------- |
| **Con trỏ / chạm**   | Khuấy động trường hạt; kéo và thả để tạo quán tính. `pointermove` không bao giờ khóa cử chỉ. |
| **Bàn phím**         | `1`–`7` đổi hình dạng, `E` đổi thế giới, `Esc` đóng phần đang mở, đầy đủ đường dẫn focus.    |
| **Rail**             | Chọn trực tiếp bảy hình dạng và bốn thế giới; trạng thái được lưu lại cho lần sau.           |
| **Camera + bàn tay** | P3: một tay điều khiển con trỏ, pinch tạo burst, xòe tay tạo push, hai tay scale và xoay.    |

> **Camera chỉ bật sau khi bạn đồng ý.** Không có auto-start, không có micro, không
> ghi hình và không upload. Frame chỉ tồn tại trong phần tử video ẩn và được xử lý
> cục bộ bởi MediaPipe; nút dừng luôn hiện trên sân khấu. P3 chưa được đo trên
> webcam thật, nên chưa có tuyên bố về độ chính xác hay độ trễ — xem
> [`docs/P3-GATE.md`](docs/P3-GATE.md).

## Bên trong cỗ máy

```mermaid
flowchart LR
  I["Pointer · keyboard · touch"] --> R["InputRouter"]
  C["Camera consent"] --> T["HandTracker<br/>MediaPipe, local"]
  T --> F["FeatureExtractor<br/>OneEuroFilter"]
  F --> G["GestureStateMachine"]
  G --> R
  R --> P["Runtime<br/>one GestureControl"]
  P --> S["GPGPU particles<br/>shader backdrop"]
```

- **WebGL2 + Three.js** — ping-pong simulation targets, một instanced draw, không
  có đường render thứ hai.
- **TypeScript thuần** — UI DOM không framework, design system bằng CSS token.
- **Vite + Zod** — build nhanh, settings được validate trước khi hydrate.
- **MediaPipe Tasks** — landmarker tải lazy sau consent, GPU trước, CPU fallback.
- **Vitest + Playwright + axe** — unit, browser journey và kiểm tra accessibility.

Kiến trúc đầy đủ, kể cả lý do đằng sau từng quyết định:
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) ·
[`docs/DECISIONS.md`](docs/DECISIONS.md).

## Hiệu năng, đo hay không nói

| Tier           | Ngân sách hạt | Tự động | Ghi chú                           |
| -------------- | ------------: | :-----: | --------------------------------- |
| `LOW`          |        16.384 |   có    | fallback WebGL2                   |
| `BALANCED`     |        65.536 |   có    | đồ họa tích hợp                   |
| `HIGH`         |       262.144 |   có    | mặc định trên máy đủ khả năng     |
| `ULTRA`        |     1.048.576 |   có    | trần của chế độ tự động           |
| `CINEMATIC 2M` |     2.097.152 |  không  | thủ công, thử nghiệm, có cảnh báo |

Đây là **ngân sách năng lực**, không phải cam kết FPS. `AUTO` không bao giờ chọn
`CINEMATIC 2M`; tier chỉ được mở khi thiết bị báo WebGL2 và giới hạn texture cần
thiết. Mọi phép đo ghi lại GPU, phiên bản trình duyệt, viewport và tier:

- `npm run benchmark:particles` — frame time theo tier và trạng thái, kèm JSON.
- `npm run benchmark:environments` — 12 lần chuyển thế giới, tài nguyên trước/sau.
- `npm run benchmark:gestures` — pipeline JavaScript sau landmark, tách khỏi inference.
- `npm run measure:camera` — đo webcam thật: coverage, inference percentile, FPS của tracker.

Bằng chứng: [`docs/benchmarks/`](docs/benchmarks/) · gate:
[`P1`](docs/P1-GATE.md) · [`P2`](docs/P2-GATE.md) · [`P3`](docs/P3-GATE.md).

## Riêng tư theo thiết kế

- Không analytics, không cookie, không telemetry, không fingerprint, không font
  tải từ CDN. Font được bundle cùng ứng dụng.
- Chỉ `localStorage` cho settings; không có tài khoản và không có server ứng dụng.
- Camera chỉ mở sau hai thao tác rõ ràng, xử lý hoàn toàn cục bộ, có nút dừng và
  tự dừng khi tab bị ẩn hoặc WebGL context mất.
- MediaPipe runtime và model là asset same-origin, được tạo bằng
  `npm run setup:assets`; không commit binary vào repository.

Đọc toàn bộ data inventory tại [`docs/PRIVACY.md`](docs/PRIVACY.md).

## Bắt đầu

Yêu cầu: **Node.js >= 22.12**, npm 11+, trình duyệt có WebGL2.

```bash
npm ci
npm run dev
```

Mở <http://localhost:5173>. Ứng dụng bắt đầu bằng tiếng Việt; đổi sang tiếng Anh
bằng **EN** ở góc trên hoặc trong Settings. Vào sân khấu rồi dùng rail, `1`–`7`
và `E`.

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

| Lệnh                             | Việc                                                          |
| -------------------------------- | ------------------------------------------------------------- |
| `npm run dev`                    | Vite dev server, cổng 5173                                    |
| `npm run build` / `preview`      | Build production / serve bản build                            |
| `npm run verify`                 | typecheck, lint, format, unit test, integrity check, build    |
| `npm run test:browser`           | Playwright journey + axe                                      |
| `npm run benchmark:particles`    | Đo hạt theo tier/trạng thái                                   |
| `npm run benchmark:environments` | Đo chuyển thế giới và tài nguyên                              |
| `npm run benchmark:gestures`     | Đo pipeline gesture bằng landmark tổng hợp                    |
| `npm run measure:camera`         | Đo webcam thật (cần người và camera)                          |
| `npm run check`                  | Kiểm tra file, version, i18n, privacy và bằng chứng benchmark |
| `npm run docs:screenshots`       | Chụp lại ảnh tài liệu                                         |

`npm run verify` không chạy browser test; CI chạy chúng trong job riêng với
Playwright Chromium.

## Lộ trình

| Phase | Chủ đề                            | Trạng thái   |
| ----- | --------------------------------- | ------------ |
| P0    | Nền tảng và pipeline giao hàng    | ✅ đã ship   |
| P1    | Particle engine và bảy trạng thái | ✅ đã ship   |
| P2    | Bốn thế giới dữ liệu              | ✅ đã ship   |
| P3    | Camera đồng thuận và hai bàn tay  | 🔎 in review |
| P4    | Web Audio thủ tục và tương tác    | kế hoạch     |
| P5    | Hiệu năng, accessibility, polish  | kế hoạch     |
| P6    | Release hardening và handover     | kế hoạch     |

P4 chưa bắt đầu. P3 chỉ đóng khi có bằng chứng webcam thật và PR được merge —
không có bước nhảy phase nào bị bỏ qua. Chi tiết:
[`docs/ROADMAP.md`](docs/ROADMAP.md).

## Tài liệu

| Tài liệu                                             | Nội dung                                     |
| ---------------------------------------------------- | -------------------------------------------- |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)       | Luồng render, simulation, input và lifecycle |
| [`docs/DECISIONS.md`](docs/DECISIONS.md)             | ADR: những lựa chọn và cái giá của chúng     |
| [`docs/P0`](docs/P0-GATE.md)…[`P3`](docs/P3-GATE.md) | Gate criteria và bằng chứng từng phase       |
| [`docs/PRIVACY.md`](docs/PRIVACY.md)                 | Data inventory và chính sách camera          |
| [`docs/ROADMAP.md`](docs/ROADMAP.md)                 | Bảy phase và điều kiện đóng gate             |
| [`CHANGELOG.md`](CHANGELOG.md)                       | Mọi thay đổi người dùng nhìn thấy            |
| [`AGENTS.md`](AGENTS.md)                             | Hợp đồng cho contributor người và AI         |

## Đóng góp

Đọc [`AGENTS.md`](AGENTS.md) trước khi mở nhánh. Tóm tắt: một thay đổi logic
trên một PR, conventional commit, `npm run verify` và `npm run test:browser` phải
xanh, `main` chỉ nhận qua pull request, và không merge/tag thay con người.

Nếu bạn tìm thấy lỗi hoặc muốn đề xuất một hướng art direction, mở issue kèm
browser, GPU, viewport và cách tái hiện. Đừng gửi ảnh hoặc video có mặt người
trong đó.

## English

NOËL is a cinematic, gesture-reactive Christmas light instrument built with
WebGL2, Three.js and TypeScript. Seven particle formations — tree, fireworks,
galaxy, snowfall, aurora, star and gift — live inside four art-directed worlds:
Golden, Frozen, Classic and Cyber.

- **P2 is live:** `v0.3.0` at
  [hoangquanqn2011-spec.github.io/noel-christmas-universe](https://hoangquanqn2011-spec.github.io/noel-christmas-universe/).
- **P3 is in review:** consent-gated MediaPipe tracking, one-hand pointer, pinch
  and push bursts, two-hand scale/rotation, plus a pointer/keyboard/touch
  fallback. No accuracy or latency claim is made until it is measured on a real
  camera.
- **Privacy:** local-only camera processing, no recording, no upload,
  `localStorage` settings, no analytics or third-party runtime requests.
- **Performance:** capability budgets, not promises. Measured evidence lives in
  [`docs/benchmarks/`](docs/benchmarks/).

```bash
npm ci
npm run dev
```

Read [`AGENTS.md`](AGENTS.md), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and
the current gate before contributing. Human approval is required for merge and
release.

## Versioning và rollback

- `main` được bảo vệ và chỉ nhận thay đổi qua pull request.
- Release là annotated tag (`v0.1.0`, `v0.2.0`, `v0.3.0`, …) kèm GitHub Release;
  P3 nhắm `v0.4.0`.
- Mỗi release tái lập được từ tag bằng `npm ci && npm run build`.
- Rollback: chạy lại **Deploy GitHub Pages** trên tag trước, hoặc revert merge
  commit. Không xóa tag đã release; ghi lại sự cố.

## License

Chưa chọn license. Repository công khai để review và cộng tác, nhưng không cấp
quyền tái sử dụng ngoài điều khoản của GitHub. Quyết định license là việc trước
`v1.0`; P2 đã ship mà chưa có license.

## Credits

Built with [Three.js](https://threejs.org/), [Vite](https://vite.dev/),
[TypeScript](https://www.typescriptlang.org/),
[MediaPipe Tasks](https://ai.google.dev/edge/mediapipe/solutions/guide),
[Vitest](https://vitest.dev/), [Playwright](https://playwright.dev/) and
[axe-core](https://github.com/dequelabs/axe-core). Typography: Playfair Display
and Be Vietnam Pro via Fontsource. Ảnh và benchmark trong repo do dự án tự tạo.

---

<p align="center">
  <a href="https://github.com/hoangquanqn2011-spec/noel-christmas-universe/stargazers"><img alt="Star NOËL" src="https://img.shields.io/github/stars/hoangquanqn2011-spec/noel-christmas-universe?style=social" /></a>
</p>

<p align="center"><em>Nếu NOËL khiến bạn dừng lại một nhịp, một ngôi sao giúp người khác tìm thấy nó.</em></p>
