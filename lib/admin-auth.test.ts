// 실행: npm test
import { afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { isAdmin } from './admin-auth.ts'

const basic = (user: string, password: string) => `Basic ${btoa(`${user}:${password}`)}`
const before = process.env.ADMIN_PASSWORD
afterEach(() => {
  if (before === undefined) delete process.env.ADMIN_PASSWORD
  else process.env.ADMIN_PASSWORD = before
})

test('관리자 비밀번호가 맞을 때만 통과한다', () => {
  process.env.ADMIN_PASSWORD = 'right'
  assert.equal(isAdmin(basic('admin', 'right')), true)
  assert.equal(isAdmin(basic('admin', 'wrong')), false)
  assert.equal(isAdmin(basic('guest', 'right')), false)
  assert.equal(isAdmin(null), false)
  assert.equal(isAdmin(''), false)
})

test('ADMIN_PASSWORD 가 없으면 무엇을 보내도 잠긴다', () => {
  for (const unset of [() => delete process.env.ADMIN_PASSWORD, () => (process.env.ADMIN_PASSWORD = '')]) {
    unset()
    for (const header of [null, basic('admin', ''), basic('admin', 'undefined')]) assert.equal(isAdmin(header), false)
  }
})
