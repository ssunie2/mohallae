import { PAID_ORDERS_OPEN } from './orders.ts'

/**
 * 지금 이 서버가 결제를 받아도 되는지. **열고 닫는 판단은 전부 여기서만 한다.**
 *
 * | 어디 | 열리는 때 |
 * |---|---|
 * | 실제 사이트 (VERCEL_ENV=production), 테스트 키 | 늘 열린다. 토스 카드사 심사를 받는 동안의 시험 결제다 (오너 2026-12-29) |
 * | 실제 사이트, 진짜 키 | PAID_ORDERS_OPEN 이 true 일 때 |
 * | 미리보기 · 로컬 개발 | 테스트 키일 때만. 진짜 키를 잘못 넣어도 진짜 돈이 나가지 않게 닫는다 |
 * | 그 밖 (VERCEL_ENV 를 모름) | 닫힘 |
 *
 * 키가 없거나 두 키의 종류(test/live)가 다르면 오류를 내지 않고 닫는다.
 */
type Env = Record<string, string | undefined>

const isLocal = (env: Env) => env.NODE_ENV === 'development' && (!env.VERCEL_ENV || env.VERCEL_ENV === 'development')

/** 비밀 키가 test_ 로 시작하면 시험 결제다 */
export const isTestMode = (env: Env = process.env) => (env.TOSS_SECRET_KEY ?? '').startsWith('test_')

export function checkoutOpen(env: Env = process.env, ordersOpen: boolean = PAID_ORDERS_OPEN): boolean {
  const secret = env.TOSS_SECRET_KEY ?? ''
  const client = env.TOSS_CLIENT_KEY ?? ''
  const sameKind = (['test_', 'live_'] as const).some((kind) => secret.startsWith(kind) && client.startsWith(kind))
  if (!sameKind) return false
  if (env.VERCEL_ENV === 'production') return isTestMode(env) || ordersOpen
  return isTestMode(env) && (env.VERCEL_ENV === 'preview' || isLocal(env))
}

/** 시험 결제가 열려 있는지. 첫 화면은 이때 '준비 중' 대신 '심사 중'이라고 말한다 */
export const testCheckoutOpen = (env: Env = process.env) => isTestMode(env) && checkoutOpen(env)

/**
 * 결제가 끝난 주문의 일정을 저절로 만들어도 되는지.
 * 배포된 곳의 시험 결제는 안 된다 — 주소가 공개되어 있고 진짜 AI 를 쓰므로,
 * 누구나 공짜로 유료 일정을 받게 된다. 이때는 관리자가 /admin 에서 누른다.
 */
export const canAutoGenerate = (order: { is_test: boolean }, env: Env = process.env) => !order.is_test || isLocal(env)
