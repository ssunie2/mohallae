import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { notFound, redirect, unstable_rethrow } from 'next/navigation'
import { isAdmin } from '@/lib/admin-auth'
import { supabaseServer } from '@/lib/supabase-server'
import { claimGeneration, runGeneration, unfinished } from '@/lib/checkout'
import { canAutoGenerate } from '@/lib/checkout-env'
import { ensureAccessKey, makeFullPlan } from '@/lib/full-plan'
import { AUTO_RETRY_HOURS } from '@/lib/orders'
import type { ConsultationStatus, Order } from '@/lib/types'
import { fullPlanHref } from '../mohallae/plan/[id]/format'
import { DeleteButton } from './DeleteButton'
import { PendingButton } from './PendingButton'
import { Figtree } from 'next/font/google'
import base from '../mohallae/mohallae.module.css'

// 유료 일정 생성에 시간이 걸린다. 무료(12.7초)보다 내용이 많아 더 걸린다.
export const maxDuration = 300

// 항상 최신을 읽는다. 신청 목록은 미리 만들어두면 안 된다.
export const dynamic = 'force-dynamic'

const STATUS_LABEL: Record<ConsultationStatus, string> = {
  received: '접수',
  in_progress: '진행중',
  done: '완료',
  cancelled: '취소',
}

const ORDER_LABEL: Record<Order['status'], string> = {
  pending: '결제 전',
  confirming: '확인 중',
  paid: '결제됨',
  failed: '실패',
  refunded: '환불됨',
}

const GENERATION_LABEL: Record<Order['generation'], string> = {
  none: '일정 아직 안 만듦',
  running: '일정 만드는 중',
  done: '일정 만듦',
  failed: '일정 만들기 실패',
}

/** proxy.ts 의 matcher 가 바뀌어도 열리지 않게, 화면과 서버 액션이 저마다 맨 앞에서 한 번 더 확인한다 */
async function requireAdmin() {
  if (!isAdmin((await headers()).get('authorization'))) notFound()
}

async function updateStatus(formData: FormData) {
  'use server'
  await requireAdmin()
  const id = String(formData.get('id'))
  const status = String(formData.get('status')) as ConsultationStatus

  if (!(status in STATUS_LABEL)) return

  // 결과를 반드시 받는다. 안 받으면 실패했을 때 화면이 성공과 똑같이 보여서
  // 원인을 찾는 데만 한참 걸린다 (실제로 겪었다).
  const { error } = await supabaseServer().from('consultations').update({ status }).eq('id', id)
  if (error) {
    console.error('상태 변경 실패:', id, status, error.message)
    return
  }

  revalidatePath('/admin')
}

/**
 * 문의 한 줄을 지운다. 지운 것은 되돌릴 수 없어서 버튼이 먼저 한 번 묻는다 (app/admin/DeleteButton.tsx).
 * 지우기 권한은 inquiries 표 하나에만 있다 (supabase/migrations/20270102120000_inquiry_delete_grant.sql).
 */
async function deleteInquiry(formData: FormData) {
  'use server'
  await requireAdmin()
  const id = formData.get('id')
  if (typeof id !== 'string' || !id) return

  // 결과를 반드시 받는다. 안 받으면 실패했을 때 지워진 줄 알고 화면을 닫게 된다 (updateStatus 와 같은 이유).
  const { error } = await supabaseServer().from('inquiries').delete().eq('id', id)
  if (error) {
    console.error('문의 삭제 실패:', id, error.message)
    return
  }

  revalidatePath('/admin')
}

/**
 * 유료 전체 일정을 만든다. 만드는 일은 lib/full-plan.ts 의 makeFullPlan 이 한다 (결제 뒤 자동 생성과 같은 함수).
 *
 * **결제를 확인한 뒤 우리가 직접 누른다.** 손님이 보는 화면에는 이 버튼이 없다 —
 * 공개된 곳에 두면 아무나 눌러서 AI 요금이 그대로 나간다.
 * 못 만들었으면 저장하지 않고 이유를 화면에 띄운다. 저장하는 순간 '손님에게 보낼 링크'가 생기기 때문이다.
 */
async function generateFullPlan(formData: FormData) {
  'use server'
  await requireAdmin()
  const planId = String(formData.get('planId'))
  const problems = await makeFullPlan(supabaseServer(), planId)
  if (problems.length > 0) redirect(failedHref(planId, problems))
  revalidatePath('/admin')
}

/** 결제된 주문의 일정을 만든다. 시험 결제는 배포된 곳에서 저절로 만들지 않으므로 여기서 누른다 (lib/checkout-env.ts) */
async function generateOrderPlan(formData: FormData) {
  'use server'
  await requireAdmin()
  const db = supabaseServer()
  const orderId = String(formData.get('orderId'))
  const claimed = await claimGeneration(db, orderId, 'retry')
  const problems = claimed ? await runGeneration(db, claimed) : ['이미 만드는 중이거나 만들 수 없는 주문입니다']
  if (problems.length > 0) redirect(failedHref(orderId, problems))
  revalidatePath('/admin')
}

/** 이유를 주소에 실어 그 신청(주문) 옆에 보여 준다 */
function failedHref(id: string, problems: string[]) {
  return `/admin?failed=${encodeURIComponent(id)}&why=${encodeURIComponent(problems.slice(0, 3).join(' · '))}`
}

/**
 * **시험용** — 손님 신청 없이 초안 번호만으로 유료 일정을 만든다 (써니 2026-12-01: 유료 일정을 한 번도 못 봤다).
 * 유료 주문이 닫혀 있어(lib/orders.ts) 상담 신청 칸이 생기지 않으니, 위 목록에는 누를 버튼이 없다.
 * 만드는 방식은 손님 신청 때와 똑같다(generateFullPlan) — 다 되면 결과 화면으로 바로 간다.
 * 관리자 비밀번호 뒤에만 있다. 누를 때마다 AI 요금이 나간다.
 */
async function generateTestPlan(formData: FormData) {
  'use server'
  await requireAdmin()
  // 번호만 넣어도, 초안 주소를 통째로 붙여 넣어도 된다 — 안에서 번호만 꺼낸다
  const planId = String(formData.get('planId') ?? '').match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0]
  if (!planId) redirect(`/admin?failed=test&why=${encodeURIComponent('초안 번호를 찾지 못했습니다 — 초안 주소를 그대로 붙여 넣어 보세요')}`)
  const form = new FormData()
  form.set('planId', planId)
  try {
    await generateFullPlan(form)
  } catch (e) {
    unstable_rethrow(e) // 검사에 걸렸을 때의 redirect 는 그대로 보낸다
    // AI 가 시간 안에 못 끝냈거나 오류를 냈다 — 빈 오류 화면 대신 이유를 이 칸 아래에 띄운다
    const err = e as { name?: string; status?: number; message?: string }
    const why = err.name === 'TimeoutError' || err.name === 'AbortError'
      ? 'AI 가 시간 안에 끝내지 못했습니다 — 한 번 더 눌러 보세요'
      : `AI 오류 ${err.status ?? ''} ${String(err.message ?? e).slice(0, 120)}`
    console.error('시험용 유료 일정 실패:', planId, e)
    redirect(`/admin?failed=test&why=${encodeURIComponent(why)}`)
  }
  // 검사에 걸리면 generateFullPlan 이 /admin?failed= 로 보낸다. 여기까지 왔으면 저장됐다
  redirect(fullPlanHref(planId, (await ensureAccessKey(supabaseServer(), planId)) ?? '', 'ko'))
}

/**
 * 색·글꼴만 새 디자인(/mohallae)처럼 — 흰 바탕, 남색 글자, Figtree (써니 2026-12-05 "관리자는 색·글꼴만").
 * 구성은 그대로다. 색 이름(--m-ink …)은 mohallae.module.css 의 .page 에서 물려받는다.
 * 예전엔 dark: 이름표가 있어서 기기가 다크 모드면 버튼이 검게 바뀌었다 — 흰 바탕 하나로만 그리므로 뺐다.
 */
const figtree = Figtree({ subsets: ['latin'], variable: '--font-figtree', display: 'swap' })
const card = 'rounded-[16px] bg-white p-5 shadow-[var(--m-shadow)]'
const muted = 'text-[var(--m-ink-3)]'
const link = 'text-[var(--m-ink)] underline underline-offset-4 decoration-[color-mix(in_srgb,currentColor_40%,transparent)] hover:decoration-current'

function when(at: string | number) {
  // Vercel 서버의 시계는 UTC 다. 적어 주지 않으면 9시간 이르게 보인다
  return new Date(at).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Seoul' })
}

/** 결제됐는데 일정이 없는 주문의 사정: 시도 횟수 · 마지막 실패 이유 · 다음 시도 시각 */
function UnfinishedNote({ order }: { order: Order }) {
  const { state, nextAt, due, cutOff } = unfinished(order)
  const auto = canAutoGenerate(order)
  const next =
    state === 'running' ? '지금 만드는 중'
    : !auto ? '없음 (시험 결제는 저절로 만들지 않습니다)'
    : due ? '곧 (5분 안)'
    : nextAt === null ? `없음 (결제 뒤 ${AUTO_RETRY_HOURS}시간까지만 저절로 만듭니다)`
    : when(nextAt)
  return (
    <>
      {state === 'refund-due' && (
        <p className="mt-3 text-sm font-semibold text-[var(--m-red)]">
          {order.is_test ? `${AUTO_RETRY_HOURS}시간이 지났습니다. 시험 결제라 돌려줄 돈은 없습니다.` : (
            <>
              환불해 주세요 — 결제하고 {AUTO_RETRY_HOURS}시간이 지나도록 일정을 만들지 못했습니다. 손님의 요청이 없어도 결제한 날부터 3영업일 안에 돌려드려야 합니다.{' '}
              <a href="https://app.tosspayments.com" className="underline underline-offset-4">토스 상점관리자</a>에서 결제를 취소하면 몇 분 뒤 여기에 ‘환불됨’으로 바뀝니다.
            </>
          )}
        </p>
      )}
      <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
        <dt className={muted}>시도 횟수</dt>
        <dd>{order.generation_attempts}번</dd>
        <dt className={muted}>마지막 실패 이유</dt>
        <dd className="break-words">{cutOff ? '만들다가 서버가 끊겼습니다' : (order.generation_error ?? '—')}</dd>
        <dt className={muted}>다음 시도</dt>
        <dd>{next}</dd>
      </dl>
    </>
  )
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  await requireAdmin()
  const db = supabaseServer()

  // 전체 일정을 만들다 검사에 걸린 신청 (generateFullPlan 이 주소에 실어 보낸다)
  const query = await searchParams
  const failedPlan = typeof query.failed === 'string' ? query.failed : null
  const failedWhy = typeof query.why === 'string' ? query.why : ''

  const [consultations, inquiries, orders, unmade] = await Promise.all([
    db
      .from('consultations')
      .select('id, created_at, name, email, messenger, message, status, plan_id')
      .order('created_at', { ascending: false }),
    db.from('inquiries').select('id, created_at, email, message').order('created_at', { ascending: false }),
    db.from('orders').select('*').order('created_at', { ascending: false }).limit(100),
    // 아래 목록은 최근 100개뿐이라, 일정이 안 나온 주문은 따로 읽는다
    db.from('orders').select('*').eq('status', 'paid').neq('generation', 'done').order('paid_at'),
  ])

  // 어떤 초안이 이미 유료 일정까지 만들어졌는지. 버튼을 두 번 눌러 요금이 두 번 나가는 걸 막는다.
  // 열쇠도 같이 가져온다 — 링크에 붙이지 않으면 우리도 못 연다.
  const ready = await db.from('plans').select('id, full_access_key').not('full_itinerary', 'is', null)
  // 열쇠 칸이 아직 DB 에 없으면(마이그레이션 적용 전) 번호만이라도 읽는다. 이미 만든 일정에 버튼이 다시 뜨지 않게
  const readyRows: { id: string; full_access_key?: string | null }[] =
    ready.data ?? (await db.from('plans').select('id').not('full_itinerary', 'is', null)).data ?? []
  // 열쇠가 생기기 전에 만든 일정은 열쇠가 비어 있다. 여기서 채워야 링크가 열린다
  if (ready.data) await Promise.all(readyRows.filter((p) => !p.full_access_key).map(async (p) => { p.full_access_key = await ensureAccessKey(db, p.id) }))
  const fullPlanLink = new Map(readyRows.map((p) => [p.id, fullPlanHref(p.id, p.full_access_key ?? '', 'ko')]))
  // 일정이 있는데 '만듦'만 못 적은 주문은 뺀다
  const unmadeRows = ((unmade.data ?? []) as Order[]).filter((o) => !fullPlanLink.has(o.plan_id ?? ''))
  const orderRows = ((orders.data ?? []) as Order[]).filter((o) => !unmadeRows.some((u) => u.id === o.id))
  // 시험용 칸에서 만들다 실패한 경우 — 신청 목록에 없는 초안이면 시험용 칸 아래에 이유를 띄운다
  const testFailed = failedPlan !== null && !consultations.data?.some((c) => c.plan_id === failedPlan) && ![...unmadeRows, ...orderRows].some((o) => o.id === failedPlan)

  const orderCard = (o: Order) => (
    <li key={o.id} className={card}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <strong>{ORDER_LABEL[o.status]}</strong>
        {o.is_test && <span className="rounded-full bg-[var(--m-band)] px-2.5 py-0.5 text-xs font-semibold">시험 결제</span>}
        <a href={`mailto:${o.email}`} className={`break-all ${link}`}>
          {o.email}
        </a>
        <span>₩{o.amount.toLocaleString('ko-KR')}</span>
        <span className={`ml-auto text-sm ${muted}`}>{when(o.created_at)}</span>
      </div>
      <p className={`mt-2 text-sm ${muted}`}>
        결제 {o.paid_at ? when(o.paid_at) : '—'} · 처음 연 시각 {o.opened_at ? when(o.opened_at) : '—'}
        {o.status === 'paid' && ` · ${GENERATION_LABEL[o.generation]}`}
      </p>
      {unmadeRows.includes(o) && <UnfinishedNote order={o} />}
      <p className={`mt-1 break-all text-xs ${muted}`}>주문 번호 {o.id}</p>

      {o.plan_id && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <a href={`/mohallae/plan/${o.plan_id}`} className={`text-sm ${link}`}>
            이 손님이 본 초안
          </a>
          {fullPlanLink.has(o.plan_id) ? (
            <a href={fullPlanLink.get(o.plan_id)} className={`text-sm font-semibold ${link}`}>
              전체 일정 (손님이 보는 화면)
            </a>
          ) : (
            o.status === 'paid' && (
              <form action={generateOrderPlan}>
                <input type="hidden" name="orderId" value={o.id} />
                <PendingButton label={o.generation_attempts > 0 ? '지금 다시 만들기' : '지금 만들기'} pendingLabel="만드는 중… 1~3분, 창을 닫지 마세요" />
              </form>
            )
          )}
        </div>
      )}
      {o.id === failedPlan && (
        <p role="alert" className="mt-3 text-sm text-[var(--m-red)]">
          못 만들었습니다: {failedWhy}
        </p>
      )}
    </li>
  )

  return (
    <div className={`${base.page} ${figtree.variable} flex-1`}>
    <main className="mx-auto max-w-5xl px-6 py-10">
      <h1 className="text-[32px] font-extrabold tracking-[-0.02em]">관리자</h1>

      <section className="mt-8">
        <h2 className="text-lg font-bold">
          결제했는데 일정이 안 나온 주문 <span className={muted}>({unmadeRows.length})</span>
        </h2>
        {!process.env.CRON_SECRET && (
          <p role="alert" className="mt-2 text-sm text-[var(--m-red)]">
            Vercel 에 CRON_SECRET 값이 없어서 저절로 다시 만들지 않습니다. 값을 넣고 다시 배포해 주세요.
          </p>
        )}
        {unmade.error ? (
          <p className="mt-2 text-sm text-[var(--m-red)]">불러오지 못했습니다: {unmade.error.message}</p>
        ) : unmadeRows.length === 0 ? (
          <p className={`mt-2 ${muted}`}>없습니다. 결제된 주문은 모두 일정이 있습니다.</p>
        ) : (
          <ul className="mt-3 space-y-3">{unmadeRows.map(orderCard)}</ul>
        )}
      </section>

      <section className="mt-8 rounded-[16px] border border-dashed border-[#d5d9e1] bg-[var(--m-band)] p-5">
        <h2 className="text-lg font-semibold">시험용 유료 일정 만들기</h2>
        <p className={`mt-1 text-sm ${muted}`}>
          손님 신청 없이 초안으로 바로 만든다 — 초안 주소를 통째로 붙여 넣어도 된다. 누를 때마다 AI 요금이 나가고, 1~3분 걸린다.
          칸이 비어 있으면 눌러도 넘어가지 않는다.
        </p>
        {testFailed && <p className="mt-2 text-sm text-[var(--m-red)]">못 만들었다: {failedWhy}</p>}
        <form action={generateTestPlan} className="mt-3 flex flex-wrap gap-2">
          {/* 예시 번호를 흐린 글씨로 넣어 뒀더니 이미 채워진 줄 알고 눌렀다 (써니 2026-12-04) — 예시는 글로만 */}
          <input name="planId" required placeholder="여기에 초안 번호나 초안 주소를 붙여 넣으세요" className="min-w-0 flex-1 rounded-full border border-[#d5d9e1] bg-white px-4 py-1.5 text-sm focus:border-[var(--m-ink)] focus:outline-none" />
          <PendingButton label="만들기" pendingLabel="만드는 중… 1~3분, 창을 닫지 마세요" />
        </form>
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-bold">
          주문 <span className={muted}>({orderRows.length})</span>
        </h2>

        {orders.error && (
          <p className="mt-2 text-sm text-[var(--m-red)]">불러오지 못했습니다 (주문 표가 아직 DB 에 없을 수 있습니다): {orders.error.message}</p>
        )}
        {!orders.error && orderRows.length === 0 && <p className={`mt-2 ${muted}`}>아직 주문이 없습니다.</p>}

        <ul className="mt-3 space-y-3">
          {orderRows.map(orderCard)}
        </ul>
      </section>

      <section className="mt-12">
        <h2 className="text-lg font-bold">
          상담 신청 <span className={muted}>({consultations.data?.length ?? 0})</span>
        </h2>

        {consultations.error && <p className="mt-2 text-[var(--m-red)]">불러오지 못했습니다: {consultations.error.message}</p>}

        {consultations.data?.length === 0 && <p className={`mt-2 ${muted}`}>아직 신청이 없습니다.</p>}

        <ul className="mt-3 space-y-3">
          {consultations.data?.map((c) => (
            <li key={c.id} className={card}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <strong>{c.name}</strong>
                <a href={`mailto:${c.email}`} className={link}>
                  {c.email}
                </a>
                {c.messenger && <span className={muted}>{c.messenger}</span>}
                <span className={`ml-auto text-sm ${muted}`}>{when(c.created_at)}</span>
              </div>

              {c.message && <p className="mt-2 whitespace-pre-wrap text-sm">{c.message}</p>}

              <div className="mt-3 flex flex-wrap items-center gap-3">
                {c.plan_id && (
                  <a href={`/mohallae/plan/${c.plan_id}`} className={`text-sm ${link}`}>
                    이 손님이 본 초안
                  </a>
                )}

                {c.plan_id && (fullPlanLink.has(c.plan_id) ? (
                  <a href={fullPlanLink.get(c.plan_id)} className={`text-sm font-semibold ${link}`}>
                    전체 일정 보기 (손님에게 보낼 링크)
                  </a>
                ) : (
                  <form action={generateFullPlan}>
                    <input type="hidden" name="planId" value={c.plan_id} />
                    {/* 결제를 확인한 뒤에 누른다. 누르면 AI 요금이 나간다 */}
                    <PendingButton label="전체 일정 만들기" pendingLabel="만드는 중… 1~3분, 창을 닫지 마세요" />
                  </form>
                ))}

                <form action={updateStatus} className="ml-auto flex items-center gap-2">
                  <input type="hidden" name="id" value={c.id} />
                  {/*
                    key: 상태가 바뀌면 이 칸을 새로 그린다.
                      값을 리액트가 쥐고 있지 않아서(uncontrolled), 다시 그려도 브라우저가
                      잡고 있던 옛 값이 그대로 남는다. key 가 바뀌면 새 칸이 되어 새 값이 보인다.
                    autoComplete="off": 새로고침할 때 브라우저가 이전에 고른 값을 되살리는 걸 막는다.
                      이것 때문에 강력 새로고침(⌘⇧R)을 해야만 제대로 보였다.
                  */}
                  <select
                    key={c.status}
                    name="status"
                    defaultValue={c.status}
                    autoComplete="off"
                    className="rounded-full border border-[#d5d9e1] bg-white px-3 py-1.5 text-sm"
                  >
                    {Object.entries(STATUS_LABEL).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className="rounded-full bg-[var(--m-ink)] px-4 py-1.5 text-sm font-medium text-white hover:bg-[#262d45]">
                    변경
                  </button>
                </form>
              </div>

              {c.plan_id && c.plan_id === failedPlan && !fullPlanLink.has(c.plan_id) && (
                <p role="alert" className="mt-3 text-sm text-[var(--m-red)]">
                  전체 일정을 저장하지 않았습니다 — 손님에게 보낼 링크도 만들지 않았습니다.
                  <br />
                  이유: {failedWhy}. 버튼을 다시 눌러 보세요.
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-12">
        <h2 className="text-lg font-bold">
          문의 <span className={muted}>({inquiries.data?.length ?? 0})</span>
        </h2>

        {inquiries.data?.length === 0 && <p className={`mt-2 ${muted}`}>아직 문의가 없습니다.</p>}

        <ul className="mt-3 space-y-3">
          {inquiries.data?.map((q) => (
            <li key={q.id} className={card}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <a href={`mailto:${q.email}`} className={`break-all ${link}`}>
                  {q.email}
                </a>
                <span className={`ml-auto text-sm ${muted}`}>{when(q.created_at)}</span>
                <form action={deleteInquiry}>
                  <input type="hidden" name="id" value={q.id} />
                  <DeleteButton />
                </form>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm">{q.message}</p>
            </li>
          ))}
        </ul>
      </section>
    </main>
    </div>
  )
}
