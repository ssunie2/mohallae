// 실행: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkFreeDraft, checkFullPlan, forbiddenWords } from './check-full-plan.ts'
import { fixCosts, fixEstimate, readMoney } from './money.ts'
import type { FreeItinerary, FullItinerary } from './types.ts'

const cost = (accommodation: string, dining: string, transport: string, activities: string, totalEstimate = '500,000 KRW') =>
  ({ days: [], costBreakdown: { accommodation, dining, transport, activities, totalEstimate, budgetFit: '', valueMoves: [] } }) as unknown as FullItinerary

test('정해 둔 모양의 금액만 읽는다', () => {
  assert.deepEqual(readMoney('250,000 KRW'), { amount: 250000, currency: 'KRW' })
  assert.deepEqual(readMoney('180 USD'), { amount: 180, currency: 'USD' })
  for (const text of ['10만원', '20–30 USD', '약 250,000 KRW', '25,00 KRW', '250,000원', '', undefined]) assert.equal(readMoney(text), null)
})

test('12월 27일에 AI 가 틀린 총액(50만원)을 항목의 합(41만원)으로 바꾼다', () => {
  const made = cost('숙박비 별도', '250,000 KRW', '60,000 KRW', '100,000 KRW')
  assert.match(checkFullPlan(made, 0).join(), /총액이 비용 항목의 합과 다릅니다/)
  assert.equal(fixCosts(made).costBreakdown.totalEstimate, '410,000 KRW')
  assert.deepEqual(checkFullPlan(fixCosts(made), 0), [])
})

test('숙소가 금액이면 같이 더한다', () => {
  assert.equal(fixCosts(cost('300 USD', '100 USD', '20 USD', '30 USD')).costBreakdown.totalEstimate, '450 USD')
})

test('더할 수 없는 비용은 검사에 걸린다', () => {
  for (const made of [cost('별도', '10만원', '1 KRW', '1 KRW'), cost('별도', '1 USD', '1 KRW', '1 KRW'), cost('약 30만원', '1 KRW', '1 KRW', '1 KRW')]) {
    assert.match(checkFullPlan(fixCosts(made), 0).join(), /비용 항목을 더할 수 없습니다/)
  }
})

test('무료 초안의 일행 합계는 코드가 곱한다', () => {
  const draft = { days: [], totalEstimate: '450,000 KRW' } as unknown as FreeItinerary
  assert.equal(fixEstimate(draft, 2, 'ko').totalEstimate, '1인 약 450,000 KRW · 2명 약 900,000 KRW')
  assert.equal(fixEstimate(draft, 1, 'en').totalEstimate, 'about 450,000 KRW per person')
  assert.equal(fixEstimate(draft, 3, 'ja').totalEstimate, '450,000 KRW × 3 = 1,350,000 KRW')
  assert.match(checkFreeDraft(fixEstimate({ ...draft, totalEstimate: '45만원쯤' }, 2, 'ko'), 0).join(), /예상 금액/)
})

test('무료 초안도 날 수가 모자라면 걸린다', () => {
  assert.match(checkFreeDraft({ days: [], totalEstimate: '1 KRW' } as unknown as FreeItinerary, 2).join(), /날 수가 2일이 아니라 0일/)
})

test('쓰면 안 되는 말을 찾는다', () => {
  for (const text of ['We book it for you', "we'll arrange a car", 'on your behalf', '예약해 드립니다', '예약해드릴게요', '통역', '현지에서 도와드립니다']) {
    assert.equal(forbiddenWords({ days: [{ note: text }] }).length, 1, text)
  }
  for (const text of ['Book two weeks ahead', 'Bukchon', '직접 예약하세요', 'the week book fair']) assert.deepEqual(forbiddenWords({ text }), [], text)
})
