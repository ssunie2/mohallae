-- 전체 일정 주문. 한 줄이 결제 시도 한 번이다.
-- 결제에 실패하면 이 줄은 failed 로 두고 새 줄(새 주문 번호)로 다시 시작한다.
-- 이메일이 들어 있어서 서버(service_role)만 읽고 쓴다.

create table public.orders (
  id                    uuid        primary key default gen_random_uuid(),  -- 토스에 보내는 주문 번호(orderId)로 그대로 쓴다
  created_at            timestamptz not null default now(),
  -- 초안은 12개월 뒤 지우고 주문 기록은 5년 남긴다 (전자상거래법 시행령 제6조). 그래서 초안이 지워져도 주문은 남는다
  plan_id               uuid        references public.plans(id) on delete set null,
  email                 text        not null,
  language              text        not null check (language in ('ko', 'en')),
  amount                integer     not null check (amount > 0),            -- 원. 승인할 때 이 값만 쓴다
  is_test               boolean     not null,                               -- 테스트 키로 만든 주문인지

  -- pending: 결제창을 띄움 / confirming: 승인하는 중이거나 결과를 아직 모름 / paid / failed / refunded
  status                text        not null default 'pending'
                        check (status in ('pending', 'confirming', 'paid', 'failed', 'refunded')),
  payment_key           text        unique,                                 -- 토스의 결제 번호. 승인을 요청하기 전에 적는다

  agreed_at             timestamptz not null,                               -- 환불 안내에 동의한 시각
  paid_at               timestamptz,
  opened_at             timestamptz,                                        -- 처음 연 시각. '안 열었으면 7일 안에 전액 환불'의 기준

  generation            text        not null default 'none'
                        check (generation in ('none', 'running', 'done', 'failed')),
  generation_started_at timestamptz                                         -- 300초가 지나면 끊긴 것으로 보고 다시 만들 수 있다
);

-- 일정 하나에 승인 중이거나 결제된 주문은 하나뿐이다. 두 탭에서 따로 결제해도 두 번째는 승인 전에 여기서 막힌다.
create unique index orders_one_payment_per_plan
  on public.orders (plan_id) where status in ('confirming', 'paid');

-- 잠금 — 다른 표와 같다 (20260809120000_init.sql, 20260810120000_grants.sql).
-- RLS 를 켜고 허용 규칙을 만들지 않는다 = 브라우저에서 오는 요청은 전부 막힌다.
alter table public.orders enable row level security;
revoke all on public.orders from anon, authenticated;
grant select, insert, update on public.orders to service_role;
