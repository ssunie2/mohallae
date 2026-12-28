import type { FreeItinerary, FullItinerary } from './types'

/**
 * 금액 합계를 코드로 낸다. 2026-12-27 시험에서 AI 가 쓴 항목 합은 41만원인데 총액은 50만원이었다.
 * 지시문(lib/prompt.ts)이 금액을 "250,000 KRW" 모양으로만 쓰게 한다. "10만원", "20–30 USD" 처럼 다른 모양이면 읽지 않는다.
 */
export function readMoney(text: unknown): { amount: number; currency: string } | null {
  const found = typeof text === 'string' ? /^(\d{1,3}(?:,\d{3})+|\d+) (KRW|USD|EUR|JPY)$/.exec(text.trim()) : null
  return found && { amount: Number(found[1].replaceAll(',', '')), currency: found[2] }
}

const show = (amount: number, currency: string) => `${amount.toLocaleString('en-US')} ${currency}`

/**
 * 네 항목의 합. 더할 수 없으면 null.
 * 숙소만은 예산에서 뺀 손님이 많아 숫자 없는 글("숙박비 별도")도 받고, 그때는 합에서 뺀다.
 */
function sum(cost: FullItinerary['costBreakdown']): string | null {
  const items = [cost.dining, cost.transport, cost.activities]
  if (/\d/.test(cost.accommodation)) items.push(cost.accommodation)
  const money = items.map(readMoney)
  const currency = money[0]?.currency
  if (!currency || money.some((m) => m?.currency !== currency)) return null
  return show(money.reduce((total, m) => total + m!.amount, 0), currency)
}

/** 유료 일정의 총액을 항목의 합으로 바꾼다. 더할 수 없으면 그대로 두고, checkCosts 가 거른다 */
export function fixCosts(full: FullItinerary): FullItinerary {
  const total = sum(full.costBreakdown)
  return total ? { ...full, costBreakdown: { ...full.costBreakdown, totalEstimate: total } } : full
}

/** 유료 일정의 총액이 항목의 합과 같은지 */
export function checkCosts(full: FullItinerary): string[] {
  const total = sum(full.costBreakdown)
  if (!total) return ['비용 항목을 더할 수 없습니다']
  return full.costBreakdown.totalEstimate === total ? [] : ['총액이 비용 항목의 합과 다릅니다']
}

/** 무료 초안: AI 는 1인 금액만 쓰고, 일행 합계는 여기서 곱한다. 읽을 수 없으면 빈 글자 */
export function fixEstimate(draft: FreeItinerary, travelers: number, language: string): FreeItinerary {
  const each = readMoney(draft.totalEstimate)
  if (!each) return { ...draft, totalEstimate: '' }
  const one = show(each.amount, each.currency)
  const all = show(each.amount * travelers, each.currency)
  const totalEstimate =
    language === 'ko' ? (travelers > 1 ? `1인 약 ${one} · ${travelers}명 약 ${all}` : `1인 약 ${one}`)
    : language === 'en' ? (travelers > 1 ? `about ${one} per person · ${all} for ${travelers}` : `about ${one} per person`)
    : travelers > 1 ? `${one} × ${travelers} = ${all}` : one
  return { ...draft, totalEstimate }
}
