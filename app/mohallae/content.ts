/**
 * 새 랜딩(/mohallae)에 나가는 글. 화면 틀은 캔버스의 **시안 21-5**(결과 미리보기)이고,
 * 파는 것은 **여행 전체 일정 하나**다 (써니 2026-12-27). 값은 lib/orders.ts 의 FULL_PLAN_PRICE.
 *
 * - **실제로 만들어지는 것만 약속한다.** 무료 초안은 lib/types.ts 의 FreeItinerary, 전체 일정은 FullItinerary 와
 *   lib/prompt.ts 의 fullItinerarySchema 에 있는 칸이 기준이다. 있어도 되고 없어도 되는 칸(사진 명소 등)은 약속하지 않는다.
 * - 첫 화면 잠금화면과 '1일차' 칸의 장소·팁은 **예시다**(화면에 '예시' 를 붙인다). 실제 가게 이름은 없다.
 * - 샘플 4개는 실제로 폼을 거쳐 만든 초안이다. 카드를 누르면 그 초안이 열리므로 글은 초안 내용과 같게 둔다.
 * - 고쳐 쓰기 띠(corrections)는 랜딩에서는 빠졌지만, 입력 흐름의 기다리는 화면(PlanFlow)이 계속 쓴다.
 * - 규칙 3장(법적 경계): 우리는 알려주기만 하고 예약은 손님이 한다.
 *   "예약해 드립니다 / we book / on your behalf" 같은 말은 쓰지 않는다.
 *
 * 언어: 기존 랜딩은 lib/copy.ts 의 LANG 하나로 정한다. 이 화면은 주소 끝에 `?lang=en` 을 붙이면
 * 영어로 바뀐다(EN | 한국어 단추). 아무것도 안 붙이면 LANG 을 따른다.
 */
import { LANG } from "@/lib/copy";
import { FULL_PLAN_PRICE, FULL_PLAN_PRICE_KRW_LABEL, PAID_ORDERS_OPEN } from "@/lib/orders";
import type { Slot } from "./photo-ledger";

export type Lang = "ko" | "en";
export type Pair<T> = { ko: T; en: T };

export function langFrom(value: string | string[] | undefined): Lang {
  return value === "en" || value === "ko" ? value : LANG;
}

/** '무료 초안 받기' 단추가 가는 곳 — 새 입력 흐름. 영어로 보던 손님은 영어로 이어서 묻는다 */
export const planHref = (lang: Lang) => `/mohallae/plan${lang === "en" ? "?lang=en" : ""}`;

/**
 * 새 화면들 사이의 링크 주소. planHref 와 같은 규칙 — 영어로 보던 손님은 `?lang=en` 을 달고 간다.
 * 자리 표시(#how)는 뒤에 붙인다: withLang("/mohallae", lang) + "#how"
 */
export const withLang = (path: string, lang: Lang) => `${path}${lang === "en" ? "?lang=en" : ""}`;

export const nav = {
  how: { ko: "이용 방법", en: "How it works" },
  samples: { ko: "샘플", en: "Samples" },
  faq: { ko: "자주 묻는 것", en: "FAQ" },
  cta: { ko: "무료로 내 일정 받기", en: "Get my free itinerary" },
  langLabel: { ko: "언어", en: "Language" },
};

/** 제목 한 줄 = 조각 여러 개. em 조각만 강조색 (시안 21-5: '아는 사람') */
export type HeadlineLine = { text: string; em?: boolean }[];

/**
 * 탭 제목 · 검색 설명 · 링크 미리보기 카드 (써니 2026-12-16). page.tsx 의 generateMetadata 가 보는 언어(?lang=)에 맞춰 꺼낸다.
 * 설명에 '자동으로' 를 넣는다 — 사람이 상담하는 것처럼 읽히면 규칙 3장 1번 법적 경계 6과 부딪힌다.
 */
export const meta = {
  title: {
    ko: "mohallae — 한국에 아는 사람 있는 것처럼 여행하세요",
    en: "mohallae — Plan Korea like you know someone who lives here",
  },
  description: {
    ko: "질문 몇 개에 답하면 서울 여행 일정을 날짜별로 자동으로 만들어 드려요. 여행 전체의 초안은 무료, 가입 없음.",
    en: "Answer a few questions and get a day-by-day Seoul itinerary, made automatically. The draft of your whole trip is free, no sign-up.",
  },
};
export const hero = {
  // 한국어는 시안 그대로 세 줄. 영어는 길어서 줄을 달리 끊고 글자를 조금 줄인다.
  headline: {
    ko: [[{ text: "한국에 " }, { text: "아는 사람", em: true }], [{ text: "있는 것처럼" }], [{ text: "여행하세요." }]],
    en: [[{ text: "Plan Korea like" }], [{ text: "you " }, { text: "know someone", em: true }], [{ text: "who lives here." }]],
  } as Pair<HeadlineLine[]>,
  // 제목 바로 아래 한 줄 — 처음 온 사람이 '무엇을 받는 곳인지' 바로 알게 (써니 2026-12-16).
  // '자동으로' 를 넣어 사람이 상담하지 않는다는 것도 드러낸다 (규칙 3장 1번 법적 경계 6).
  sub: {
    ko: "질문 몇 개에 답하면 서울 여행 일정을 날짜별로 자동으로 만들어 드려요. 무료 초안에는 하루 세 곳과 현지 팁 하나, 예상 총액이 들어 있어요.",
    en: "Answer a few questions and get a day-by-day Seoul itinerary, made automatically. The free draft has three stops a day, one local tip and a cost estimate.",
  },
  note: {
    ko: "가입 없음 · 2분 · 여행 전체 초안 무료",
    en: "No sign-up · 2 min · Free draft of your whole trip",
  },
};

/**
 * 1일차 예시 — 첫 화면 잠금화면과 샘플 아래 예시 칸이 같이 쓴다. **예시다.**
 * 실제 무료 초안의 하루와 같은 모양이다: 주제 하나, 장소 셋(아침·오후·저녁), 앞 장소에서 걸리는 시간, 팁은 하나.
 */
export const dayOne = {
  date: { ko: "10월 24일 금요일", en: "Friday, October 24" },
  day: { ko: "1일차", en: "Day 1" },
  theme: { ko: "성수 카페와 한강 노을", en: "Seongsu cafés, riverside sunset" },
  free: { ko: "무료 초안", en: "Free draft" },
  now: { ko: "지금", en: "now" },
  caption: { ko: "무료 초안 예시", en: "Sample free draft" },
  sample: { ko: "예시", en: "Sample" },
  screenLabel: {
    ko: "무료 초안 예시. 1일차 '성수 카페와 한강 노을': 11시 성수동 카페 골목, 15시 서울숲, 17시 뚝섬 한강공원. 현지 팁 하나가 성수동에 붙어 있다: 카페는 오전에 먼저 들르세요.",
    en: "Sample free draft. Day 1, 'Seongsu cafés, riverside sunset': Seongsu café alleys at 11:00, Seoul Forest at 15:00, Ttukseom Hangang Park at 17:00. One local tip sits under Seongsu: do the cafés in the morning.",
  },
  // 초안의 팁은 여행 전체에 하나다. 첫 장소에 붙는다
  tip: {
    highlight: { ko: "카페는 오전에 먼저 들르세요.", en: "Do the cafés in the morning." },
    pitfall: {
      ko: "주말 오후에 유명한 카페 한 곳만 노리면 줄이 길어요.",
      en: "Weekend afternoons mean long lines at the famous ones.",
    },
    insider: { ko: "오후에 간다면 골목 안쪽 카페로 가세요.", en: "Going later? Try the cafés deeper in the alleys." },
  },
  stops: [
    {
      time: "11:00",
      place: { ko: "성수동 카페 골목", en: "Seongsu café alleys" },
      note: { ko: "붉은 벽돌 공장을 고친 카페 구경", en: "Cafés in converted red-brick factories" },
      icon: "photo",
    },
    {
      time: "15:00",
      place: { ko: "서울숲", en: "Seoul Forest" },
      note: { ko: "나무 그늘을 따라 느긋하게 산책", en: "An easy walk under the trees" },
      travel: { ko: "도보 약 15분", en: "about 15 min walk" },
      icon: "tree",
    },
    {
      time: "17:00",
      place: { ko: "뚝섬 한강공원", en: "Ttukseom Hangang Park" },
      note: { ko: "강가에 앉아 노을 보기", en: "Sunset from the riverside" },
      travel: { ko: "지하철로 약 30분", en: "about 30 min by subway" },
      icon: "sunset",
    },
  ] as {
    time: string;
    place: Pair<string>;
    note: Pair<string>;
    /** 앞 장소에서 여기까지. 그날 첫 장소에는 없다 */
    travel?: Pair<string>;
    icon: "photo" | "tree" | "sunset";
  }[],
};

/** 첫 화면 아래 칸 — 전체 일정의 값 하나 */
export const priceTile = {
  title: { ko: "전체 일정, 값은 하나", en: "The full plan, one price" },
  sub: {
    ko: "모든 장소의 현지 팁과 추천 장소, 비용 정리까지. 여행이 며칠이든 같아요.",
    en: "Tips at every stop, places to stay and eat, and a cost breakdown. The same however long your trip is.",
  },
};

/** 값($9.99) 가까이에 붙는 한 줄 — 카드에서 실제로 빠져나가는 돈은 원화다 */
export const chargedInWon: Pair<string> = {
  ko: `원화 ${FULL_PLAN_PRICE_KRW_LABEL}으로 결제돼요`,
  en: `Charged as ${FULL_PLAN_PRICE_KRW_LABEL} in Korean won`,
};

export const tipLabel: Pair<string> = { ko: "현지 팁", en: "LOCAL TIP" };
export const commonPlan: Pair<string> = { ko: "흔한 계획", en: "Common plan" };

/**
 * 고쳐 쓰기 띠. **흔한 계획 → 현지인 팁.** 기존 TIPS 4개의 순서와 내용 그대로, 한 줄 길이로 줄였다.
 *
 * 사실 확인 (2026-10-06): 남산 버스 번호만 고쳤다. 기존 문구의 01·02·05번은 예전 번호이고,
 * 지금 N서울타워까지 가는 녹색순환버스는 01A·01B번이다 (서울의 공원 남산공원 안내).
 * 남산은 2005년부터 일반 승용차와 택시가 못 올라간다 — 그래서 '택시' 계획을 고치는 팁에 택시를 넣었다.
 * 북촌 관람 시간(레드존 10~17시, 2025년 3월부터 과태료)과 경복궁 화요일 휴관은 그대로 맞다.
 * `place` 는 화면 낭독기가 문장 앞에 읽는다.
 */
export const corrections: { place: Pair<string>; plan: Pair<string>; tip: Pair<string> }[] = [
  {
    place: { ko: "인천공항", en: "Incheon Airport" },
    plan: {
      ko: "공항 환전소에서 현금을 다 바꾼다.",
      en: "Change all your cash at the airport counter.",
    },
    tip: {
      ko: "교통비만 바꾸세요. 시장 노점까지 거의 다 카드를 받습니다.",
      en: "Change just enough for the ride in\u00A0— almost everywhere takes cards.",
    },
  },
  {
    place: { ko: "경복궁", en: "Gyeongbokgung Palace" },
    plan: {
      ko: "화요일 오전 10시, 경복궁에서 시작.",
      en: "Tuesday 10:00\u00A0— start at Gyeongbokgung.",
    },
    tip: {
      ko: "화요일은 휴관입니다. 수요일에 가세요\u00A0— 한복을 입으면 무료입니다.",
      en: "Closed Tuesdays. Go Wednesday\u00A0— in hanbok, entry is free.",
    },
  },
  {
    place: { ko: "북촌한옥마을", en: "Bukchon Hanok Village" },
    plan: {
      ko: "사람 없는 사진을 찍으려고 아침 8시에 북촌.",
      en: "Bukchon at 8am, for empty photos.",
    },
    tip: {
      ko: "사람이 사는 동네라 관람 시간이 있습니다\u00A0— 대략 10~17시.",
      en: "People live here\u00A0— visiting hours run roughly 10:00 to 17:00.",
    },
  },
  {
    place: { ko: "남산 · N서울타워", en: "Namsan & N Seoul Tower" },
    plan: {
      ko: "N서울타워 입구까지 택시를 탄다.",
      en: "Take a taxi to the tower entrance.",
    },
    tip: {
      ko: "택시도 자가용도 못 올라갑니다. 케이블카나 01A·01B번 버스를 타세요.",
      en: "No taxis or cars up Namsan\u00A0— take the cable car or bus 01A/01B.",
    },
  },
];

export const samples = {
  heading: { ko: "초안은 이렇게 생겼습니다", en: "See what a draft looks like" },
  open: { ko: "샘플 초안 열기", en: "Open sample draft" },
  // 기존 랜딩 첫 화면의 설명 문장. 새 첫 화면(시안 ②)에는 이 문장 자리가 없어 여기로 옮겼다.
  leadTitle: { ko: "가이드북에 없는 팁 하나", en: "One tip a guidebook won't give you" },
  lead: {
    ko: "여행 정보를 알려주시면 여행 전체의 초안을 날짜별로 만들어 드려요. 하루 세 곳, 현지 팁 하나가 무료예요.",
    en: "Tell us about your trip and we'll draft all of it, day by day. Three stops a day and one local tip, free.",
  },
  // 기존 랜딩 SAMPLES 와 같은 네 개. 실제로 폼을 거쳐 만들어 저장된 초안이다.
  // 사진: 사진 대장의 자리(서울 사진 20장 중 하나).
  // 2·4번은 서울 밖(부산·경주) 초안이던 것을 서울만 도는 새 초안으로 바꿨다 (써니 2026-11-14, 새 입력 폼으로 만듦)
  items: [
    {
      id: "afe82bca-e5d1-49d1-b0fb-2517d3a698ce",
      who: { ko: "혼자 · 서울 3일", en: "Solo · 3 days in Seoul" },
      title: {
        ko: "처음 만나는 서울: 3일간의 문화와 미식 여정",
        en: "Seoul for the first time: three days of culture and food",
      },
      photo: "samples.s1",
    },
    {
      id: "738b4e05-9ec0-4e0f-af30-7415970da0da",
      who: { ko: "친구들끼리 · 서울 3일", en: "With friends · 3 days in Seoul" },
      title: {
        ko: "서울 첫 방문 알뜰 3일 친구 여행",
        en: "Three thrifty days in Seoul with friends, first time",
      },
      photo: "samples.s2",
    },
    {
      id: "e45be288-0b7a-438a-9e02-176eafce1ee4",
      who: { ko: "아이와 함께 · 서울 4일", en: "With kids · 4 days in Seoul" },
      title: {
        ko: "첫 서울 여행을 위한 여유로운 가족 힐링 4일",
        en: "Four unhurried family days on a first trip to Seoul",
      },
      photo: "samples.s3",
    },
    {
      id: "9fb020bd-0460-4579-8465-0853244f1d73",
      who: { ko: "부모님과 함께 · 서울 4일", en: "With parents · 4 days in Seoul" },
      title: {
        ko: "부모님과 함께하는 편안한 서울 고궁과 산책 여행",
        en: "Easy palace and walking days in Seoul with your parents",
      },
      photo: "samples.s4",
    },
  ] as { id: string; who: Pair<string>; title: Pair<string>; photo: Slot }[],
};

/** 시험 결제가 열려 있는 동안 '준비 중' 자리에 나가는 표. 열려 있는지는 서버만 알아서 고르는 일은 MoreSections.tsx 가 한다 */
export const cardReview: Pair<string> = { ko: "카드 결제 심사 중", en: "Card payments under review" };

/** 이용 방법 세 칸. tag 는 칸 오른쪽 위 꼬리표, reviewTag 는 시험 결제가 열려 있을 때의 꼬리표 */
export const steps: { tag: Pair<string>; reviewTag?: Pair<string>; title: Pair<string>; body: Pair<string> }[] = [
  {
    tag: { ko: "2분", en: "2 min" },
    title: { ko: "질문에 답하세요", en: "Answer a few questions" },
    body: {
      ko: "도시, 날짜, 동행, 숙소 등 고르는 데 2분이면 충분합니다.",
      en: "City, dates, who's coming, where you're staying — about two minutes of tapping.",
    },
  },
  {
    tag: { ko: "바로", en: "Right away" },
    title: { ko: "무료 초안을 받으세요", en: "Get your free draft" },
    body: {
      ko: "여행 전체의 날짜별 초안이 화면에 바로 나와요. 하루 세 곳과 이동 시간, 현지 팁 하나가 들어 있어요.",
      en: "A day-by-day draft of your whole trip, right on the screen: three stops a day, rough travel times and one local tip.",
    },
  },
  {
    // 카드 결제를 열면(lib/orders.ts) 표가 저절로 값으로 바뀐다 (뮤조 리뷰 2026-12-21)
    tag: PAID_ORDERS_OPEN ? { ko: FULL_PLAN_PRICE, en: FULL_PLAN_PRICE } : { ko: "결제 준비 중", en: "Coming soon" },
    reviewTag: cardReview,
    title: { ko: "전체 일정으로 채우세요", en: "Fill it in with the full plan" },
    body: {
      ko: `초안의 여행을 자세히 채운 전체 일정은 ${FULL_PLAN_PRICE}예요. 모든 장소에 현지 팁이 붙어요.`,
      en: `The full plan is the detailed version of your draft, for ${FULL_PLAN_PRICE}. Every stop comes with local tips.`,
    },
  },
];

/**
 * 무료 초안 vs 전체 일정. 항목은 실제로 만들어지는 칸(lib/types.ts)과 하나씩 맞는다.
 * 다크패턴 금지 — 값은 하나고, 미리 체크·카운트다운은 없다.
 * 규칙 3장 — 예약은 손님이 한다. 우리가 파는 것은 문서(정보)뿐이다.
 */
export const plans = {
  heading: {
    ko: `초안은 무료, 전체 일정은 ${FULL_PLAN_PRICE}`,
    en: `The draft is free. The full plan is ${FULL_PLAN_PRICE}.`,
  },
  free: {
    name: { ko: "무료 초안", en: "Free draft" },
    price: "$0",
    // 두 칸의 값을 같은 자리에 맞추려고, 옆 칸의 '카드 결제 준비 중' 표 · 작은 글과 같은 높이로 둔다
    tag: { ko: "가입 없이", en: "No sign-up" },
    always: { ko: "언제나", en: "Always" },
    items: {
      ko: [
        "여행 전체의 날짜별 초안 — 하루 세 곳, 아침·오후·저녁",
        "장소 사이의 대략적인 이동 시간",
        "여행 전체에서 현지 팁 하나",
        "숙소 한 곳과 식당 한 곳의 이름",
        "예상 총액",
      ],
      en: [
        "A draft of your whole trip, day by day — three stops a day, morning to evening",
        "Rough travel times between stops",
        "One local tip for the trip",
        "The name of one place to stay and one place to eat",
        "An estimated total cost",
      ],
    },
  },
  full: {
    name: { ko: "전체 일정", en: "Full plan" },
    // 칸 머리의 작은 글 — 무료 칸의 '언제나' 자리
    anyLength: { ko: "여행이 며칠이든", en: "However long your trip is" },
    /**
     * 카드 결제(PG)를 아직 열지 않아서 다는 표 (뮤조 리뷰 2026-12-21). 일정은 준비됐고, 막힌 건 결제뿐이다.
     * 손님이 결과 화면에서 누르고 나서야 막히지 않게 첫 화면에서 먼저 알린다. 결제를 열면(lib/orders.ts) 표는 저절로 빠진다.
     */
    soon: { ko: "카드 결제 준비 중", en: "Card payment coming soon" },
    items: {
      ko: [
        "날마다 덜 헤매는 동선 — 왜 이 순서인지, 다음 장소까지 어떻게 가는지",
        "모든 장소의 현지 팁 — 꼭 할 것, 피할 것, 미리 예약해야 하는지",
        "숙소·식당·카페 다섯 곳씩, 고른 이유까지",
        "숙소·식사·교통·체험으로 나눈 비용과, 같은 돈을 더 잘 쓰는 방법",
        "날씨에 맞는 옷차림과 챙길 것",
      ],
      en: [
        "A route for each day — why it runs in that order, and how to get to the next stop",
        "Local tips at every stop — what to do, what to avoid, whether to book ahead",
        "Five places to stay, five to eat and five cafés, with the reason for each",
        "Costs split into stay, food, transport and activities, plus ways to get more for the same money",
        "What to wear for the weather, and what to pack",
      ],
    },
    how: {
      ko: "프로그램이 자동으로 만드는 여행 정보 문서예요. 무료 초안을 먼저 보고 정하세요. 예약은 직접 하시면 돼요.",
      en: "A travel information document, made automatically. See your free draft first, then decide. You do the booking yourself.",
    },
  },
};

export const ask = {
  question: { ko: "먼저 물어보고 싶으신가요?", en: "Rather just ask a question first?" },
  faq: { ko: "자주 묻는 것", en: "FAQ" },
  contact: { ko: "무엇이든 물어보세요", en: "Ask us anything" },
  cta: { ko: "무료 초안부터 받아보기", en: "Start with the free draft" },
};

export const footer = {
  tagline: "모할래? · what shall we do?",
  place: { ko: "대한민국 서울", en: "Seoul, Korea" },
  faq: { ko: "자주 묻는 것", en: "Questions" },
  terms: { ko: "이용약관", en: "Terms" },
  privacy: { ko: "개인정보 처리방침", en: "Privacy" },
  refund: { ko: "취소·환불", en: "Refunds" },
};

/** 손님이 메일을 보낼 주소 — 개인정보 처리방침 · 이용약관 · 취소·환불 규정이 같이 쓴다. */
export const CONTACT_EMAIL = "hello@mohallae.com";
