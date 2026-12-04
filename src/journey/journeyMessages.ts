import type { EnvironmentId, Locale } from '@/contracts';

export interface JourneyMessage {
  readonly worldName: string;
  readonly title: string;
  readonly body: string;
}

export const JOURNEY_MESSAGES: Readonly<
  Record<EnvironmentId, Readonly<Record<Locale, JourneyMessage>>>
> = {
  golden: {
    vi: {
      worldName: 'Hoàng kim',
      title: 'Điều dịu dàng vẫn ở lại',
      body: 'Giữa những ánh đèn ấm, hãy giữ một điều nhỏ bé khiến bạn muốn trở về. Đôi khi, bình yên chỉ là biết rằng mình không phải đi một mình.',
    },
    en: {
      worldName: 'Golden',
      title: 'What is gentle stays',
      body: 'Among the warm lights, keep one small thing that makes you want to return. Sometimes peace is simply knowing you do not have to walk alone.',
    },
  },
  frozen: {
    vi: {
      worldName: 'Băng giá',
      title: 'Im lặng cũng có thể ôm lấy ta',
      body: 'Trong khoảng lặng phủ sương, mọi điều chưa kịp nói được phép nghỉ ngơi. Ánh sáng không cần vội để tìm đường đến bên nhau.',
    },
    en: {
      worldName: 'Frozen',
      title: 'Even silence can hold us',
      body: 'In the hush of frost, every unsaid thing is allowed to rest. Light does not need to hurry to find its way to us.',
    },
  },
  classic: {
    vi: {
      worldName: 'Cổ điển',
      title: 'Ký ức là một ngọn đèn',
      body: 'Có những mùa Giáng sinh ở lại trong tiếng cười quanh bàn ăn và chiếc ghế còn trống. Ta mang theo chúng bằng sự dịu dàng dành cho nhau.',
    },
    en: {
      worldName: 'Classic',
      title: 'Memory is a little lantern',
      body: 'Some Christmases stay in laughter around a table and in the chair left open. We carry them by being gentle with one another.',
    },
  },
  cyber: {
    vi: {
      worldName: 'Cyber',
      title: 'Một tín hiệu xuyên đêm',
      body: 'Ngay cả giữa những vì sao xa lạ, một lời chúc chân thành vẫn tìm được tần số của nó. Gửi đi một chút ấm áp; thế giới sẽ sáng thêm.',
    },
    en: {
      worldName: 'Cyber',
      title: 'A signal across the night',
      body: 'Even among unfamiliar stars, a sincere wish finds its frequency. Send out a little warmth; the universe will glow a little brighter.',
    },
  },
};

export const JOURNEY_COPY = {
  vi: {
    regionLabel: 'Hành trình ánh sáng',
    portalProgress: 'Tiến trình dịch chuyển',
    anchorLabel: 'Bốn điểm neo',
    anchorSelect: 'Chạm để chọn thế giới',
    stages: {
      TREE_HUB: {
        eyebrow: 'ĐIỂM KHỞI HÀNH',
        title: 'Bốn thế giới đang chờ',
        body: 'Chạm một điểm neo hoặc đưa tay đến gần rồi pinch để chọn một thế giới.',
      },
      ANCHOR_CONVERGE: {
        eyebrow: 'ÁNH SÁNG ĐANG HỘI TỤ',
        title: 'Một điểm sáng đang gọi bạn',
        body: 'Những hạt sáng xoáy về điểm chạm, nơi món quà sắp thành hình.',
      },
      GIFT_CONVERGE: {
        eyebrow: 'MÓN QUÀ ĐANG HÌNH THÀNH',
        title: 'Ánh sáng gom thành một món quà',
        body: 'Xòe bàn tay hoặc kéo hai tay ra xa để mở cổng. Bạn cũng có thể dùng nút bên dưới.',
      },
      PORTAL_WARP: {
        eyebrow: 'CỔNG ÁNH SÁNG',
        title: 'Đang băng qua những vì sao',
        body: 'Một khoảnh khắc để thế giới mới hiện ra.',
      },
      WORLD_EXPLORE: {
        eyebrow: 'KHÁM PHÁ',
        title: 'Hãy để thế giới này thở',
        body: 'Quan sát ánh sáng chuyển động, rồi mở trang thông điệp dành riêng cho nơi này.',
      },
      MESSAGE_REVEALED: {
        eyebrow: 'MỘT TRANG GỬI BẠN',
        title: 'Thông điệp của thế giới',
        body: '',
      },
      GRAND_FINALE: {
        eyebrow: 'NHẠC TRƯỞNG ÁNH SÁNG',
        title: 'Bốn thế giới hòa thành một',
        body: 'Hãy đưa hai tay vào vùng sáng và dẫn lối cho cơn bão ánh sáng.',
      },
    },
    finaleMessage: {
      eyebrow: 'GỬI BẠN, TỪ NOËL',
      title: 'Chúc bạn một mùa Giáng sinh an lành',
      body: 'Mong ánh sáng bạn đã tìm thấy sẽ theo bạn qua những ngày phía trước — dịu dàng, đủ đầy và luôn có người để sẻ chia.',
    },
    actions: {
      warp: 'Mở cổng ánh sáng',
      reveal: 'Mở thông điệp',
      focusMessage: 'Làm rõ thông điệp',
      nextWorld: 'Tiếp tục đến thế giới kế tiếp',
      finale: 'Bước vào Cái Kết Ánh Sáng',
      back: 'Trở lại cây thông',
      sandbox: 'Tự do (Sandbox)',
    },
  },
  en: {
    regionLabel: 'Light journey',
    portalProgress: 'Warp progress',
    anchorLabel: 'Four world anchors',
    anchorSelect: 'Touch to choose this world',
    stages: {
      TREE_HUB: {
        eyebrow: 'THE BEGINNING',
        title: 'Four worlds are waiting',
        body: 'Choose an anchor, or bring a hand close and pinch to select a world.',
      },
      ANCHOR_CONVERGE: {
        eyebrow: 'LIGHT IS GATHERING',
        title: 'A point of light is calling',
        body: 'Particles spiral toward your touch as a gift begins to take shape.',
      },
      GIFT_CONVERGE: {
        eyebrow: 'A GIFT TAKES SHAPE',
        title: 'Light gathers into a gift',
        body: 'Open your hand or pull both hands apart to open the portal. You can also use the button below.',
      },
      PORTAL_WARP: {
        eyebrow: 'A PORTAL OF LIGHT',
        title: 'Crossing between the stars',
        body: 'A moment for the new world to come into view.',
      },
      WORLD_EXPLORE: {
        eyebrow: 'EXPLORE',
        title: 'Let this world breathe',
        body: 'Watch the light move, then open the message written for this place.',
      },
      MESSAGE_REVEALED: {
        eyebrow: 'A PAGE FOR YOU',
        title: 'A message from this world',
        body: '',
      },
      GRAND_FINALE: {
        eyebrow: 'LIGHT CONDUCTOR',
        title: 'Four worlds become one',
        body: 'Bring both hands into the light and conduct the storm of particles.',
      },
    },
    finaleMessage: {
      eyebrow: 'A WISH FOR YOU, FROM NOËL',
      title: 'Wishing you a peaceful Christmas',
      body: 'May the light you found travel with you in the days ahead — gentle, generous, and always shared with someone.',
    },
    actions: {
      warp: 'Open the light portal',
      reveal: 'Reveal the message',
      focusMessage: 'Bring the message into focus',
      nextWorld: 'Continue to the next world',
      finale: 'Enter the luminous finale',
      back: 'Return to the tree',
      sandbox: 'Free play (Sandbox)',
    },
  },
} as const;
