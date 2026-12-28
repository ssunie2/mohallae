import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

/**
 * 테스트용 가짜 DB. 진짜 supabase-js 가 보내는 요청을 메모리에서 받아 준다.
 * 진짜 Supabase 에는 닿지 않는다. 결제 코드가 쓰는 조건(eq · neq · in · is · lt · lte · or …)만 안다 — 모르는 조건이 오면 멈춘다.
 *
 * 마이그레이션(orders)의 규칙 중 결제가 기대는 둘을 흉내 낸다:
 * 일정 하나에 승인 중·결제된 주문은 하나, payment_key 는 겹치지 않음.
 */
type Row = Record<string, unknown>

export function fakeDb(tables: Record<string, Row[]>) {
  const defaults: Record<string, () => Row> = {
    orders: () => ({
      id: randomUUID(), created_at: new Date().toISOString(), status: 'pending', payment_key: null,
      paid_at: null, opened_at: null, generation: 'none', generation_started_at: null,
      generation_attempts: 0, generation_error: null, generation_next_at: null,
    }),
  }

  const test = (row: Row, column: string, expr: string): boolean => {
    if (expr.startsWith('not.')) return !test(row, column, expr.slice(4))
    const [, op, raw] = /^(\w+)\.([\s\S]*)$/.exec(expr)!
    const value = row[column]
    const arg = raw.replace(/^"|"$/g, '')
    if (op === 'eq') return value !== null && String(value) === arg
    if (op === 'neq') return value !== null && String(value) !== arg
    if (op === 'is') return arg === 'null' && value === null
    if (op === 'lt') return value !== null && Date.parse(String(value)) < Date.parse(arg)
    if (op === 'lte') return value !== null && Date.parse(String(value)) <= Date.parse(arg)
    if (op === 'in') return arg.slice(1, -1).split(',').includes(String(value))
    throw new Error(`fake-db: 모르는 조건 ${column}=${expr}`)
  }
  // 괄호 밖의 쉼표에서만 나눈다: a.in.(x,y),and(…)
  const split = (s: string) => s.match(/(?:[^,(]|\((?:[^()]|\([^()]*\))*\))+/g) ?? []
  const either = (row: Row, list: string): boolean =>
    split(list.slice(1, -1)).some((part) =>
      part.startsWith('and(')
        ? split(part.slice(4, -1)).every((p) => either(row, `(${p})`))
        : test(row, part.slice(0, part.indexOf('.')), part.slice(part.indexOf('.') + 1)),
    )

  const conflict = (rows: Row[]) => {
    const busy = rows.filter((r) => r.status === 'confirming' || r.status === 'paid').map((r) => r.plan_id)
    const keys = rows.map((r) => r.payment_key).filter(Boolean)
    return new Set(busy).size < busy.length || new Set(keys).size < keys.length
  }
  const json = (body: unknown, status = 200) =>
    new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

  async function handle(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
    const url = new URL(String(input))
    const name = url.pathname.split('/').pop()!
    const headers = new Headers(init.headers)
    const table = tables[name]
    if (!table) return json({ code: 'PGRST205', message: `Could not find the table 'public.${name}'` }, 404)

    const params = [...url.searchParams].filter(([k]) => !['select', 'order', 'limit', 'columns'].includes(k))
    const match = (row: Row) => params.every(([k, v]) => (k === 'or' ? either(row, v) : test(row, k, v)))
    let rows: Row[]
    if (init.method === 'POST') {
      const row = { ...defaults[name]?.(), ...JSON.parse(String(init.body)) }
      table.push(row)
      rows = [row]
    } else if (init.method === 'PATCH') {
      rows = table.filter(match)
      const before = rows.map((r) => ({ ...r }))
      rows.forEach((r) => Object.assign(r, JSON.parse(String(init.body))))
      if (name === 'orders' && conflict(table)) {
        rows.forEach((r, i) => Object.assign(r, before[i]))
        return json({ code: '23505', message: 'duplicate key value violates unique constraint' }, 409)
      }
    } else {
      rows = table.filter(match)
      if (url.searchParams.get('order')?.startsWith('created_at.desc')) {
        rows = [...rows].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
      }
    }
    if (init.method !== 'GET' && !headers.get('Prefer')?.includes('return=representation')) return json(null, 204)

    const columns = (url.searchParams.get('select') ?? '*').split(',')
    const out = rows.map((r) => (columns[0] === '*' ? { ...r } : Object.fromEntries(columns.map((c) => [c, r[c]]))))
    if (!headers.get('Accept')?.includes('pgrst.object')) return json(out)
    return out.length === 1 ? json(out[0]) : json({ code: 'PGRST116', message: 'not single', details: `The result contains ${out.length} rows` }, 406)
  }

  return { tables, handle, client: createClient('http://fake.local', 'fake', { auth: { persistSession: false }, global: { fetch: handle } }) }
}
