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

/**
 * 이 주문의 일정을 만들 차례를 가져온다. 성공한 요청 하나만 돌려받는다.
 * 만드는 중(300초 안)이거나 다 만들었으면 null 이다.
 */
export async function claimGeneration(
  db: SupabaseClient,
  orderId: string,
  from: 'first' | 'retry',
): Promise<Order | null> {
  const stale = new Date(Date.now() - GENERATION_LIMIT_MS).toISOString()
  const claim = db
    .from('orders')
    .update({ generation: 'running', generation_started_at: new Date().toISOString() })
    .eq('id', orderId)
    .eq('status', 'paid')
  const { data, error } = await (
    from === 'first'
      ? claim.eq('generation', 'none')
      : claim.or(`generation.in.(none,failed),and(generation.eq.running,generation_started_at.lt."${stale}")`)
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
  try {
    problems = await makeFullPlan(db, order.plan_id!, options)
  } catch (e) {
    const err = e as { name?: string; status?: number }
    problems = [err.name === 'TimeoutError' || err.name === 'AbortError' ? 'AI 가 시간 안에 끝내지 못했습니다' : `AI 오류 ${err.status ?? ''}`]
    console.error('유료 일정 만들기 실패:', order.id, err.name, err.status)
  }
  const { error } = await db
    .from('orders')
    .update({ generation: problems.length === 0 ? 'done' : 'failed' })
    .eq('id', order.id)
    .eq('generation_started_at', order.generation_started_at) // 그 사이 다시 만들기가 시작됐으면 건드리지 않는다
  if (error) console.error('일정 상태 저장 실패:', order.id, error.message)
  return problems
}

// ── 유료 일정 주소 ──────────────────────────────────────

export type PlanFacts = { id: string; start_date: string; duration_days: number; travelers: number; destinations: string[] }

export type FullPlanState = { plan: PlanFacts; order: Order | null } & (
  | { view: 'making' | 'failed' | 'ready' | 'refunded' | 'test-waiting' }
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
    const late = Date.now() - Date.parse(order.generation_started_at ?? '') > GENERATION_LIMIT_MS
    const stopped = order.generation === 'failed' || (order.generation === 'running' && late)
    return { plan, order, view: stopped ? 'failed' : 'making' }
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
  const found = await findPayment(order.id)
  if (!found.ok || !keyMatches(order.payment_key, found.payment.paymentKey)) return 'unknown'
  if (found.payment.status === 'CANCELED' || found.payment.status === 'PARTIAL_CANCELED') {
    await db.from('orders').update({ status: 'refunded' }).eq('id', order.id).eq('status', 'paid')
    return 'refunded'
  }
  if (found.payment.status !== 'DONE') return 'unknown'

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
