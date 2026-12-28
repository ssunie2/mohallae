// 실행: npm test
// 결제에서 틀리면 돈이 잘못 움직이는 것들을 지킨다. 진짜 토스·Supabase·AI 에는 닿지 않는다.
import { afterEach, beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { claimGeneration, confirmOrder, createOrder, loadFullPlan, openFullPlan, purchasable, retryUnfinished, runGeneration, unfinished } from './checkout.ts'
import { canAutoGenerate, checkoutOpen, isTestMode, testCheckoutOpen } from './checkout-env.ts'
import { AUTO_RETRY_HOURS, FULL_PLAN_PRICE_KRW } from './orders.ts'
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

// ── 일정이 안 만들어졌을 때 ─────────────────────────────

/** 시계를 멈추고 원하는 만큼 앞으로 돌린다 */
const MIN = 60_000
const clock = {
  start: () => mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-27T12:00:00+09:00') }), // 가짜 토스의 승인 시각과 같다
  pass: (minutes: number) => mock.timers.setTime(Date.now() + minutes * MIN),
}
afterEach(() => mock.timers.reset())

/** 부를 때마다 차례대로 실패하거나(숫자 = AI 오류 번호) 성공하는 가짜 AI. 마지막 것은 계속 되풀이한다 */
function ai(...answers: ('ok' | number)[]) {
  const fakeAi = Object.assign(
    (async () => {
      const answer = answers[Math.min(fakeAi.calls++, answers.length - 1)]
      if (answer !== 'ok') throw Object.assign(new Error('x'), { status: answer })
      return full
    }) as unknown as Generate,
    { calls: 0 },
  )
  return fakeAi
}
const cron = (generate: Generate) => retryUnfinished(fake.client, { generate })
const view = async (key: string) => (await loadFullPlan(fake.client, PLAN, key))?.view

test('한 번 실패하면 5분 뒤 저절로 다시 만들고, 성공하면 열 수 있다', async () => {
  clock.start()
  const { order: paid, key } = await pay()
  const generate = ai(503, 'ok')
  await runGeneration(fake.client, (await claimGeneration(fake.client, paid.id, 'first'))!, { generate })
  assert.equal(await view(key), 'late')
  assert.equal(order().generation_error, 'AI 오류 503')

  clock.pass(4)
  assert.deepEqual(await cron(generate), { made: 0, failed: 0, refunded: 0 }) // 아직 때가 아니다
  clock.pass(1)
  assert.deepEqual(await cron(generate), { made: 1, failed: 0, refunded: 0 })
  assert.equal(await view(key), 'ready')
  assert.deepEqual([order().generation, order().generation_attempts, order().generation_error], ['done', 2, null])
  clock.pass(60)
  await cron(generate)
  assert.equal(generate.calls, 2)
})

test('결제 직후 창이 닫혀 시작도 못 한 주문을 서버가 만든다', async () => {
  clock.start()
  await pay()
  assert.equal((await cron(ai('ok'))).made, 1)
})

test('계속 실패하면 간격을 늘려 가다 정해진 시간이 지나면 멈추고 환불 대상이 된다', async () => {
  clock.start()
  const { key } = await pay()
  const generate = ai(503)
  const at: number[] = []
  for (let minute = 0; minute <= (AUTO_RETRY_HOURS + 6) * 60; minute += 5) {
    const before = generate.calls
    await cron(generate)
    if (generate.calls > before) at.push(minute)
    clock.pass(5)
  }
  assert.deepEqual(at, [0, 5, 15, 35, 75, 155, 275, 395, 515])
  assert.equal(await view(key), 'refund-due')
  assert.deepEqual(unfinished(order()), { state: 'refund-due', nextAt: null, due: false, cutOff: false })

  // 관리자는 그 뒤에도 누를 수 있다
  const claimed = await claimGeneration(fake.client, order().id, 'retry')
  await runGeneration(fake.client, claimed!, { generate: ai('ok') })
  assert.equal(await view(key), 'ready')
})

test('정해진 시간 직전까지는 늦어짐, 지나면 환불 대상이다', async () => {
  clock.start()
  const { key } = await pay()
  clock.pass(AUTO_RETRY_HOURS * 60 - 1)
  assert.equal(await view(key), 'late')
  clock.pass(1)
  assert.equal(await view(key), 'refund-due')
  assert.equal(await claimGeneration(fake.client, order().id, 'auto'), null)
})

test('만드는 중에 서버가 죽으면 300초 뒤 다음 차례가 이어받는다', async () => {
  clock.start()
  const { order: paid, key } = await pay()
  const dead = await claimGeneration(fake.client, paid.id, 'first') // 여기서 서버가 죽었다. 아무도 결과를 적지 않는다
  assert.equal(await view(key), 'making')
  clock.pass(4)
  assert.equal((await cron(ai('ok'))).made, 0)
  assert.equal(await claimGeneration(fake.client, paid.id, 'retry'), null) // 관리자도 아직 못 누른다
  clock.pass(2)
  assert.equal(unfinished(order()).cutOff, true)
  const next = await claimGeneration(fake.client, paid.id, 'auto')
  assert.equal(next?.generation_attempts, 2)

  // 죽은 줄 알았던 앞 서버가 뒤늦게 실패를 적어도 새로 만드는 쪽을 건드리지 않는다
  await runGeneration(fake.client, dead!, { generate: ai(503) })
  assert.equal(order().generation, 'running')
})

test('예약 실행·관리자·손님 화면이 동시에 불러도 AI 는 한 번만 부른다', async () => {
  clock.start()
  const { order: paid } = await pay()
  const generate = ai('ok')
  await Promise.all([
    cron(generate), cron(generate), cron(generate),
    ...(['first', 'retry'] as const).map(async (from) => {
      const claimed = await claimGeneration(fake.client, paid.id, from)
      if (claimed) await runGeneration(fake.client, claimed, { generate })
    }),
  ])
  assert.equal(generate.calls, 1)
  assert.equal(order().generation_attempts, 1)
})

test('AI 계정 문제(402)면 1시간마다 해 보고, 충전하면 저절로 이어진다', async () => {
  clock.start()
  const { key } = await pay()
  const generate = ai(402, 402, 'ok')
  await cron(generate)
  assert.match(order().generation_error!, /402/)
  clock.pass(55)
  await cron(generate)
  assert.equal(generate.calls, 1)
  clock.pass(5)
  await cron(generate)
  clock.pass(60) // 그 사이 충전했다
  assert.equal((await cron(generate)).made, 1)
  assert.equal(await view(key), 'ready')
})

test('토스에서 환불한 주문은 만들지 않고 환불됨으로 적는다', async () => {
  clock.start()
  const { key } = await pay()
  const generate = ai('ok')
  clock.pass((AUTO_RETRY_HOURS + 1) * 60)
  assert.deepEqual(await cron(generate), { made: 0, failed: 0, refunded: 0 })
  assert.equal(await view(key), 'refund-due')
  toss.status = 'CANCELED' // 오너가 상점관리자에서 취소했다
  assert.equal((await cron(generate)).refunded, 1)
  assert.equal(await view(key), 'refunded')
  assert.equal(generate.calls, 0)
})

test('승인 답을 잃고 손님이 창을 닫아도 서버가 결제를 확인하고 일정을 만든다', async () => {
  clock.start()
  const back = await startPayment()
  Object.assign(toss, { onConfirm: 'lost-after-approval', lookup: 'down' })
  assert.deepEqual(await confirmOrder(fake.client, PLAN, back), { state: 'checking' })
  toss.lookup = 'ok'
  assert.equal((await cron(ai('ok'))).made, 1)
  assert.equal(order().status, 'paid')
})

test('이미 저장된 일정은 다시 만들지 않는다', async () => {
  clock.start()
  await pay()
  plan().full_itinerary = full // 저장은 됐는데 주문에 '다 만듦'을 못 적었다
  const generate = ai('ok')
  await cron(generate)
  assert.equal(generate.calls, 0)
  assert.equal(order().generation, 'done')
})

test('다른 종류(시험·진짜)의 주문은 건드리지 않는다', async () => {
  clock.start()
  await pay()
  setEnv({ NODE_ENV: 'production', VERCEL_ENV: 'production', ...keys('live') })
  const generate = ai('ok')
  await cron(generate)
  assert.equal(generate.calls, 0)
  assert.equal(order().status, 'paid')
})

test('닫혀 있으면 주문을 만들지도, 승인하지도 않는다', async () => {
  const back = await startPayment()
  // 실제 사이트에 키가 없을 때, 그리고 진짜 키를 넣었지만 판매를 아직 열지 않았을 때(PAID_ORDERS_OPEN = false)
  for (const env of [{}, keys('live')]) {
    setEnv({ ...env, NODE_ENV: 'production', VERCEL_ENV: 'production' })
    order().is_test = isTestMode() // 시험 주문이라서가 아니라 닫혀 있어서 막혀야 한다
    assert.equal(testCheckoutOpen(), false)
    assert.deepEqual(await createOrder(fake.client, { planId: PLAN, email: 'a@b.co', language: 'ko', agreed: true }), { ok: false, error: 'closed' })
    assert.equal(fake.tables.orders.length, 1)
    assert.equal((await confirmOrder(fake.client, PLAN, back)).state, 'failed')
    assert.equal(toss.confirms.length, 0)
  }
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
  assert.equal(at({ ...keys('live'), VERCEL_ENV: 'production' }), false) // 가장 중요하다: 열기 전에 진짜 돈이 나가지 않는다
  assert.equal(at({ ...keys('live'), VERCEL_ENV: 'production' }, true), true)
  assert.equal(at({ ...keys('test'), VERCEL_ENV: 'preview' }), true)
  assert.equal(at({ ...keys('test'), NODE_ENV: 'development' }), true)
  assert.equal(at({ ...keys('test'), NODE_ENV: 'production' }, true), false) // VERCEL_ENV 를 모른다
  assert.equal(at({ VERCEL_ENV: 'preview' }), false) // 키가 없다
  assert.equal(at({ ...keys('live'), VERCEL_ENV: 'preview' }), false) // 미리보기에서 진짜 돈이 나가지 않게
  assert.equal(at({ ...keys('live'), NODE_ENV: 'development' }, true), false)
  assert.equal(at({ ...keys('live'), NODE_ENV: 'production' }, true), false) // VERCEL_ENV 를 모른다
  for (const open of [false, true]) {
    assert.equal(at({ ...keys('test'), VERCEL_ENV: 'production' }, open), true) // 카드사 심사용 시험 결제
    assert.equal(testCheckoutOpen({ ...keys('test'), VERCEL_ENV: 'production' }), true)
    assert.equal(at({ VERCEL_ENV: 'production' }, open), false)
    assert.equal(at({ TOSS_SECRET_KEY: 'live_sk', TOSS_CLIENT_KEY: 'test_ck', VERCEL_ENV: 'production' }, open), false)
    assert.equal(at({ TOSS_SECRET_KEY: 'test_sk', TOSS_CLIENT_KEY: 'live_ck', VERCEL_ENV: 'production' }, open), false)
  }
})
