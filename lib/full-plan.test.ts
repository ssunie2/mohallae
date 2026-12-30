import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { RETRY, TIERS } from './ai.ts'
import { claimGeneration, runGeneration, unfinished } from './checkout.ts'
import { makeFullPlan } from './full-plan.ts'
import { fakeDb } from './testing/fake-db.ts'
import type { Order } from './types.ts'

// 진짜 generateJson 을 지나, 가짜 Gateway 로 유료 일정을 만든다

const PLAN = '11111111-1111-4111-8111-111111111111'
const ORDER = '22222222-2222-4222-8222-222222222222'
const real = { fetch: globalThis.fetch, log: console.log, warn: console.warn, error: console.error, pause: RETRY.pauseMs, minLeft: RETRY.minLeftMs }
let db: ReturnType<typeof fakeDb>
let called: string[]

type Schema = { type: string; properties?: Record<string, Schema>; items?: Schema; description?: string }
const MONEY = ['accommodation', 'dining', 'transport', 'activities', 'totalEstimate']
/** 받은 형식대로 채운 답. 합계는 일부러 틀리게 쓴다 */
const fill = (s: Schema, key = ''): unknown =>
  s.type === 'object' ? Object.fromEntries(Object.entries(s.properties!).map(([k, v]) => [k, fill(v, k)]))
  : s.type === 'array' ? Array.from({ length: Number(s.description?.match(/\d+/)?.[0] ?? 1) }, () => fill(s.items!, key))
  : s.type === 'integer' ? 1 : s.type === 'boolean' ? false
  : key === 'totalEstimate' ? '9 KRW' : MONEY.includes(key) ? '1,000 KRW' : '글'

/** 차례대로: 숫자 = 오류, 'ok' = 맞는 답, 'bad' = 금지어가 든 답. 마지막 것은 되풀이한다 */
function gateway(...answers: (number | 'ok' | 'bad')[]) {
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(String(init!.body))
    const answer = answers[Math.min(called.push(body.model), answers.length) - 1]
    if (typeof answer === 'number') return new Response('{"error":{"type":"x"}}', { status: answer })
    const made = fill(body.response_format.json_schema.schema) as { tripTitle: string }
    if (answer === 'bad') made.tripTitle = 'We book everything'
    const chunk = { choices: [{ delta: { content: JSON.stringify(made) }, finish_reason: 'stop' }] }
    return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`)
  }
}

beforeEach(() => {
  called = []
  process.env.AI_GATEWAY_API_KEY = 'test'
  Object.assign(RETRY, { pauseMs: 20, minLeftMs: 50 })
  console.log = console.warn = console.error = () => {}
  const now = new Date().toISOString()
  db = fakeDb({
    plans: [{ id: PLAN, start_date: '2027-03-02', duration_days: 1, travelers: 2, destinations: ['Busan'], styles: [], budget_currency: 'KRW', language: 'ko', itinerary: null, full_itinerary: null, full_access_key: null }],
    orders: [{ id: ORDER, created_at: now, plan_id: PLAN, status: 'paid', paid_at: now, is_test: false, generation: 'none', generation_started_at: null, generation_attempts: 0, generation_error: null, generation_next_at: null }],
  })
})
afterEach(() => {
  globalThis.fetch = real.fetch
  Object.assign(console, { log: real.log, warn: real.warn, error: real.error })
  Object.assign(RETRY, { pauseMs: real.pause, minLeftMs: real.minLeft })
})

const saved = () => db.tables.plans[0].full_itinerary as { costBreakdown: { totalEstimate: string } } | null
async function runOrder(budgetMs: number) {
  await runGeneration(db.client, (await claimGeneration(db.client, ORDER, 'first'))!, { budgetMs })
  const order = db.tables.orders[0] as unknown as Order
  return { order, minutes: Math.round((unfinished(order).nextAt! - Date.now()) / 60_000) }
}

test('첫 회사가 실패하고 둘째가 검사에 걸리면 셋째가 만들고, 합계는 코드로 고쳐 저장한다', async () => {
  gateway(503, 'bad', 'ok')
  assert.deepEqual(await makeFullPlan(db.client, PLAN), [])
  assert.deepEqual(called, TIERS.paid.models)
  assert.match(saved()!.costBreakdown.totalEstimate, /4,000/)
})

test('끝까지 검사에 걸리면 저장하지 않고 이유를 돌려주며, 정한 시간을 넘지 않는다', async () => {
  gateway('bad')
  const started = Date.now()
  const problems = await makeFullPlan(db.client, PLAN, { budgetMs: 400 })
  assert.ok(Date.now() - started < 700)
  assert.ok(called.length >= 3)
  assert.match(problems.join(), /we book/i)
  assert.equal(saved(), null)
})

test('세 회사가 모두 실패하면 이유를 적고 5분 뒤로 넘긴다', async () => {
  gateway(503)
  const { order, minutes } = await runOrder(300)
  assert.equal(order.generation, 'failed')
  assert.equal(order.generation_error, 'AI 가 일정을 만들지 못했습니다 — 마지막 이유: 오류 503 x')
  assert.equal(minutes, 5)
})

test('402 면 한 번만 부르고 1시간 뒤로 넘긴다', async () => {
  gateway(402)
  const { order, minutes } = await runOrder(5_000)
  assert.equal(called.length, 1)
  assert.match(order.generation_error!, /AI 계정 문제 402/)
  assert.equal(minutes, 60)
})
