import type { ConfirmResult, CreateResult } from "@/lib/checkout";
import type { Pair } from "../../../content";

/**
 * 결제 화면(/mohallae/plan/[id]/checkout)과 결제 뒤 화면에 나가는 글.
 *
 * - 환불 안내와 동의 문장은 여기 없다. 환불 규정(refund/text-ko.ts · text-en.ts)의 notice · agree 를 가져다 쓴다.
 * - 규칙 3장(법적 경계): 우리는 문서를 팔고, 예약은 손님이 한다.
 * - 메일 보내는 기능이 아직 없다. 메일을 보냈다거나 보내 준다고 말하지 않는다.
 */
export const checkoutCopy = {
  label: { ko: "결제", en: "Checkout" },
  title: { ko: "전체 일정 결제", en: "Get your full plan" },
  tripHeading: { ko: "이 여행의 전체 일정입니다", en: "The full plan for this trip" },
  back: { ko: "초안으로 돌아가기", en: "Back to the draft" },
  change: { ko: "여행 정보가 다르면 초안 새로 만들기", en: "Wrong trip details? Make a new draft" },
  includes: { ko: "받으시는 것", en: "What you get" },
  // 받는 방법과 필요한 것은 결제 전에 알려야 한다 (전자상거래법 제13조 2항). 기간은 처리방침 4장과 같다
  delivery: {
    ko: "웹페이지 링크로 드립니다. 인터넷 브라우저만 있으면 되고, 여행이 끝나고 1년 동안 다시 보실 수 있습니다.",
    en: "You get it as a link to a web page. All you need is a web browser, and you can come back to it until 1 year after your trip ends.",
  },
  total: { ko: "결제 금액", en: "Total" },
  about: { ko: (usd: string) => `(약 ${usd})`, en: (usd: string) => `(about ${usd})` },
  wonNote: {
    ko: "카드에서는 원화로 결제됩니다. 해외 카드는 카드사 환율에 따라 달러 금액이 조금 다를 수 있습니다.",
    en: "Your card is charged in Korean won. The dollar amount can differ a little with your card's exchange rate.",
  },
  email: { ko: "이메일", en: "Email" },
  emailNote: {
    ko: "환불을 요청하실 때 어느 주문인지 이 주소로 찾습니다.",
    en: "If you ask for a refund, we find your order by this address.",
  },
  card: { ko: "카드 종류", en: "Card" },
  international: { ko: "해외 카드", en: "International card" },
  internationalNote: { ko: "한국 밖에서 발급된 카드", en: "Issued outside Korea" },
  korean: { ko: "한국 카드", en: "Korean card" },
  koreanNote: { ko: "한국에서 발급된 카드 · 간편결제", en: "Issued in Korea, or a Korean wallet" },
  refundHeading: { ko: "결제 전에 읽어 주세요", en: "Before you pay" },
  refundLink: { ko: "취소·환불 규정 전체 보기", en: "Read the full refund policy" },
  minor: {
    ko: "만 19세가 안 된 분이 법정대리인의 동의 없이 결제하시면, 본인이나 법정대리인이 취소하실 수 있습니다.",
    en: "If you are under 19 and pay without a parent or guardian's consent, you or your guardian can cancel.",
  },
  pay: { ko: (price: string) => `${price} 결제하기`, en: (price: string) => `Pay ${price}` },
  paying: { ko: "결제창을 여는 중…", en: "Opening the payment window…" },
  docs: { ko: "결제하시면 다음 문서가 적용됩니다:", en: "These apply when you pay:" },
  terms: { ko: "이용약관", en: "Terms" },
  privacy: { ko: "개인정보 처리방침", en: "Privacy policy" },
  testMode: { ko: "시험 결제입니다. 실제로 돈이 나가지 않습니다.", en: "This is a test payment. No money will be taken." },

  // 이미 결제된 일정
  paidTitle: { ko: "이미 결제된 일정입니다", en: "This plan is already paid for" },
  paidBody: {
    ko: "다시 결제하실 필요가 없습니다. 결제하신 뒤 저장해 두신 링크로 열어 주세요. 링크를 잃어버리셨으면 메일 주세요:",
    en: "You don't need to pay again. Open it with the link you saved after paying. If you lost the link, email us at",
  },

  // 결제를 확인하는 중
  checkingTitle: { ko: "결제를 확인하는 중입니다", en: "Checking your payment" },
  checkingBody: {
    ko: "카드사의 답을 아직 받지 못했습니다. 다시 결제하지 마시고 잠시 기다려 주세요. 이 화면이 저절로 다시 확인합니다.",
    en: "We haven't heard back from the card company yet. Please don't pay again. This page keeps checking by itself.",
  },
  checkAgain: { ko: "다시 확인하기", en: "Check again" },

  // 실패
  failedTitle: { ko: "결제되지 않았습니다", en: "The payment didn't go through" },
  retry: { ko: "다시 결제하기", en: "Try again" },
};

/** 승인 단계에서 실패한 이유 */
export const confirmErrors: Record<Extract<ConfirmResult, { state: "failed" }>["reason"], Pair<string>> = {
  declined: {
    ko: "카드사가 결제를 승인하지 않았습니다. 돈은 나가지 않았습니다. 다른 카드로 다시 해 보시거나 카드사에 문의해 주세요.",
    en: "Your card company didn't approve the payment. You have not been charged. Try another card, or ask your card company.",
  },
  amount: {
    ko: "결제 금액이 주문과 달라서 멈췄습니다. 돈은 나가지 않았습니다. 처음부터 다시 결제해 주세요.",
    en: "The amount didn't match your order, so we stopped. You have not been charged. Please start again.",
  },
  "already-paid": {
    ko: "이 일정은 이미 결제되어 있어서 이번 결제는 승인하지 않았습니다. 이번에는 돈이 나가지 않았습니다.",
    en: "This plan is already paid for, so we did not take this payment. You have not been charged a second time.",
  },
  invalid: {
    ko: "주문을 확인하지 못했습니다. 이 주소로는 결제가 승인되지 않습니다.",
    en: "We couldn't match this to an order. No payment is taken from this address.",
  },
};

/** 결제 버튼을 눌렀는데 주문을 만들지 못한 이유 */
export const createErrors: Record<Extract<CreateResult, { ok: false }>["error"] | "window", Pair<string>> = {
  closed: { ko: "지금은 결제를 받지 않습니다.", en: "We aren't taking payments right now." },
  email: { ko: "이메일 주소를 확인해 주세요.", en: "Please check your email address." },
  agree: { ko: "환불 안내에 동의해 주셔야 결제하실 수 있습니다.", en: "Please agree to the refund notice before paying." },
  "not-found": { ko: "이 초안을 찾지 못했습니다.", en: "We couldn't find this draft." },
  paid: { ko: "이미 결제된 일정입니다. 다시 결제하실 필요가 없습니다.", en: "This plan is already paid for. You don't need to pay again." },
  checking: {
    ko: "이 일정의 앞선 결제를 확인하는 중입니다. 잠시 뒤에 다시 눌러 주세요.",
    en: "We're still checking an earlier payment for this plan. Please try again shortly.",
  },
  save: { ko: "주문을 저장하지 못했습니다. 돈은 나가지 않았습니다. 다시 눌러 주세요.", en: "We couldn't save your order. You have not been charged. Please try again." },
  window: { ko: "결제창을 열지 못했습니다. 돈은 나가지 않았습니다. 다시 눌러 주세요.", en: "We couldn't open the payment window. You have not been charged. Please try again." },
};

/** 결제창에서 돌아온 이유. 토스가 주소에 실어 보낸 문장은 누구나 바꿀 수 있어서 화면에 옮기지 않고, 코드만 보고 우리 글을 쓴다 */
export function windowError(code: string): Pair<string> {
  if (code === "PAY_PROCESS_CANCELED" || code === "USER_CANCEL") {
    return { ko: "결제를 취소하셨습니다. 돈은 나가지 않았습니다.", en: "You cancelled the payment. You have not been charged." };
  }
  if (code === "REJECT_CARD_COMPANY") return confirmErrors.declined;
  return {
    ko: "결제가 끝까지 진행되지 않았습니다. 돈은 나가지 않았습니다. 다시 해 보시거나 다른 카드를 써 주세요.",
    en: "The payment didn't finish. You have not been charged. Try again, or use another card.",
  };
}
