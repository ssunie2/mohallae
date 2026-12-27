// 실행: npm test
// 결제에서 틀리면 돈이 잘못 움직이는 것들을 지킨다. 진짜 토스·Supabase·AI 에는 닿지 않는다.
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { claimGeneration, confirmOrder, createOrder, loadFullPlan, openFullPlan, purchasable, runGeneration } from './checkout.ts'
import { canAutoGenerate, checkoutOpen } from './checkout-env.ts'
import { FULL_PLAN_PRICE_KRW } from './orders.ts'
import type { Generate } from './full-plan.ts'
import { fakeDb } from './testing/fake-db.ts'
import type { FullItinerary, Order } from './types.ts'

const PLAN = '11111111-1111-4111-8111-111111111111'
const SECRET = '비밀장소'
const LOCAL = { NODE_ENV: 'development', TOSS_SECRET_KEY: 'test_sk_x', TOSS_CLIENT_KEY: 'test_ck_x' }
const keys = (kind: string) => ({ TOSS_SECRET_KEY: `${kind}_sk_x`, TOSS_CLIENT_KEY: `${kind}_ck_x` })

const full = {
  tripTitle: `${SECRET} 여행`,
  days: [{ dayNumber: 1, activities: [{ name: SECRET, tips: { highlight: 'a', pitfall: 'b', insiderSecret: 'c' } }] }],
} as unknown as FullItinerary

/** 가짜 토스. 승인 요청이 몇 번 왔는지 센다 */
const toss = {
  confirms: [] as { idempotency: string | null; amount: number }[],
  status: 'IN_PROGRESS',
  /** 승인 요청에 어떻게 답할지 */
  onConfirm: 'ok' as 'ok' | 'lost-after-approval' | 'lost-before-approval' | 'rejected',
  lookup: 'ok' as 'ok' | 'down',
  payment: { paymentKey: '', orderId: '', totalAmount: 0 },
}

globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
  const url = String(input)
  assert.ok(url.startsWith('https://api.tosspayments.com/v1/payments/'), `테스트가 밖으로 나가려 했다: ${url}`)
  await new Promise((r) => setTimeout(r, 5))
  const reply = () => Response.json({ ...toss.payment, status: toss.status, currency: 'KRW', approvedAt: '2026-12-27T12:00:00+09:00' })
  if (!url.endsWith('/confirm')) {
    if (toss.lookup === 'down') throw new Error('down')
    return reply()
  }
  const body = JSON.parse(String(init.body))
  toss.confirms.push({ idempotency: new Headers(init.headers).get('Idempotency-Key'), amount: body.amount })
  if (toss.onConfirm === 'rejected') return Response.json({ code: 'REJECT_CARD_PAYMENT' }, { status: 403 })
  if (toss.onConfirm === 'lost-before-approval') {
    toss.onConfirm = 'ok'
    throw new Error('lost')
  }
  toss.status = 'DONE'
  if (toss.onConfirm === 'lost-after-approval') throw new Error('lost')
  return reply()
}) as typeof fetch

function setEnv(env: Record<string, string>) {
  for (const k of ['NODE_ENV', 'VERCEL_ENV', 'TOSS_SECRET_KEY', 'TOSS_CLIENT_KEY']) delete (process.env as Record<string, string>)[k]
  Object.assign(process.env, env)
}

let fake: ReturnType<typeof fakeDb>
const order = (i = 0) => fake.tables.orders[i] as unknown as Order
const plan = () => fake.tables.plans[0]

/** 주문을 만들고, 손님이 결제창에서 카드 인증까지 마친 상태로 둔다 */
async function startPayment(paymentKey = 'pay_1') {
  const made = await createOrder(fake.client, { planId: PLAN, email: 'guest@example.com', language: 'ko', agreed: true })
  assert.ok(made.ok)
  toss.payment = { paymentKey, orderId: made.orderId, totalAmount: made.amount }
  return { orderId: made.orderId, paymentKey, amount: String(made.amount) }
}
async function pay() {
  const result = await confirmOrder(fake.client, PLAN, await startPayment())
  assert.equal(result.state, 'paid')
  return result as Extract<typeof result, { state: 'paid' }>
}

beforeEach(() => {
  setEnv(LOCAL)
  Object.assign(toss, { confirms: [], status: 'IN_PROGRESS', onConfirm: 'ok', lookup: 'ok' })
  fake = fakeDb({
    plans: [{
      id: PLAN, start_date: '2027-03-02', duration_days: 1, travelers: 2, destinations: ['Seoul'], styles: [], budget_currency: 'KRW',
      language: 'ko', itinerary: { days: [] }, full_itinerary: null, full_access_key: null,
    }],
    orders: [],
  })
})

test('주소의 금액이 주문과 다르면 승인 요청을 보내지 않는다', async () => {
  const back = await startPayment()
  assert.deepEqual(await confirmOrder(fake.client, PLAN, { ...back, amount: '100' }), { state: 'failed', reason: 'amount' })
  assert.equal(toss.confirms.length, 0)
  assert.equal(order().status, 'pending')
})

test('동시에 여러 번 열고 새로고침해도 승인은 한 번, 일정 만들기도 한 번이다', async () => {
  const back = await startPayment()
  await Promise.all(Array.from({ length: 5 }, () => confirmOrder(fake.client, PLAN, back)))
  const again = await confirmOrder(fake.client, PLAN, back)
  assert.equal(again.state, 'paid')
  // 늦게 들어온 탭이 방금 승인된 '자기 주문'을 다른 결제로 착각해 '결제 안 됨'을 띄웠었다
  assert.equal(await purchasable(fake.client, PLAN, back.orderId), 'ok')
  assert.equal(await purchasable(fake.client, PLAN), 'paid')
  assert.deepEqual(toss.confirms, [{ idempotency: `confirm-${back.orderId}`, amount: FULL_PLAN_PRICE_KRW }])

  let made = 0
  const generate = (async () => (made++, full)) as unknown as Generate
  await Promise.all(Array.from({ length: 5 }, async () => {
    const claimed = await claimGeneration(fake.client, back.orderId, 'first')
    if (claimed) await runGeneration(fake.client, claimed, { generate })
  }))
  assert.equal(made, 1)
  assert.equal(order().generation, 'done')
})

test('두 탭에서 주문을 따로 만들어도 한 주문만 승인된다', async () => {
  const first = await startPayment('pay_1')
  const second = await startPayment('pay_2')
  toss.payment = { ...toss.payment, paymentKey: 'pay_1', orderId: first.orderId }
  assert.equal((await confirmOrder(fake.client, PLAN, first)).state, 'paid')
  assert.deepEqual(await confirmOrder(fake.client, PLAN, second), { state: 'failed', reason: 'already-paid' })
  assert.equal(toss.confirms.length, 1)
  assert.deepEqual(await createOrder(fake.client, { planId: PLAN, email: 'a@b.co', language: 'ko', agreed: true }), { ok: false, error: 'paid' })
})

test('승인 응답을 잃어도 조회로 결제를 확정한다', async () => {
  toss.onConfirm = 'lost-after-approval'
  assert.equal((await pay()).order.status, 'paid')
  assert.equal(toss.confirms.length, 1)
})

test('승인 요청이 닿지 못했으면 같은 멱등키로 한 번만 더 보낸다', async () => {
  toss.onConfirm = 'lost-before-approval'
  await pay()
  assert.equal(toss.confirms.length, 2)
  assert.equal(toss.confirms[0].idempotency, toss.confirms[1].idempotency)
})

test('토스가 답하지 않으면 확인 중으로 두고, 새로고침하면 다시 확인한다', async () => {
  const back = await startPayment()
  toss.onConfirm = 'lost-after-approval'
  toss.lookup = 'down'
  assert.deepEqual(await confirmOrder(fake.client, PLAN, back), { state: 'checking' })
  assert.equal(order().status, 'confirming')
  assert.equal(order().payment_key, 'pay_1')
  toss.lookup = 'ok'
  assert.equal((await confirmOrder(fake.client, PLAN, back)).state, 'paid')
  assert.equal(toss.confirms.length, 1)
})

test('카드가 거절되면 실패로 적고, 새 주문 번호로 다시 결제할 수 있다', async () => {
  const back = await startPayment()
  toss.onConfirm = 'rejected'
  assert.deepEqual(await confirmOrder(fake.client, PLAN, back), { state: 'failed', reason: 'declined' })
  assert.equal(order().status, 'failed')
  toss.onConfirm = 'ok'
  const next = await startPayment('pay_2')
  assert.notEqual(next.orderId, back.orderId)
  assert.equal((await confirmOrder(fake.client, PLAN, next)).state, 'paid')
})

test('결제된 주문은 paymentKey 가 같을 때만 열쇠를 준다', async () => {
  const { order: paid, key } = await pay()
  const query = { orderId: paid.id, amount: String(paid.amount) }
  for (const paymentKey of ['', 'pay_x', 'pay_1x']) {
    assert.deepEqual(await confirmOrder(fake.client, PLAN, { ...query, paymentKey }), { state: 'failed', reason: 'invalid' })
  }
  const again = await confirmOrder(fake.client, PLAN, { ...query, paymentKey: 'pay_1' })
  assert.equal(again.state === 'paid' && again.key, key)
})

test('배포된 곳의 시험 결제는 일정을 저절로 만들지 않는다', async () => {
  const { order: paid, key } = await pay()
  assert.equal(canAutoGenerate(paid), true) // 로컬 개발
  for (const VERCEL_ENV of ['preview', 'production']) {
    assert.equal(canAutoGenerate({ is_test: true }, { VERCEL_ENV, NODE_ENV: 'production' }), false)
    assert.equal(canAutoGenerate({ is_test: false }, { VERCEL_ENV, NODE_ENV: 'production' }), true)
  }
  setEnv({ ...LOCAL, NODE_ENV: 'production', VERCEL_ENV: 'preview' })
  assert.equal((await loadFullPlan(fake.client, PLAN, key))?.view, 'test-waiting')
})

test('이미 만들어진 일정은 시험 결제로 열쇠를 얻을 수 없다', async () => {
  const back = await startPayment()
  Object.assign(plan(), { full_itinerary: full, full_access_key: 'admin-key' })
  assert.deepEqual(await confirmOrder(fake.client, PLAN, back), { state: 'failed', reason: 'already-paid' })
  assert.equal(toss.confirms.length, 0)
})

test('열쇠가 틀리면 없는 주소다', async () => {
  const { key } = await pay()
  for (const wrong of [undefined, '', 'x', key + 'x', key.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'))]) {
    assert.equal(await loadFullPlan(fake.client, PLAN, wrong), null)
  }
  assert.ok(await loadFullPlan(fake.client, PLAN, key))
})

test('열기 전에는 일정 내용이 나가지 않고, 처음 연 시각은 바뀌지 않는다', async () => {
  const { key } = await pay()
  plan().full_itinerary = full
  const before = await loadFullPlan(fake.client, PLAN, key)
  assert.equal(before?.view, 'ready')
  assert.ok(!JSON.stringify(before).includes(SECRET))

  assert.equal(await openFullPlan(fake.client, PLAN, key), 'opened')
  const first = order().opened_at
  assert.ok(first)
  await new Promise((r) => setTimeout(r, 5))
  assert.equal(await openFullPlan(fake.client, PLAN, key), 'opened')
  assert.equal(order().opened_at, first)
  assert.equal((await loadFullPlan(fake.client, PLAN, key))?.view, 'open')
})

test('환불된 결제와 확인하지 못한 결제는 열리지 않는다', async () => {
  const { key } = await pay()
  plan().full_itinerary = full
  toss.lookup = 'down'
  assert.equal(await openFullPlan(fake.client, PLAN, key), 'unknown')
  toss.lookup = 'ok'
  toss.status = 'CANCELED'
  assert.equal(await openFullPlan(fake.client, PLAN, key), 'refunded')
  assert.equal(order().opened_at, null)
  assert.equal((await loadFullPlan(fake.client, PLAN, key))?.view, 'refunded')
})

test('관리자가 주문 없이 만든 일정은 열쇠만 맞으면 바로 보인다', async () => {
  Object.assign(plan(), { full_itinerary: full, full_access_key: 'admin-key' })
  assert.equal((await loadFullPlan(fake.client, PLAN, 'admin-key'))?.view, 'open')
  assert.equal(await loadFullPlan(fake.client, PLAN, 'admin-kex'), null)
})

test('실패했거나 300초를 넘긴 일정만 다시 만들 수 있다', async () => {
  const { order: paid, key } = await pay()
  const broken = (async () => { throw Object.assign(new Error('x'), { status: 503 }) }) as unknown as Generate
  await runGeneration(fake.client, (await claimGeneration(fake.client, paid.id, 'first'))!, { generate: broken })
  assert.equal((await loadFullPlan(fake.client, PLAN, key))?.view, 'failed')

  assert.ok(await claimGeneration(fake.client, paid.id, 'retry'))
  assert.equal(await claimGeneration(fake.client, paid.id, 'retry'), null) // 만드는 중
  assert.equal((await loadFullPlan(fake.client, PLAN, key))?.view, 'making')

  order().generation_started_at = new Date(Date.now() - 301_000).toISOString()
  assert.equal((await loadFullPlan(fake.client, PLAN, key))?.view, 'failed')
  assert.ok(await claimGeneration(fake.client, paid.id, 'retry'))
})

test('닫혀 있으면 주문을 만들지도, 승인하지도 않는다', async () => {
  const back = await startPayment()
  setEnv({ ...LOCAL, NODE_ENV: 'production', VERCEL_ENV: 'production' })
  assert.deepEqual(await createOrder(fake.client, { planId: PLAN, email: 'a@b.co', language: 'ko', agreed: true }), { ok: false, error: 'closed' })
  assert.equal(fake.tables.orders.length, 1)
  assert.equal((await confirmOrder(fake.client, PLAN, back)).state, 'failed')
  assert.equal(toss.confirms.length, 0)
})

test('동의하지 않았거나 이메일이 틀리면 주문을 만들지 않는다', async () => {
  const base = { planId: PLAN, email: 'a@b.co', language: 'ko' as const, agreed: true }
  assert.deepEqual(await createOrder(fake.client, { ...base, agreed: false }), { ok: false, error: 'agree' })
  assert.deepEqual(await createOrder(fake.client, { ...base, email: 'a@b' }), { ok: false, error: 'email' })
  assert.deepEqual(await createOrder(fake.client, { ...base, planId: 'x' }), { ok: false, error: 'not-found' })
  assert.equal(fake.tables.orders.length, 0)
})

test('어디서 결제가 열리는지', () => {
  const at = (env: Record<string, string>, open = false) => checkoutOpen(env, open)
  assert.equal(at({ ...keys('live'), VERCEL_ENV: 'production' }), false)
  assert.equal(at({ ...keys('live'), VERCEL_ENV: 'production' }, true), true)
  assert.equal(at({ ...keys('test'), VERCEL_ENV: 'preview' }), true)
  assert.equal(at({ ...keys('test'), NODE_ENV: 'development' }), true)
  assert.equal(at({ ...keys('test'), NODE_ENV: 'production' }, true), false) // VERCEL_ENV 를 모른다
  assert.equal(at({ VERCEL_ENV: 'preview' }), false) // 키가 없다
  assert.equal(at({ ...keys('live'), VERCEL_ENV: 'preview' }), false) // 미리보기에서 진짜 돈이 나가지 않게
  assert.equal(at({ TOSS_SECRET_KEY: 'live_sk', TOSS_CLIENT_KEY: 'test_ck', VERCEL_ENV: 'production' }, true), false)
})
