'use client'

import { useSyncExternalStore } from 'react'
import { useFormStatus } from 'react-dom'

// 서버에서는 false, 브라우저에서 자바스크립트가 붙은 뒤에만 true.
// 붙기 전에 누르면 확인 창(onClick)을 거치지 않고 바로 지워지므로, 그동안은 버튼을 잠가 둔다.
const subscribe = () => () => {}
const onClient = () => true
const onServer = () => false

/**
 * 문의 한 줄을 지우는 버튼. 지운 것은 되돌릴 수 없어서 한 번 더 묻고,
 * 확인을 눌렀을 때에만 서버로 보낸다. 보내는 동안에는 잠근다.
 */
export function DeleteButton() {
  const { pending } = useFormStatus()
  const ready = useSyncExternalStore(subscribe, onClient, onServer)
  return (
    <button
      type="submit"
      disabled={!ready || pending}
      aria-busy={pending}
      onClick={(e) => {
        if (!window.confirm('이 문의를 삭제할까요? 되돌릴 수 없습니다.')) e.preventDefault()
      }}
      className="rounded-full border border-[var(--m-red)] px-3 py-1 text-sm font-medium text-[var(--m-red)] hover:bg-[var(--m-red)] hover:text-white disabled:cursor-wait disabled:opacity-60"
    >
      {pending ? '지우는 중…' : '삭제'}
    </button>
  )
}
