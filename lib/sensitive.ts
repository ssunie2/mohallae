/**
 * '맞춰야 할 것'(dietary) 중 종교나 건강을 드러내지 않는 값. **여기 없는 값은 모두 민감한 것으로 본다** —
 * 새 보기나 손님이 직접 쓴 글이 동의 없이 들어오지 않게.
 * 입력 폼(app/mohallae/plan/flow.ts)과 서버(lib/validate.ts)가 이 목록 하나를 같이 쓴다.
 */
const NOT_SENSITIVE = ['No spicy food', 'Stroller']

export const isSensitive = (dietary: string) => !NOT_SENSITIVE.includes(dietary)
