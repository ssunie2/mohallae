import type { SupabaseClient } from '@supabase/supabase-js'
import { canAutoGenerate, checkoutOpen, isTestMode } from './checkout-env.ts'
import { ensureAccessKey, keyMatches, makeFullPlan, type Generate } from './full-plan.ts'
import { FULL_PLAN_PRICE_KRW } from './orders.ts'
import { confirmPayment, findPayment, type TossResult } from './toss.ts'
import type { FullItinerary, Order } from './types.ts'

/**
 * 전체 일정 결제의 서버 쪽. 화면(app/mohallae/plan/[id]/checkout · full)과 관리자 화면이 부른다.
 *
 * 돈에 관한 약속
 * - 금액은 우리 DB 에 적힌 주문 금액만 쓴다
 * - '한 번만'은 전부 DB 가 지킨다: `update … where status = 'pending'` 은 동시에 여럿이 불러도 하나만 성공한다
 * - 응답을 못 받으면 실패라고 하지 않는다. 토스에 조회해서 정하고, 그래도 모르면 '확인 중'이다
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** 만들기 시작하고 이만큼 지나면 끊긴 것으로 본다. 서버 함수가 300초에 끊긴다(maxDuration) */
const GENERATION_LIMIT_MS = 300_000

const MINUTE_MS = 60_000

/** 결제하고 이 시간이 지나도록 일정이 없으면 저절로 만들기를 멈추고 환불 대상으로 본다. **바꿀 때는 이 숫자만 고친다** */
export const AUTO_RETRY_HOURS = 24

/** 결제하고 이만큼 지나면 손님에게 '늦어지고 있다'고 알린다 */
const LATE_AFTER_MS = 5 * MINUTE_MS

/** 저절로 다시 만드는 주문은 한 번에 이만큼만. 나머지는 다음 차례(5분 뒤)에 한다 */
const RETRY_BATCH = 5

// ── 살 수 있는 일정인지 ─────────────────────────────────

export type Purchasable = 'ok' | 'not-found' | 'paid' | 'checking'

/** 결제 화면을 열 때, 주문을 만들 때, 승인하기 직전에 본다. own — 승인하려는 주문 자신은 '다른 결제'로 치지 않는다 */
export async function purchasable(db: SupabaseClient, planId: string, own?: string): Promise<Purchasable> {
  if (!UUID.test(planId)) return 'not-found'
  const { data: plan } = await db.from('plans').select('id').eq('id', planId).not('itinerary', 'is', null).maybeSingle()
  if (!plan) return 'not-found'

  const { data: made } = await db.from('plans').select('id').eq('id', planId).not('full_itinerary', 'is', null).maybeSingle()
  if (made) return 'paid' // 이미 만들어진 일정이다. 관리자가 만든 것을 시험 결제로 여는 길도 여기서 막힌다

  const { data } = await db.from('orders').select('*').eq('plan_id', planId).in('status', ['confirming', 'paid']).maybeSingle()
  if (!data || data.id === own) return 'ok'
  // 승인하다 창을 닫은 주문이 이 일정을 붙잡고 있을 수 있다. 토스에 물어 정리한다
  const order = data as Order
  const status = order.status === 'confirming' ? await settle(db, order, await findPayment(order.id)) : order.status
  return status === 'paid' ? 'paid' : status === 'confirming' ? 'checking' : 'ok'
}

// ── 주문 만들기 ─────────────────────────────────────────

export type CreateResult =
  | { ok: true; orderId: string; amount: number }
  | { ok: false; error: 'closed' | 'email' | 'agree' | 'not-found' | 'paid' | 'checking' | 'save' }

/** 결제창을 띄우기 직전에 부른다. 화면에서 온 값은 전부 다시 확인하고, 금액은 받지 않는다 */
export async function createOrder(
  db: SupabaseClient,
  input: { planId: string; email: string; language: 'ko' | 'en'; agreed: boolean },
): Promise<CreateResult> {
  if (!checkoutOpen()) return { ok: false, error: 'closed' }
  const email = String(input.email ?? '').trim()
  if (email.length > 200 || !EMAIL.test(email)) return { ok: false, error: 'email' }
  if (input.agreed !== true) return { ok: false, error: 'agree' }

  const planId = String(input.planId)
  const state = await purchasable(db, planId)
  if (state !== 'ok') return { ok: false, error: state }

  const { data, error } = await db
    .from('orders')
    .insert({
      plan_id: planId,
      email,
      language: input.language === 'en' ? 'en' : 'ko',
      amount: FULL_PLAN_PRICE_KRW,
      is_test: isTestMode(),
      agreed_at: new Date().toISOString(),
    })
    .select('id, amount')
    .single()
  if (error || !data) {
    console.error('주문 저장 실패:', planId, error?.message)
    return { ok: false, error: 'save' }
  }
  return { ok: true, orderId: data.id, amount: data.amount }
}

// ── 승인 ────────────────────────────────────────────────

export type ConfirmResult =
  | { state: 'paid'; order: Order; key: string }
  /** 승인됐는지 아직 모른다. 새로고침하면 다시 확인한다 */
  | { state: 'checking' }
  | { state: 'failed'; reason: 'declined' | 'amount' | 'already-paid' | 'invalid' }

/** 토스가 성공 주소로 돌려보냈을 때 부른다. 몇 번을 불러도 승인 요청은 한 번만 나간다 */
export async function confirmOrder(
  db: SupabaseClient,
  planId: string,
  query: { orderId: string; paymentKey: string; amount: string },
): Promise<ConfirmResult> {
  const { orderId, paymentKey } = query
  if (!UUID.test(planId) || !UUID.test(orderId) || !paymentKey || paymentKey.length > 200) return { state: 'failed', reason: 'invalid' }

  const { data } = await db.from('orders').select('*').eq('id', orderId).eq('plan_id', planId).maybeSingle()
  if (!data) return { state: 'failed', reason: 'invalid' }
  let order = data as Order

  if (order.status === 'pending') {
    // 주소에 실려 온 금액은 믿지 않는다. 다르면 승인하지 않는다 = 돈이 나가지 않는다
    if (query.amount !== String(order.amount)) return { state: 'failed', reason: 'amount' }
    if (!checkoutOpen() || order.is_test !== isTestMode()) return { state: 'failed', reason: 'invalid' }
    const free = await purchasable(db, planId, orderId)
    if (free === 'checking') return { state: 'checking' }
    if (free !== 'ok') return { state: 'failed', reason: 'already-paid' }

    // paymentKey 를 먼저 적는다. 이 한 줄을 바꾸는 데 성공한 요청만 승인을 보낸다
    const claimed = await db
      .from('orders')
      .update({ status: 'confirming', payment_key: paymentKey })
      .eq('id', order.id)
      .eq('status', 'pending')
      .select('*')
      .maybeSingle()
    // 같은 일정의 다른 주문이 먼저 승인에 들어갔다 (orders_one_payment_per_plan). 이 주문은 승인하지 않는다
    if (claimed.error?.code === '23505') return { state: 'failed', reason: 'already-paid' }
    if (claimed.error) {
      console.error('승인 준비 실패:', order.id, claimed.error.message)
      return { state: 'checking' } // 아직 승인을 보내지 않았다. 새로고침하면 처음부터 다시 한다
    }
    if (claimed.data) {
      order = claimed.data as Order
      return finish(db, order, await approve(db, order, paymentKey))
    }
    // 다른 탭이 먼저 가져갔다. 그쪽이 적은 것을 다시 읽어 아래에서 확인한다
    const again = await db.from('orders').select('*').eq('id', order.id).maybeSingle()
    if (!again.data) return { state: 'checking' }
    order = again.data as Order
  }

  // 여기부터는 이미 승인에 들어간 주문이다. 주문 번호만 아는 사람에게는 아무것도 알려 주지 않는다
  if (!keyMatches(order.payment_key, paymentKey)) return { state: 'failed', reason: 'invalid' }
  if (order.status === 'confirming') return finish(db, order, await settle(db, order, await findPayment(order.id)))
  return finish(db, order, order.status)
}

async function finish(db: SupabaseClient, order: Order, status: Order['status']): Promise<ConfirmResult> {
  if (status === 'paid' || status === 'refunded') {
    const key = await ensureAccessKey(db, order.plan_id!)
    // 돈은 나갔는데 열쇠를 못 읽었다. 실패가 아니라 '확인 중' — 새로고침하면 이어진다
    return key ? { state: 'paid', order: { ...order, status }, key } : { state: 'checking' }
  }
  return status === 'failed' ? { state: 'failed', reason: 'declined' } : { state: 'checking' }
}

/** 승인을 보내고 결과를 정한다. 오류가 와도 바로 실패로 적지 않고 토스에 한 번 더 물어본다 */
async function approve(db: SupabaseClient, order: Order, paymentKey: string): Promise<Order['status']> {
  let confirmed = await confirmPayment(order, paymentKey)
  if (confirmed.ok) return settle(db, order, confirmed)

  let found = await findPayment(order.id)
  // 응답을 못 받았고 아직 승인 전이면 한 번만 다시 보낸다. 멱등키가 같아서 두 번 처리되지 않는다
  if (confirmed.http === 0 && found.ok && found.payment.status === 'IN_PROGRESS') {
    confirmed = await confirmPayment(order, paymentKey)
    found = confirmed.ok ? confirmed : await findPayment(order.id)
  }
  // 토스가 분명히 거절했는데(4xx) 상태가 아직 승인 전이면 실패다.
  // 처리 중(409) · 너무 잦음(429) · 이미 처리됨은 거절이 아니다 — 돈이 나갔을 수 있다
  const rejected =
    !confirmed.ok && clientError(confirmed.http) && ![409, 429].includes(confirmed.http) && confirmed.code !== 'ALREADY_PROCESSED_PAYMENT'
  if (!confirmed.ok) console.warn('결제 승인 안 됨:', order.id, confirmed.http, confirmed.code)
  return settle(db, order, found, rejected)
}

const clientError = (http: number) => http >= 400 && http < 500

/** 토스가 알려준 결제 상태를 주문에 옮겨 적는다. 모르면 confirming 그대로 둔다 */
async function settle(db: SupabaseClient, order: Order, result: TossResult, rejected = false): Promise<Order['status']> {
  if (result.ok) {
    const p = result.payment
    const same =
      p.orderId === order.id && keyMatches(order.payment_key, p.paymentKey) && p.totalAmount === order.amount && p.currency === 'KRW'
    if (p.status === 'DONE') {
      if (!same) {
        console.error('승인된 결제가 주문과 다르다 — 토스 상점관리자에서 확인할 것:', order.id)
        return 'confirming'
      }
      return mark(db, order, { status: 'paid', paid_at: p.approvedAt ?? new Date().toISOString() })
    }
    if (['ABORTED', 'EXPIRED', 'CANCELED', 'PARTIAL_CANCELED'].includes(p.status) || rejected) return mark(db, order, { status: 'failed' })
    return 'confirming'
  }
  // 토스에 그런 결제가 없다 — 승인된 적이 없다는 뜻이다
  if (result.http === 404 || (rejected && clientError(result.http))) return mark(db, order, { status: 'failed' })
  return 'confirming'
}

async function mark(db: SupabaseClient, order: Order, change: Partial<Order>): Promise<Order['status']> {
  // 토스가 '승인됨'이라고 하면 그 말이 맞다. 동시에 온 다른 요청이 실패로 적어 두었어도 덮어쓴다
  const from = change.status === 'paid' ? ['confirming', 'failed'] : ['confirming']
  const { error } = await db.from('orders').update(change).eq('id', order.id).in('status', from)
  if (error) {
    console.error('주문 상태 저장 실패:', order.id, error.message)
    return 'confirming' // 다음 새로고침 때 다시 적는다
  }
  return change.status!
}

// ── 일정 만들기 ─────────────────────────────────────────

/** 충전이나 키가 필요한 실패(계정 문제). 자주 다시 해도 소용없다 */
const ACCOUNT_ERRORS = [401, 402, 403]

/** 실패한 뒤 얼마나 기다렸다 다시 만들지: 5 · 10 · 20 · 40 · 80분, 그 뒤로는 2시간마다. 계정 문제면 늘 1시간 */
function retryDelayMs(attempts: number, httpStatus?: number) {
  if (ACCOUNT_ERRORS.includes(httpStatus ?? 0)) return 60 * MINUTE_MS
  return Math.min(5 * 2 ** (attempts - 1), 120) * MINUTE_MS
}

const autoRetryEndsAt = (order: Order) => Date.parse(order.paid_at ?? order.created_at) + AUTO_RETRY_HOURS * 60 * MINUTE_MS

/**
 * 일정이 아직 없는 결제된 주문이 지금 어떤 상태인지. 손님 화면·관리자 화면·자동 다시 만들기가 같은 답을 쓴다.
 *
 * running 만드는 중 / waiting 다음 차례를 기다림 / refund-due 시간이 다 지나 환불할 주문
 * nextAt — 다음에 저절로 만들 시각(ms). 더 만들지 않으면 null / due — 그 시각이 됐다 / cutOff — 만들다가 서버가 끊겼다
 */
export function unfinished(order: Order): { state: 'running' | 'waiting' | 'refund-due'; nextAt: number | null; due: boolean; cutOff: boolean } {
  const now = Date.now()
  const nextAt = Date.parse(order.generation_next_at ?? order.paid_at ?? order.created_at)
  const running = order.generation === 'running' && nextAt > now
  // '만드는 중'이라고 적힌 채 시간이 지났으면 서버가 끊겨 실패를 적지 못한 것이다
  const cutOff = order.generation === 'running' && !running
  if (running) return { state: 'running', nextAt: null, due: false, cutOff }
  const end = autoRetryEndsAt(order)
  if (now >= end) return { state: 'refund-due', nextAt: null, due: false, cutOff }
  return { state: 'waiting', nextAt: nextAt < end ? nextAt : null, due: nextAt <= now, cutOff }
}

/**
 * 이 주문의 일정을 만들 차례를 가져온다. 성공한 요청 하나만 돌려받는다.
 * 만드는 중(300초 안)이거나 다 만들었으면 null 이다.
 *
 * first 결제 직후 / retry 관리자가 누름 / auto 저절로 다시 만들기 (정해진 시각이 됐고 24시간 안일 때만)
 */
export async function claimGeneration(
  db: SupabaseClient,
  orderId: string,
  from: 'first' | 'retry' | 'auto',
): Promise<Order | null> {
  const seen = await db.from('orders').select('*').eq('id', orderId).maybeSingle()
  if (seen.error || !seen.data) return null
  const before = seen.data as Order
  if (from === 'auto' && Date.now() >= autoRetryEndsAt(before)) return null

  const now = new Date().toISOString()
  const claim = db
    .from('orders')
    .update({
      generation: 'running',
      generation_started_at: now,
      generation_attempts: before.generation_attempts + 1,
      // 서버가 죽으면 아무도 실패를 적지 못한다. 그때 이어받을 시각을 미리 적어 둔다
      generation_next_at: new Date(Date.now() + GENERATION_LIMIT_MS).toISOString(),
    })
    .eq('id', orderId)
    .eq('status', 'paid')
    .eq('generation_attempts', before.generation_attempts) // 그 사이 다른 요청이 가져갔으면 0줄이 바뀐다
  const { data, error } = await (
    from === 'first'
      ? claim.eq('generation', 'none')
      : from === 'retry'
        ? claim.or(`generation.in.(none,failed),and(generation.eq.running,generation_next_at.lt."${now}")`)
        : claim.in('generation', ['none', 'failed', 'running']).or(`generation_next_at.is.null,generation_next_at.lte."${now}"`)
  )
    .select('*')
    .maybeSingle()
  if (error) console.error('일정 만들기 준비 실패:', orderId, error.message)
  return (data as Order | null) ?? null
}

/** 가져온 차례대로 실제로 만든다. 실패한 이유를 돌려준다(빈 목록이면 성공). 예외를 던지지 않는다 */
export async function runGeneration(
  db: SupabaseClient,
  order: Order,
  options: { budgetMs?: number; generate?: Generate } = {},
): Promise<string[]> {
  let problems: string[]
  let http: number | undefined
  try {
    // 일정은 저장됐는데 주문에 '다 만듦'을 못 적었을 수 있다. 다시 만들면 손님이 이미 본 일정이 바뀐다
    const made = await db.from('plans').select('id').eq('id', order.plan_id!).not('full_itinerary', 'is', null).maybeSingle()
    if (made.error) throw new Error(made.error.message)
    problems = made.data ? [] : await makeFullPlan(db, order.plan_id!, options)
  } catch (e) {
    const err = e as { name?: string; status?: number; statusCode?: number }
    http = err.status ?? err.statusCode // AI 라이브러리마다 이름이 다르다
    problems = [
      err.name === 'TimeoutError' || err.name === 'AbortError'
        ? 'AI 가 시간 안에 끝내지 못했습니다'
        : ACCOUNT_ERRORS.includes(http ?? 0)
          ? `AI 계정 문제 ${http} — 충전이나 키를 확인해 주세요`
          : `AI 오류 ${http ?? ''}`.trim(),
    ]
    console.error('유료 일정 만들기 실패:', order.id, err.name, http)
  }
  const failed = problems.length > 0
  const { error } = await db
    .from('orders')
    .update({
      generation: failed ? 'failed' : 'done',
      generation_error: failed ? problems.slice(0, 3).join(' · ') : null,
      generation_next_at: failed ? new Date(Date.now() + retryDelayMs(order.generation_attempts, http)).toISOString() : null,
    })
    .eq('id', order.id)
    .eq('generation_started_at', order.generation_started_at) // 그 사이 다시 만들기가 시작됐으면 건드리지 않는다
  if (error) console.error('일정 상태 저장 실패:', order.id, error.message)
  return problems
}

/**
 * 결제는 끝났는데 일정이 없는 주문을 찾아 이어서 만든다. /api/generate-plans 가 5분마다 부른다 (vercel.json).
 * 겹쳐 불리거나 한 번 빠져도 괜찮다 — 만들 차례는 claimGeneration 이 하나에게만 주고, 빠진 주문은 다음 차례에 다시 보인다.
 *
 * 결제 '확인 중'으로 남은 주문도 여기서 토스에 물어 정리한다. 손님이 창을 닫으면 물어볼 사람이 없기 때문이다.
 * 진짜 주문은 진짜 키로, 시험 주문은 시험 키로만 토스에 물을 수 있어서 같은 종류만 본다.
 */
export async function retryUnfinished(
  db: SupabaseClient,
  { budgetMs = 240_000, generate }: { budgetMs?: number; generate?: Generate } = {},
): Promise<{ made: number; failed: number; refunded: number }> {
  const count = { made: 0, failed: 0, refunded: 0 }
  const paidOrChecking = (status: Order['status']) =>
    db.from('orders').select('*').eq('status', status).eq('is_test', isTestMode()).not('plan_id', 'is', null)

  const checking = await paidOrChecking('confirming').order('created_at', { ascending: false }).limit(20)
  if (checking.error) throw new Error(checking.error.message)
  await Promise.all((checking.data as Order[]).map(async (o) => settle(db, o, await findPayment(o.id))))

  const { data, error } = await paidOrChecking('paid').neq('generation', 'done').order('paid_at', { ascending: false }).limit(100)
  if (error) throw new Error(error.message)

  const orders = (data as Order[]).filter((o) => canAutoGenerate(o)).map((order) => ({ order, ...unfinished(order) }))
  const due = orders
    .filter((o) => o.due)
    .sort((a, b) => a.nextAt! - b.nextAt!)
    .slice(0, RETRY_BATCH)

  await Promise.all(
    [...due, ...orders.filter((o) => o.state === 'refund-due')].map(async ({ order, state }) => {
      // 토스에서 환불했으면 주문에도 적는다. 만들지도 않고, 관리자 화면의 '환불해 주세요'도 사라진다
      if ((await checkPayment(db, order)) === 'refunded') return void count.refunded++
      if (state === 'refund-due') return
      const claimed = await claimGeneration(db, order.id, 'auto')
      if (!claimed) return
      const problems = await runGeneration(db, claimed, { budgetMs, generate })
      count[problems.length === 0 ? 'made' : 'failed']++
    }),
  )
  return count
}

/** 토스에 물어 결제가 아직 살아 있는지 본다. 취소됐으면 주문에 '환불됨'을 적는다. unknown = 토스가 답하지 않았다 */
async function checkPayment(db: SupabaseClient, order: Order): Promise<'alive' | 'refunded' | 'unknown'> {
  const found = await findPayment(order.id)
  if (!found.ok || !keyMatches(order.payment_key, found.payment.paymentKey)) return 'unknown'
  if (found.payment.status === 'CANCELED' || found.payment.status === 'PARTIAL_CANCELED') {
    await db.from('orders').update({ status: 'refunded' }).eq('id', order.id).eq('status', 'paid')
    return 'refunded'
  }
  return found.payment.status === 'DONE' ? 'alive' : 'unknown'
}

// ── 유료 일정 주소 ──────────────────────────────────────

export type PlanFacts = { id: string; start_date: string; duration_days: number; travelers: number; destinations: string[] }

export type FullPlanState = { plan: PlanFacts; order: Order | null } & (
  | { view: 'making' | 'late' | 'refund-due' | 'ready' | 'refunded' | 'test-waiting' }
  | { view: 'open'; itinerary: FullItinerary }
)

/**
 * 유료 일정 주소에서 무엇을 보여 줄지. 열쇠가 틀리면 null(404)이다.
 * **일정 내용은 보여 줘도 될 때만 DB 에서 읽는다** — 열기 전 응답에 섞여 나갈 길을 아예 없앤다.
 */
export async function loadFullPlan(db: SupabaseClient, planId: string, key: string | undefined): Promise<FullPlanState | null> {
  if (!UUID.test(planId) || !key) return null
  const { data: row } = await db
    .from('plans')
    .select('id, start_date, duration_days, travelers, destinations, full_access_key')
    .eq('id', planId)
    .maybeSingle()
  if (!row || !keyMatches(row.full_access_key, key)) return null
  // 열쇠는 화면으로 넘기지 않는다
  const plan: PlanFacts = {
    id: row.id, start_date: row.start_date, duration_days: row.duration_days, travelers: row.travelers, destinations: row.destinations,
  }

  const orders = await db
    .from('orders')
    .select('*')
    .eq('plan_id', planId)
    .in('status', ['paid', 'refunded'])
    .order('created_at', { ascending: false })
  // 주문을 못 읽었는데 '주문 없음'으로 치면 결제한 일정이 그냥 열려 버린다
  if (orders.error) throw new Error(`orders: ${orders.error.message}`)
  const list = (orders.data ?? []) as Order[]
  const order = list.find((o) => o.status === 'paid') ?? list[0] ?? null

  if (order?.status === 'refunded') return { plan, order, view: 'refunded' }

  if (order && !order.opened_at) {
    const { data: made } = await db.from('plans').select('id').eq('id', planId).not('full_itinerary', 'is', null).maybeSingle()
    if (made) return { plan, order, view: 'ready' }
    if (!canAutoGenerate(order)) return { plan, order, view: 'test-waiting' }
    if (unfinished(order).state === 'refund-due') return { plan, order, view: 'refund-due' }
    const late = order.generation === 'failed' || Date.now() - Date.parse(order.paid_at ?? order.created_at) > LATE_AFTER_MS
    return { plan, order, view: late ? 'late' : 'making' }
  }

  // 이미 연 주문이거나, 관리자가 주문 없이 만든 일정
  const { data } = await db.from('plans').select('full_itinerary').eq('id', planId).maybeSingle()
  const itinerary = data?.full_itinerary as FullItinerary | null | undefined
  return itinerary ? { plan, order, view: 'open', itinerary } : null
}

/**
 * '열기'를 눌렀을 때. 토스에 물어 결제가 살아 있을(DONE) 때만 열고, 처음 연 시각을 적는다.
 * 'unknown' 은 토스가 답하지 않은 것이다 — 열지 않고 다시 눌러 달라고 한다.
 */
export async function openFullPlan(
  db: SupabaseClient,
  planId: string,
  key: string,
): Promise<'opened' | 'refunded' | 'unknown' | 'not-found'> {
  const state = await loadFullPlan(db, planId, key)
  if (!state) return 'not-found'
  if (state.view === 'open') return 'opened'
  if (state.view === 'refunded') return 'refunded'
  if (state.view !== 'ready' || !state.order) return 'unknown'

  const { order } = state
  const payment = await checkPayment(db, order)
  if (payment !== 'alive') return payment

  // 비어 있을 때만 적는다. 두 번 눌러도 처음 시각이 남는다
  const { error } = await db
    .from('orders')
    .update({ opened_at: new Date().toISOString() })
    .eq('id', order.id)
    .is('opened_at', null)
  if (error) {
    console.error('연 시각 저장 실패:', order.id, error.message)
    return 'unknown'
  }
  return 'opened'
}
