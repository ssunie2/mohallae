import { randomBytes, timingSafeEqual } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { AiError, generateJson, isAccountProblem } from './ai.ts'
import { checkFullPlan } from './check-full-plan.ts'
import { fixCosts } from './money.ts'
import { buildFullPlanPrompt, fullItinerarySchema } from './prompt.ts'
import type { FullItinerary, Plan } from './types.ts'

/** AI 를 부르는 함수. 테스트에서 가짜로 바꿔 끼운다 */
export type Generate = typeof generateJson

/**
 * 주소에 실린 열쇠가 맞는지 본다.
 *
 * **길이가 다르면 `timingSafeEqual` 이 예외를 던지므로** 먼저 막는다.
 * 굳이 시간이 일정한 비교를 쓰는 이유 — 값이 비밀이기 때문이다.
 */
export function keyMatches(stored: string | null | undefined, given: string | null | undefined): boolean {
  if (!stored || !given) return false
  const a = Buffer.from(stored)
  const b = Buffer.from(given)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

/**
 * 일정의 열쇠를 돌려준다. 없으면 만든다.
 * 이미 손님에게 나간 열쇠를 바꾸면 링크가 죽으므로 **비어 있을 때만** 채운다.
 */
export async function ensureAccessKey(db: SupabaseClient, planId: string): Promise<string | null> {
  const { error } = await db
    .from('plans')
    .update({ full_access_key: randomBytes(24).toString('base64url') })
    .eq('id', planId)
    .is('full_access_key', null)
  if (error) console.error('열쇠 저장 실패:', planId, error.message)
  const { data } = await db.from('plans').select('full_access_key').eq('id', planId).maybeSingle()
  return (data?.full_access_key as string | null | undefined) ?? null
}

/**
 * 유료 전체 일정을 만들어 저장한다. 관리자 화면과 결제 뒤 자동 생성이 같이 쓴다.
 *
 * 손님이 본 **무료 초안을 같이 넘겨서**, 유료 일정이 그 초안의 자세한 버전이 되게 한다 (써니 요청 2026-10-11).
 * 만든 뒤 약속(날 수, 모든 정거장의 팁, 초안의 장소)을 지켰는지 확인하고, 못 지켰으면 **저장하지 않는다**.
 * 다음 회사로 다시 만드는 일은 generateJson 이 시간 안에서 한다. 여기서 또 되풀이하면 시간이 두 배가 된다.
 * 그래도 검사에 걸리면 이유를 돌려주고(빈 목록이면 성공), AI 를 부르지 못했으면 오류를 던진다.
 *
 * budgetMs — 서버 함수는 300초에 끊긴다(maxDuration). 끊기면 이유가 안 남으므로 그 전에 스스로 멈춘다.
 */
export async function makeFullPlan(
  db: SupabaseClient,
  planId: string,
  { budgetMs = 270_000, generate = generateJson }: { budgetMs?: number; generate?: Generate } = {},
): Promise<string[]> {
  const { data, error } = await db.from('plans').select('*').eq('id', planId).maybeSingle()
  if (error || !data) return ['초안을 찾지 못했습니다']

  // 열쇠가 먼저다. 문서만 있고 열쇠가 없으면 우리도 못 열고, 저장할 수 없는 상태면 AI 요금을 쓰기 전에 멈춘다
  if (!(await ensureAccessKey(db, planId))) return ['열쇠를 저장하지 못했습니다']

  const plan = data as Plan
  const draft = plan.itinerary // 만들다 실패한 초안이면 null — 그때는 예전처럼 폼 값만으로 만든다
  const dayCount = plan.duration_days
  const prompt = buildFullPlanPrompt(
    {
      destinations: plan.destinations,
      startDate: plan.start_date,
      durationDays: plan.duration_days,
      travelers: plan.travelers,
      budgetRange: plan.budget_range ?? undefined,
      budgetPerPerson: plan.budget_per_person ?? undefined,
      budgetCurrency: plan.budget_currency,
      styles: plan.styles,
      audience: plan.audience ?? undefined,
      pace: plan.pace ?? undefined,
      visitedBefore: plan.visited_before ?? undefined,
      transport: plan.transport ?? undefined,
      stayArea: plan.stay_area ?? undefined,
      dayRhythm: plan.day_rhythm ?? undefined,
      occasion: plan.occasion ?? undefined,
      avoid: plan.avoid ?? undefined,
      dietary: plan.dietary ?? undefined,
      language: plan.language,
    },
    draft,
  )

  let full: FullItinerary
  try {
    full = await generate<FullItinerary>(prompt, fullItinerarySchema(dayCount), {
      budgetMs,
      fix: fixCosts,
      check: (made) => checkFullPlan(made, dayCount, draft),
    })
  } catch (e) {
    const { problems } = e as AiError
    if (!problems) throw e // 402 같은 번호는 부르는 쪽이 읽는다 (lib/checkout.ts)
    console.warn('유료 일정 검사에 걸림:', planId, `${problems.length}건`)
    return problems
  }
  const { error: saveError } = await db.from('plans').update({ full_itinerary: full }).eq('id', planId)
  if (!saveError) return []
  console.error('유료 일정 저장 실패:', planId, saveError.message)
  return ['만들었지만 저장하지 못했습니다']
}

/** makeFullPlan 이 던진 오류를 관리자가 읽을 말로 바꾼다 */
export function failureReason(e: unknown): string {
  const { name, status, message } = e as { name?: string; status?: number; message?: string }
  if (name === 'TimeoutError' || name === 'AbortError') return 'AI 가 시간 안에 끝내지 못했습니다'
  if (isAccountProblem(status)) return `AI 계정 문제 ${status} — 충전이나 키를 확인해 주세요`
  // AiError 의 message 에는 손님이 쓴 내용이 없다 (lib/ai.ts)
  if (e instanceof AiError) return `AI 가 일정을 만들지 못했습니다 — 마지막 이유: ${message}`
  return `AI 오류 ${status ?? ''}`.trim()
}
