/**
 * 관리자 비밀번호가 맞는지. proxy.ts 와 관리자 화면(app/admin/page.tsx)이 같이 쓴다.
 * 비밀번호를 안 정했으면 아예 잠근다. 설정을 빠뜨렸을 때 열려 있는 것보다 닫혀 있는 게 낫다.
 */
export function isAdmin(authorization: string | null): boolean {
  const password = process.env.ADMIN_PASSWORD
  return Boolean(password) && authorization === `Basic ${btoa(`admin:${password}`)}`
}
