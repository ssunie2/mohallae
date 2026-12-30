/**
 * AI 를 부르는 한 곳. 모든 호출이 Vercel AI Gateway(여러 AI 회사를 한 주소로 부르는 중계소)를 거친다.
 *
 * 한 회사가 막혀도 일정이 나오게, 서로 다른 세 회사의 모델을 차례로 부른다. 2026-12-27 에 재 보니
 * 한 모델이 20분 동안 11번 모두 실패했고, 그중 6번은 오류도 없이 답이 멈춰 있었다.
 * Gateway 는 오류가 나면 다른 서버로 넘겨 주지만 답 없이 멈춘 것까지 넘겨 준다는 말은 문서에 없다. 그래서 시간은 여기서 잰다.
 *
 * 문서: https://vercel.com/docs/ai-gateway
 */
const URL = 'https://ai-gateway.vercel.sh/v1/chat/completions'

/**
 * 모델 순서와 시간. **실제 키로 재기 전의 임시 값이다.**
 * 무료용 가벼운 모델은 유료에 넣지 않는다.
 * firstMs — 이 시간 안에 첫 응답이 없으면 멈춘 것으로 보고 다음 회사로 넘어간다
 */
export const TIERS = {
  free: {
    models: ['google/gemini-3.5-flash-lite', 'anthropic/claude-haiku-5.5', 'openai/gpt-6-luna'],
    firstMs: 15_000,
    effort: 'low',
    maxTokens: 20_000,
  },
  paid: {
    models: ['google/gemini-3.8-flash', 'openai/gpt-6.2-sol', 'anthropic/claude-sonnet-5.6'],
    firstMs: 45_000,
    effort: 'medium',
    maxTokens: 60_000,
  },
}

export const RETRY = {
  /** 세 회사가 모두 실패한 뒤 처음부터 다시 부르기 전에 쉬는 시간. 한 바퀴 돌 때마다 두 배(최대 15초) */
  pauseMs: 2_000,
  /** 이보다 적게 남았으면 시작해 봐야 못 끝낸다 */
  minLeftMs: 3_000,
}

/**
 * 손님이 할랄·알레르기 같은 민감한 내용을 적으므로 모든 호출에 붙인다.
 * 여기 적은 회사와 나라는 개인정보 처리방침과 같아야 한다 — 바꾸면 app/privacy, app/mohallae/privacy 도 같이 고친다.
 */
const GATEWAY = {
  only: ['vertex', 'openai', 'anthropic'],
  zeroDataRetention: true,
  disallowPromptTraining: true,
  inferenceRegion: { scope: 'zone', geoRegion: 'us' },
}

export type GenerateOptions<T = unknown> = {
  /** 무료 초안이면 'free'. 모델 목록과 키가 달라진다. 안 적으면 유료다 */
  tier?: keyof typeof TIERS
  /** 이 시간(ms) 안에 끝낸다. 라우트의 maxDuration 보다 짧게 줘야 Vercel 이 끊기 전에 손님에게 답할 수 있다 */
  budgetMs?: number
  /** 검사하기 전에 코드로 바로잡을 것 (금액 합계 등) */
  fix?: (value: T) => T
  /** 내용 검사. 문제를 문장으로 돌려주면 이 답을 버리고 다음 회사로 넘어간다 */
  check?: (value: T) => string[]
}

/** message 는 서버 기록에 남으므로 손님이 쓴 내용이나 AI 의 글을 넣지 않는다 */
export class AiError extends Error {
  /** HTTP 상태. 응답을 받지 못했으면 없다. 시간 초과면 name 이 TimeoutError 다. 결제 뒤 다시 만들기(PR #107)가 둘을 읽는다 */
  status?: number
  /** 내용 검사에 걸린 이유. 장소 이름이 들어 있으므로 기록에 남기지 않는다 */
  problems?: string[]
}

const fail = (message: string, extra: { status?: number; problems?: string[]; name?: string } = {}) =>
  Object.assign(new AiError(message), extra)

/** 401 키, 402 잔액·한도, 403 권한 — 다른 모델을 불러도 똑같이 막힌다 */
export const isAccountProblem = (status?: number) => status === 401 || status === 402 || status === 403

/** 지시문과 형식을 주면 그 모양의 JSON 을 받아온다 */
export async function generateJson<T>(prompt: string, schema: object, opts: GenerateOptions<T> = {}): Promise<T> {
  const tier = opts.tier ?? 'paid'
  const { models } = TIERS[tier]
  // 키를 나눠 두면 누가 무료 초안을 마구 만들어 한도를 다 써도 유료는 계속 돈다
  const key = (tier === 'free' && process.env.AI_GATEWAY_FREE_KEY) || process.env.AI_GATEWAY_API_KEY
  if (!key) {
    console.error('AI Gateway 충전·한도·키 확인 — 키가 비어 있음')
    throw fail('AI Gateway 키가 비어 있음', { status: 401 })
  }

  const deadline = Date.now() + (opts.budgetMs ?? 280_000)
  let lastError = fail('시간이 모자라 부르지 못함', { name: 'TimeoutError' })

  for (let i = 0; ; i++) {
    const turn = i % models.length
    if (i > 0 && turn === 0) {
      const pause = Math.min(RETRY.pauseMs * 2 ** (i / models.length - 1), 15_000)
      await new Promise((r) => setTimeout(r, Math.min(pause, Math.max(0, deadline - Date.now()))))
    }
    const left = deadline - Date.now()
    if (left < RETRY.minLeftMs) throw lastError
    // 뒤에 남은 회사가 있으면 남은 시간의 절반만 쓴다. 느린 한 곳이 시간을 다 쓰지 못하게
    const limitMs = turn < models.length - 1 ? left / 2 : left

    const model = models[turn]
    const started = Date.now()
    try {
      const raw = await callOnce(model, prompt, schema, TIERS[tier], key, limitMs)
      const value = opts.fix ? opts.fix(raw as T) : (raw as T)
      const problems = opts.check?.(value) ?? []
      if (problems.length) throw fail(`내용 검사 탈락 ${problems.length}건`, { problems })
      console.log(`AI ${model} 성공 ${Date.now() - started}ms`)
      return value
    } catch (e) {
      lastError = e instanceof AiError ? e : unexpected(e)
      console.warn(`AI ${model} 실패 ${lastError.message} ${Date.now() - started}ms`)
      if (isAccountProblem(lastError.status)) {
        console.error(`AI Gateway 충전·한도·키 확인 — ${lastError.message}`)
        throw lastError
      }
    }
  }
}

/** fetch 가 끊기면 까닭이 cause 에 들어 있다. 없으면 우리 코드(fix·check)의 오류다 */
function unexpected(e: unknown): AiError {
  const { name, cause } = e as { name?: string; cause?: { code?: string } }
  return fail(cause ? `네트워크 오류 ${cause.code ?? ''}`.trim() : `예상 못한 오류 ${name}`)
}

type Chunk = {
  choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[]
  error?: unknown
  type?: string
  statusCode?: number
}

async function callOnce(
  model: string,
  prompt: string,
  schema: object,
  { firstMs, effort, maxTokens }: (typeof TIERS)[keyof typeof TIERS],
  key: string,
  limitMs: number,
): Promise<unknown> {
  const ctrl = new AbortController()
  const abort = (message: string) => () => ctrl.abort(fail(message, { name: 'TimeoutError' }))
  const total = setTimeout(abort('시간 초과'), limitMs)
  const first = setTimeout(abort('첫 응답 없음'), firstMs)

  try {
    const res = await fetch(URL, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        stream: true, // 첫 응답이 왔는지 알려면 나눠서 받아야 한다
        stream_options: { include_usage: true },
        max_tokens: maxTokens,
        reasoning: { effort },
        response_format: { type: 'json_schema', json_schema: { name: 'itinerary', strict: true, schema: forWire(schema) } },
        providerOptions: { gateway: GATEWAY },
      }),
    })
    if (!res.ok) throw gatewayError(res.status, parse(await res.text()) as Chunk | undefined)
    if (!res.body) throw fail('빈 답')

    let text = ''
    let finish: string | undefined
    const read = (line: string) => {
      // ':' 로 시작하는 줄은 연결만 살려 두는 신호(heartbeat)다. 첫 응답으로 치지 않는다
      if (!line.startsWith('data:')) return
      const data = line.slice(5).trim()
      if (!data || data === '[DONE]') return
      const chunk = parse(data) as Chunk | undefined
      if (!chunk) throw fail('응답을 읽지 못함')
      if (chunk.error) throw gatewayError(chunk.statusCode, chunk)
      clearTimeout(first)
      text += chunk.choices?.[0]?.delta?.content ?? ''
      finish = chunk.choices?.[0]?.finish_reason ?? finish
    }

    const decoder = new TextDecoder()
    let buffer = ''
    for await (const bytes of res.body as unknown as AsyncIterable<Uint8Array>) {
      const lines = (buffer + decoder.decode(bytes, { stream: true })).split('\n')
      buffer = lines.pop()!
      lines.forEach(read)
    }
    read(buffer)

    if (!text.trim()) throw fail('빈 답')
    if (finish !== 'stop') throw fail(`잘린 답 (${finish ?? '끝 표시 없음'})`)
    const value = parse(text)
    if (value === undefined) throw fail('JSON 이 아님')
    const wrong = mismatch(schema as Schema, value)
    if (wrong) throw fail(`JSON 형식이 다름 (${wrong})`)
    return value
  } finally {
    clearTimeout(total)
    clearTimeout(first)
    ctrl.abort() // 답을 읽다 그만둔 연결을 닫는다
  }
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/** 오류의 문장(message)에는 보낸 내용이 섞일 수 있어 상태와 종류만 꺼낸다 */
function gatewayError(status: number | undefined, body: Chunk | undefined): AiError {
  const inner = body?.error as { type?: unknown; code?: unknown; statusCode?: unknown } | string | undefined
  const nested = typeof inner === 'object' ? inner : undefined
  const code = status ?? [nested?.statusCode, nested?.code].map(Number).find((n) => n >= 400 && n < 600)
  const type = body?.type ?? nested?.type
  return fail(['오류', code, typeof type === 'string' && /^\w{1,60}$/.test(type) ? type : ''].filter(Boolean).join(' '), { status: code })
}

// ── 형식(스키마) ────────────────────────────────────────

type Schema = {
  type: string
  properties?: Record<string, Schema>
  required?: string[]
  items?: Schema
  minItems?: number
  maxItems?: number
}

/**
 * 보낼 때의 모양. 개수 제한(minItems·maxItems)을 받지 않는 회사가 있어 설명 글로 바꿔 보내고,
 * 정말 지켰는지는 받은 뒤 mismatch() 가 본다.
 */
function forWire({ minItems, maxItems, ...schema }: Partial<Schema>): object {
  const count = minItems === maxItems ? minItems && `Exactly ${minItems} items`
    : [minItems && `at least ${minItems} items`, maxItems && `at most ${maxItems} items`].filter(Boolean).join(', ')
  return {
    ...schema,
    ...(count ? { description: count } : {}),
    ...(schema.items ? { items: forWire(schema.items) } : {}),
    ...(schema.properties
      ? {
          properties: Object.fromEntries(Object.entries(schema.properties).map(([k, v]) => [k, forWire(v)])),
          additionalProperties: false,
        }
      : {}),
  }
}

/** 형식과 다른 첫 자리의 이름. 맞으면 null */
function mismatch(schema: Schema, value: unknown, at = 'root'): string | null {
  if (schema.type === 'object') {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return at
    const object = value as Record<string, unknown>
    for (const key of schema.required ?? []) if (object[key] === undefined) return `${at}.${key}`
    for (const [key, child] of Object.entries(schema.properties ?? {})) {
      const wrong = object[key] === undefined ? null : mismatch(child, object[key], `${at}.${key}`)
      if (wrong) return wrong
    }
    return null
  }
  if (schema.type === 'array') {
    if (!Array.isArray(value) || value.length < (schema.minItems ?? 0) || value.length > (schema.maxItems ?? Infinity)) return at
    for (const item of value) {
      const wrong = mismatch(schema.items!, item, `${at}[]`)
      if (wrong) return wrong
    }
    return null
  }
  return (schema.type === 'integer' ? Number.isInteger(value) : typeof value === schema.type) ? null : at
}
