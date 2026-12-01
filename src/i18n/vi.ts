export const vi = {
  'brand.name': 'NOËL',
  'brand.tagline': 'Christmas Interactive Universe',

  'intro.eyebrow': 'NOËL · VŨ TRỤ GIÁNG SINH',
  'intro.title': 'Một vũ trụ Giáng sinh',
  'intro.subtitle':
    'Ánh sáng, hạt và chuyển động — một trải nghiệm Giáng sinh điện ảnh, được tạo nên từ chính bạn.',
  'intro.enter': 'Bước vào vũ trụ',
  'intro.hint': 'Không cần camera. Chuột, bàn phím và chạm đều hoạt động.',
  'intro.privacy': 'Không ghi âm. Không tải lên. Không phân tích.',
  'intro.phase': 'Bản xem trước P1 · Hạt ánh sáng',
  'intro.language': 'Ngôn ngữ',

  'stage.title': 'Bảy trạng thái ánh sáng',
  'stage.subtitle':
    'Bảy trạng thái hạt, một buổi tối Giáng sinh. Di chuyển con trỏ để khuấy động không gian.',
  'stage.phase': 'GIAI ĐOẠN 1 · HẠT ÁNH SÁNG',
  'stage.status': 'WebGL2 · {tier}',
  'stage.pointerHint': 'Di chuyển chuột hoặc chạm để cảm nhận không gian.',

  'state.tree': 'Cây thông',
  'state.explosion': 'Pháo hoa',
  'state.galaxy': 'Thiên hà',
  'state.snowfall': 'Tuyết',
  'state.aurora': 'Cực quang',
  'state.star': 'Ngôi sao',
  'state.gift': 'Món quà',
  'state.title.tree': 'Cây thông ánh sáng',
  'state.title.explosion': 'Vụ nổ ánh sáng',
  'state.title.galaxy': 'Thiên hà mùa đông',
  'state.title.snowfall': 'Tuyết rơi tĩnh lặng',
  'state.title.aurora': 'Cực quang phương Bắc',
  'state.title.star': 'Ngôi sao dẫn lối',
  'state.title.gift': 'Món quà đêm Giáng sinh',
  'state.hint': 'Chọn một trạng thái · phím 1–7',
  'state.rail': 'Bảy trạng thái hạt',

  'topbar.settings': 'Cài đặt',
  'topbar.language': 'Đổi ngôn ngữ',
  'topbar.skip': 'Bỏ qua đến nội dung chính',

  'settings.title': 'Cài đặt',
  'settings.close': 'Đóng cài đặt',
  'settings.language': 'Ngôn ngữ',
  'settings.languageVi': 'Tiếng Việt',
  'settings.languageEn': 'English',
  'settings.motion': 'Chuyển động',
  'settings.motionSystem': 'Theo hệ thống',
  'settings.motionReduce': 'Giảm chuyển động',
  'settings.motionFull': 'Đầy đủ',
  'settings.motionHint': 'Giảm chuyển động tắt hiệu ứng nền và chuyển cảnh.',
  'settings.quality': 'Chất lượng',
  'settings.qualityAuto': 'Tự động',
  'settings.qualityHint': 'Tự động chọn tối đa ULTRA. CINEMATIC 2M chỉ bật thủ công.',
  'settings.qualityUnsupported': 'Không hỗ trợ trên thiết bị này',
  'settings.qualityOption': '{tier} · {count} hạt',
  'settings.qualityAutoOption': 'Tự động · {tier}',
  'settings.qualityBudget': 'Ngân sách hiện tại: {count} hạt tối đa',
  'settings.cinematicWarning':
    'CINEMATIC 2M là ngân sách thử nghiệm. Chưa có số đo FPS trên phần cứng mục tiêu.',
  'settings.perf': 'Hiển thị hiệu năng',
  'settings.perfHint': 'FPS, p95 frame time, số hạt và draw call.',
  'settings.privacyTitle': 'Quyền riêng tư',
  'settings.privacyBody':
    'P1 không dùng camera, không ghi âm, không gửi dữ liệu. Cài đặt chỉ lưu trên thiết bị.',
  'settings.version': 'Phiên bản {version}',
  'settings.languageChanged': 'Đã chuyển sang Tiếng Việt.',

  'perf.title': 'Hiệu năng',
  'perf.fps': 'FPS',
  'perf.frame': 'Khung hình',
  'perf.p95': 'p95',
  'perf.drawCalls': 'Draw call',
  'perf.particles': 'Hạt',
  'perf.state': 'Trạng thái',
  'perf.tier': 'Tier',
  'perf.budget': 'Ngân sách',
  'perf.dpr': 'DPR',

  'fallback.title': 'Thiết bị chưa sẵn sàng cho vũ trụ này',
  'fallback.body':
    'NOËL cần WebGL2 để vẽ ánh sáng. Hãy thử Chrome, Edge hoặc Firefox mới nhất, và bật tăng tốc phần cứng.',
  'fallback.settings': 'Mở cài đặt',

  'toast.qualityFallback': 'Đã chuyển sang {tier} vì thiết bị không hỗ trợ lựa chọn trước đó.',
  'toast.particlesUnsupported':
    'Thiết bị này không hỗ trợ render target số thực, nên các hạt ánh sáng sẽ không hiển thị.',
  'toast.contextLost': 'Kết nối đồ họa bị gián đoạn. Đang thử khôi phục…',
  'toast.contextRestored': 'Đã khôi phục kết nối đồ họa.',

  'a11y.canvas': 'Không gian ánh sáng Giáng sinh tương tác',
} as const;

export type TranslationKey = keyof typeof vi;
