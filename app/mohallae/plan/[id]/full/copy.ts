import { AUTO_RETRY_HOURS } from "@/lib/orders";
import type { Pair } from "../../../content";

/**
 * 유료 전체 일정 화면(/mohallae/plan/[id]/full)에 나가는 글.
 *
 * **옛 전체 일정 화면(app/plan/[id]/full/page.tsx)의 이름표를 그대로 옮겼다.** 바뀐 것은 모양뿐이다.
 * 팁의 '피하실 것'·'여기 사는 사람이라면…' 은 무료 초안 화면의 LocalTip 글(copy.ts)을 같이 쓴다 — 같은 팁 모양이라서.
 * 규칙 3장(법적 경계): 알려주기만 하고 예약은 손님이 한다. '미리 예약하세요'는 손님이 할 일을 알려 주는 말이다.
 */
export const fullCopy = {
  money: { ko: "비용 분해", en: "Your money" },
  total: { ko: "총액", en: "Total" },
  stay: { ko: "숙소", en: "Stay" },
  food: { ko: "식사", en: "Food" },
  transport: { ko: "교통", en: "Transport" },
  activities: { ko: "체험·입장", en: "Activities" },
  valueMoves: { ko: "같은 돈으로 더 나은 여행", en: "Same money, better trip" },
  bookAhead: { ko: "미리 예약하세요", en: "Book ahead" },
  photo: { ko: "사진", en: "Photo" },
  whereStay: { ko: "묵을 곳", en: "Where to stay" },
  whereEat: { ko: "먹을 곳", en: "Where to eat" },
  cafes: { ko: "카페", en: "Cafes" },
  wear: { ko: "입을 것", en: "What to wear" },
  pack: { ko: "챙길 것", en: "Pack this" },
  // 낭독기용 — 정거장 위 작은 줄이 무엇인지
  howLong: { ko: "머무는 시간", en: "Time there" },
  cost: { ko: "드는 돈", en: "Cost" },
  keepLink: {
    ko: "이 링크를 보관하세요 — 전체 일정은 여행이 끝나고 1년 동안 여기 있습니다",
    en: "Keep this link — your full plan stays here until 1 year after your trip ends",
  },
} satisfies Record<string, Pair<string>>;

/** 결제한 뒤 일정을 열기 전까지의 화면 (PlanStatus.tsx). 메일은 아직 보내지 않으므로 링크를 저장하라고 안내한다 */
export const statusCopy = {
  making: {
    title: { ko: "전체 일정을 만들고 있습니다", en: "We're writing your full plan" },
    body: {
      ko: "결제가 끝났습니다. 보통 몇 분 걸립니다. 이 창을 닫으셔도 계속 만들어지고, 아래 링크로 다시 들어오시면 됩니다.",
      en: "Your payment went through. This usually takes a few minutes. You can close this window and come back with the link below.",
    },
  },
  late: {
    title: { ko: "일정이 늦어지고 있습니다", en: "Your plan is taking longer than usual" },
    body: {
      ko: `죄송합니다. 결제는 잘 끝났고, 일정은 저희가 자동으로 다시 만들고 있습니다. 다시 결제하지 않으셔도 됩니다. 이 창을 닫으셨다가 나중에 이 링크를 그대로 여시면 됩니다. 결제하고 ${AUTO_RETRY_HOURS}시간 안에 만들지 못하면, 요청하지 않으셔도 전액 돌려드립니다. 궁금한 점은 메일 주세요:`,
      en: `We're sorry. Your payment went through, and we're writing your plan again automatically. You don't need to pay again. You can close this window and open this same link later. If we can't make it within ${AUTO_RETRY_HOURS} hours of your payment, we refund you in full without you asking. Questions? Email us:`,
    },
  },
  "refund-due": {
    title: { ko: "일정을 만들지 못했습니다", en: "We couldn't make your plan" },
    body: {
      ko: "죄송합니다. 여러 번 다시 만들었지만 끝내지 못했습니다. 요청하지 않으셔도 결제하신 날부터 3영업일 안에 결제를 취소해 전액 돌려드립니다. 카드사에 따라 실제로 보이기까지 며칠 더 걸릴 수 있습니다. 다시 결제하지 마세요. 궁금한 점은 메일 주세요:",
      en: "We're sorry. We tried several times and couldn't finish it. You get a full refund without asking: we cancel the payment within 3 business days of the day you paid. Depending on your bank, it can take a few more days to show. Please don't pay again. Questions? Email us:",
    },
  },
  ready: {
    title: { ko: "전체 일정이 준비됐습니다", en: "Your full plan is ready" },
    body: { ko: "아래 버튼을 누르시면 바로 열립니다.", en: "Press the button below to open it." },
  },
  refunded: {
    title: { ko: "환불된 주문입니다", en: "This order was refunded" },
    body: {
      ko: "결제가 취소되어 이 일정은 열 수 없습니다. 잘못된 것 같으면 메일 주세요:",
      en: "The payment was cancelled, so this plan can't be opened. If this looks wrong, email us:",
    },
  },
  "test-waiting": {
    title: { ko: "시험 결제가 끝났습니다", en: "The test payment worked" },
    body: {
      ko: "실제로 돈이 나가지 않았고, 시험 결제에서는 일정을 저절로 만들지 않습니다.",
      en: "No money was taken. Test payments don't create a plan automatically.",
    },
  },
  test: { ko: "시험 결제로 만든 주문입니다", en: "This order used a test payment" },
  open: { ko: "전체 일정 열기", en: "Open my full plan" },
  openFailed: {
    ko: "결제 상태를 확인하지 못해 아직 열지 않았습니다. 잠시 뒤에 다시 눌러 주세요.",
    en: "We couldn't check your payment, so the plan is still closed. Please try again in a moment.",
  },
  saveTitle: { ko: "이 링크를 저장해 두세요", en: "Save this link" },
  save: {
    ko: "이 링크가 있어야 전체 일정을 다시 열 수 있습니다. 다른 사람에게는 보내지 마세요.",
    en: "You need this link to open your full plan again. Please don't share it.",
  },
};
