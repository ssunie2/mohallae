/**
 * 토스페이먼츠 서버 API 두 가지 — 결제 승인과 결제 조회.
 * 문서: https://docs.tosspayments.com/reference (결제 승인, orderId 로 결제 조회)
 *
 * 비밀 키와 paymentKey 는 로그에 남기지 않는다.
 */
const API = 'https://api.tosspayments.com/v1/payments'

export type TossPayment = {
  paymentKey: string
  orderId: string
  /** READY · IN_PROGRESS · DONE · CANCELED · PARTIAL_CANCELED · ABORTED · EXPIRED … */
  status: string
  totalAmount: number
  currency: string
  approvedAt: string | null
}

/** http 0 = 응답을 못 받았다 (끊김, 시간 초과). 결제가 됐는지 안 됐는지 **모른다**는 뜻이다 */
export type TossResult = { ok: true; payment: TossPayment } | { ok: false; http: number; code: string }

async function call(url: string, init: RequestInit, timeoutMs: number): Promise<TossResult> {
  // 비밀 키 뒤에 콜론을 붙여 base64 로 바꾼다. 비밀번호가 없다는 표시다 (토스 문서 '시크릿 키로 인증하기')
  const auth = `Basic ${Buffer.from(`${process.env.TOSS_SECRET_KEY}:`).toString('base64')}`
  try {
    const res = await fetch(url, {
      ...init,
      headers: { ...init.headers, Authorization: auth },
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    })
    const body = await res.json()
    if (res.ok) return { ok: true, payment: body as TossPayment }
    return { ok: false, http: res.status, code: String(body?.code ?? 'UNKNOWN') }
  } catch {
    return { ok: false, http: 0, code: 'NO_RESPONSE' }
  }
}

/** 승인 — 이 요청이 성공하면 카드에서 돈이 나간다. 같은 주문은 늘 같은 멱등키라 두 번 보내도 한 번만 처리된다 */
export function confirmPayment(order: { id: string; amount: number }, paymentKey: string) {
  return call(
    `${API}/confirm`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': `confirm-${order.id}` },
      body: JSON.stringify({ paymentKey, orderId: order.id, amount: order.amount }),
    },
    15_000,
  )
}

export function findPayment(orderId: string) {
  return call(`${API}/orders/${encodeURIComponent(orderId)}`, { method: 'GET' }, 8_000)
}
