// 실행: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const ids = (text: string) => [...new Set(text.match(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g))].sort()

test('저절로 지우는 SQL 이 첫 화면의 샘플 초안을 모두 남긴다', () => {
  const dir = 'supabase/migrations'
  // 같은 이름으로 다시 예약하면 덮어쓰므로 가장 나중 파일이 지금 도는 것이다
  const job = readdirSync(new URL(`../${dir}`, import.meta.url)).filter((f) => f.endsWith('.sql')).sort()
    .map((f) => read(`${dir}/${f}`)).filter((sql) => sql.includes("cron.schedule('delete-expired'")).at(-1)
  assert.ok(job)
  const samples = ids(read('app/mohallae/content.ts'))
  assert.equal(samples.length, 4)
  assert.deepEqual(ids(job), samples, '샘플을 바꿨으면 새 마이그레이션에서 delete-expired 를 다시 예약한다')
  assert.deepEqual(ids(read('app/page.tsx')), samples)
})
