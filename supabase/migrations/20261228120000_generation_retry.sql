-- 결제했는데 일정이 안 만들어졌을 때 서버가 저절로 다시 만들기 위한 칸 세 개.
-- 더하기만 한다. 이미 있는 값은 바뀌지 않는다.

alter table public.orders
  add column generation_attempts integer     not null default 0,  -- 만들기를 시작한 횟수
  add column generation_error    text,                            -- 마지막으로 실패한 이유. 관리자 화면에만 보인다
  add column generation_next_at  timestamptz;                     -- 이 시각이 지나면 다시 만든다. 만드는 중에는 '서버가 죽었다고 볼 시각'

-- 먼저 만든 표 세 개에 남아 있던 '통째로 비우기(TRUNCATE)' 권한을 거둔다.
-- TRUNCATE 는 RLS(줄 단위 차단)로 막히지 않는다. 브라우저 쪽에 이 권한이 필요한 곳은 없다.
revoke truncate on public.plans, public.consultations, public.inquiries from anon, authenticated;
