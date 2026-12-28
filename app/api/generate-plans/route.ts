import { retryUnfinished } from '@/lib/checkout'
import { cronAllowed } from '@/lib/keepalive'
import { supabaseServer } from '@/lib/supabase-server'

// 결제했는데 일정이 없는 주문을 이어서 만든다 — Vercel 이 5분마다 부른다 (vercel.json 의 crons, 실제 사이트에서만).
// 부를 때마다 AI 요금이 나갈 수 있으므로 CRON_SECRET 이 맞을 때만 받는다. 비어 있으면 아무도 못 부른다.
export const maxDuration = 300 // 승인 확인에 쓰는 시간을 빼고 AI 에 240초를 준다 (retryUnfinished)

export async function GET(req: Request) {
  if (!cronAllowed(req.headers.get('authorization'), process.env.CRON_SECRET)) {
    if (!process.env.CRON_SECRET) console.error('[generate-plans] CRON_SECRET 이 없어 일정을 다시 만들지 않는다')
    return new Response('Unauthorized', { status: 401 })
  }
  try {
    return Response.json(await retryUnfinished(supabaseServer()))
  } catch (e) {
    // 자세한 오류는 Vercel 로그에만 남긴다. 다음 차례(5분 뒤)에 다시 해 본다
    console.error('[generate-plans] 실패:', (e as Error).message)
    return Response.json({ ok: false }, { status: 500 })
  }
}
