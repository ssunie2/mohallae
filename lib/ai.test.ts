// 실행: npm test
// 진짜 AI 대신 내 컴퓨터에 가짜 서버를 띄워, 막히는 상황을 하나씩 만든다.
import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { AiError, generateJson, RETRY, TIERS } from './ai.ts'
import { freeItinerarySchema, fullItinerarySchema } from './prompt.ts'

type Sent = { model: string; key?: string; body: Record<string, unknown> }
type Reply = (res: ServerResponse) => void

let replies: Reply[] = []
let sent: Sent[] = []
let logs: string[] = []
const [first, second, third] = TIERS.paid.models
const schema = { type: 'object', properties: { list: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'string' } } }, required: ['list'] }
const good = { list: ['가', '나'] }

const event = (data: object) => `data: ${JSON.stringify(data)}\n\n`
const piece = (content: string, finish_reason: string | null = null) => event({ choices: [{ delta: { content }, finish_reason }] })
const stream = (...parts: string[]): Reply => (res) => {
  res.writeHead(200, { 'content-type': 'text/event-stream' })
  for (const part of parts) res.write(part)
  res.end('data: [DONE]\n\n')
}
const answer = (value: unknown) => {
  const text = JSON.stringify(value)
  return stream(': heartbeat\n\n', piece(text.slice(0, 5)), piece(text.slice(5)), piece('', 'stop'), event({ choices: [], usage: {} }))
}
const status = (code: number, type = 'x'): Reply => (res) => {
  res.writeHead(code, { 'content-type': 'application/json' })
  res.end(JSON.stringify({ error: { message: '비밀 손님 글', type } }))
}
/** 연결은 받고 살아 있다는 신호만 보낸 뒤 멈춘다 */
const hang: Reply = (res) => {
  res.writeHead(200, { 'content-type': 'text/event-stream' })
  res.write(': heartbeat\n\n')
}

const server = createServer((req, res) => {
  // 연결을 매번 새로 연다. 쉬던 연결을 다시 쓰면 Node 의 fetch 가 최대 0.5초를 기다려 시간 시험이 흔들린다
  res.shouldKeepAlive = false
  let text = ''
  req.on('data', (d) => (text += d))
  req.on('end', () => {
    const body = JSON.parse(text)
    sent.push({ model: body.model, key: req.headers.authorization, body })
    ;(replies.shift() ?? status(503))(res)
  })
})
const realFetch = globalThis.fetch
const realConsole = { ...console }
const settings = structuredClone({ TIERS, RETRY })

before(async () => {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  globalThis.fetch = (to, init) => {
    assert.equal(String(to), 'https://ai-gateway.vercel.sh/v1/chat/completions')
    return realFetch(url, init)
  }
  for (const level of ['log', 'warn', 'error'] as const) console[level] = (...args) => void logs.push(args.join(' '))
})
after(() => {
  globalThis.fetch = realFetch
  Object.assign(console, realConsole)
  server.closeAllConnections()
  server.close()
})
beforeEach(() => {
  replies = []
  sent = []
  logs = []
  Object.assign(TIERS.paid, settings.TIERS.paid, { firstMs: 500 })
  Object.assign(RETRY, { pauseMs: 10, minLeftMs: 20 })
  process.env.AI_GATEWAY_API_KEY = 'main-key'
  process.env.AI_GATEWAY_FREE_KEY = 'free-key'
})

const models = () => sent.map((s) => s.model)
const run = (opts = {}) => generateJson('손님이 쓴 글', schema, { budgetMs: 5_000, ...opts })

test('첫 회사는 멈추고, 둘째는 503, 셋째가 성공한다', async () => {
  replies = [hang, status(503), answer(good)]
  assert.deepEqual(await run(), good)
  assert.deepEqual(models(), [first, second, third])
  assert.match(logs[0], /첫 응답 없음/)
  assert.match(logs[1], /503/)
  assert.match(logs[2], /성공/)
})

for (const code of [401, 402, 403]) {
  test(`${code} 이면 다른 회사를 부르지 않고 바로 끝난다`, async () => {
    replies = [status(code, 'quota_for_entity_exceeded'), answer(good)]
    await assert.rejects(run(), (e: AiError) => e.status === code)
    assert.equal(sent.length, 1)
    assert.match(logs.join('\n'), /AI Gateway 충전·한도·키 확인/)
  })
}

// 결제 뒤 다시 만들기(PR #107)가 이 두 값으로 계정 문제와 시간 초과를 알아본다
test('던지는 오류에 status 와 name 이 남는다', async () => {
  replies = [status(402)]
  await assert.rejects(run(), { status: 402 })
  replies = [hang, hang, hang]
  await assert.rejects(run({ budgetMs: 1_500 }), { name: 'TimeoutError' })
})

test('답하던 중에 온 402 도 바로 끝난다', async () => {
  replies = [stream(piece('{"li'), event({ error: { message: 'x', type: 'quota_for_entity_exceeded', code: 402 } }))]
  await assert.rejects(run(), (e: AiError) => e.status === 402)
  assert.equal(sent.length, 1)
})

const broken: [string, Reply, RegExp][] = [
  ['429', status(429), /429/],
  ['500', status(500), /500/],
  ['400 (이 모델만 못 부르는 경우)', status(400, 'no_providers_available'), /no_providers_available/],
  ['연결 끊김', (res) => void res.destroy(), /네트워크 오류/],
  ['답하다 연결 끊김', (res) => { res.writeHead(200); res.write(piece('{"li'), () => res.destroy()) }, /네트워크 오류/],
  ['답하던 중의 오류', stream(piece('{"li'), event({ error: { message: 'x', type: 'overloaded' } })), /overloaded/],
  ['빈 답', stream(piece('', 'stop')), /빈 답/],
  ['길이 제한으로 잘린 답', stream(piece('{"list":["가"', 'length')), /잘린 답 \(length\)/],
  ['끝 표시 없이 끝난 답', stream(piece(JSON.stringify(good))), /잘린 답/],
  ['JSON 이 아닌 답', stream(piece('네, 만들었습니다', 'stop')), /JSON 이 아님/],
  ['칸이 빠진 답', answer({}), /root\.list/],
  ['개수가 모자란 답', answer({ list: ['가'] }), /root\.list/],
]
for (const [name, reply, reason] of broken) {
  test(`${name} → 다음 회사가 만든다`, async () => {
    replies = [reply, answer(good)]
    assert.deepEqual(await run(), good)
    assert.deepEqual(models(), [first, second])
    assert.match(logs[0], reason)
  })
}

test('첫 글자는 왔지만 끝나지 않으면 남은 시간의 절반에서 넘어간다', async () => {
  replies = [(res) => { res.writeHead(200); res.write(piece('{"li')) }, answer(good)]
  assert.deepEqual(await run({ budgetMs: 2_000 }), good)
  assert.match(logs[0], /시간 초과/)
})

test('내용 검사에 걸리면 다음 회사가 만들고, 고친 뒤에 검사한다', async () => {
  replies = [answer({ list: ['나쁨', '나'] }), answer(good)]
  const made = await run({
    fix: (v: typeof good) => ({ list: v.list.map((x) => `${x}!`) }),
    check: (v: typeof good) => (v.list[0] === '나쁨!' ? ['나쁨!이 있습니다'] : []),
  })
  assert.deepEqual(made, { list: ['가!', '나!'] })
  assert.match(logs[0], /내용 검사 탈락 1건/)
})

test('세 회사가 다 실패해도 시간이 남으면 처음부터 다시 한다', async () => {
  replies = [status(503), status(503), status(503), answer(good)]
  assert.deepEqual(await run(), good)
  assert.deepEqual(models(), [first, second, third, first])
})

test('시간을 다 쓰면 마지막 오류를 던지고 멈춘다', async () => {
  const started = Date.now()
  await assert.rejects(run({ budgetMs: 300 }), AiError)
  assert.ok(Date.now() - started < 1_000)
})

test('무료는 무료 키, 유료는 원래 키를 쓴다. 무료 키가 비면 원래 키를 쓴다', async () => {
  replies = [answer(good), answer(good), answer(good)]
  await run({ tier: 'free' })
  await run()
  process.env.AI_GATEWAY_FREE_KEY = ''
  await run({ tier: 'free' })
  assert.deepEqual(sent.map((s) => s.key), ['Bearer free-key', 'Bearer main-key', 'Bearer main-key'])
  assert.deepEqual(models(), [TIERS.free.models[0], first, TIERS.free.models[0]])
})

test('무료용 가벼운 모델은 유료에 없다', () => {
  assert.deepEqual(TIERS.paid.models.filter((m) => TIERS.free.models.includes(m)), [])
})

test('키가 없으면 부르지 않고 알린다', async () => {
  delete process.env.AI_GATEWAY_API_KEY
  await assert.rejects(run(), AiError)
  assert.equal(sent.length, 0)
  assert.match(logs[0], /AI Gateway 충전·한도·키 확인/)
})

test('모든 호출에 회사 제한·보관 금지·학습 금지·미국 처리가 붙는다 (개인정보 처리방침과 같아야 한다)', async () => {
  replies = [status(503), answer(good), answer(good)]
  await run()
  await run({ tier: 'free' })
  assert.equal(sent.length, 3)
  for (const { body } of sent) {
    assert.deepEqual(body.providerOptions, {
      gateway: {
        only: ['vertex', 'openai', 'anthropic'],
        zeroDataRetention: true,
        disallowPromptTraining: true,
        inferenceRegion: { scope: 'zone', geoRegion: 'us' },
      },
    })
  }
})

test('손님이 쓴 글, AI 가 쓴 글, 키는 기록에 남지 않는다', async () => {
  replies = [status(503), answer({ list: ['비밀 장소', '나'] }), stream(piece('비밀 답', 'stop')), status(402)]
  await assert.rejects(run({ check: () => ['비밀 장소가 없습니다'] }))
  assert.equal(sent.length, 4)
  assert.doesNotMatch(logs.join('\n'), /비밀|손님이 쓴 글|main-key/)
})

/** OpenAI 의 엄격한 형식: 모든 칸이 required 이고 여분을 막는다. 개수 제한은 받지 않는 회사가 있어 보내지 않는다 */
function assertStrict(node: Record<string, unknown>, at = 'root') {
  assert.ok(!('minItems' in node) && !('maxItems' in node), at)
  if (node.type === 'object') {
    const properties = node.properties as Record<string, Record<string, unknown>>
    assert.equal(node.additionalProperties, false, at)
    assert.deepEqual([...(node.required as string[])].sort(), Object.keys(properties).sort(), at)
    for (const [key, child] of Object.entries(properties)) assertStrict(child, `${at}.${key}`)
  }
  if (node.type === 'array') assertStrict(node.items as Record<string, unknown>, `${at}[]`)
}

test('두 일정의 형식이 엄격한 JSON 규칙을 지킨다', async () => {
  for (const itinerary of [freeItinerarySchema, fullItinerarySchema(3)]) {
    sent = []
    replies = [status(402)]
    await assert.rejects(generateJson('', itinerary))
    const format = sent[0].body.response_format as { json_schema: { schema: Record<string, unknown> } }
    assertStrict(format.json_schema.schema)
  }
  assert.match(JSON.stringify(sent[0].body), /Exactly 3 items/)
})
