-- 보관 기간이 지난 손님 정보를 하루 한 번 저절로 지운다 (개인정보 처리방침 4장, app/mohallae/privacy/page.tsx).
--
-- DB 안의 예약 작업(pg_cron)이 지운다. 앱 서버(service_role)에는 지울 권한을 주지 않는다 —
-- 서버 키가 새거나 코드가 틀려도 앱으로는 지울 수 없게.
--
-- 지운 것은 되돌릴 수 없다. 적용하기 전에 PR 설명의 select 로 몇 줄이 지워질지 먼저 센다.
-- 멈추기: select cron.unschedule('delete-expired');
-- 규칙을 바꿀 때는 새 마이그레이션에서 같은 이름으로 cron.schedule 을 다시 부른다. 같은 이름이면 덮어쓴다.

-- https://supabase.com/docs/guides/cron/install
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

-- 시각은 GMT 다. 19시 = 한국 새벽 4시
select cron.schedule('delete-expired', '0 19 * * *', $job$

-- 1. 초안과 전체 일정. 주문과 신청은 남고 plan_id 만 비워진다 (on delete set null)
delete from public.plans p
where p.created_at < now() - interval '12 months'
  -- 첫 화면의 샘플 네 개는 절대 지우지 않는다. app/mohallae/content.ts 의 samples 와 같아야 한다 (lib/auto-delete.test.ts 가 지킨다)
  and p.id not in (
    'afe82bca-e5d1-49d1-b0fb-2517d3a698ce',
    '738b4e05-9ec0-4e0f-af30-7415970da0da',
    'e45be288-0b7a-438a-9e02-176eafce1ee4',
    '9fb020bd-0460-4579-8465-0853244f1d73'
  )
  -- 결제를 확인하는 중이거나 방금 결제창을 띄웠으면 건드리지 않는다. 하루가 지난 pending 은 결제하다 그만둔 것이다
  and not exists (
    select from public.orders o
    where o.plan_id = p.id
      and (o.status = 'confirming' or (o.status = 'pending' and o.created_at > now() - interval '1 day'))
  )
  and (
    -- 결제하지 않은 초안은 12개월이면 끝
    (p.full_itinerary is null and not exists (select from public.orders o where o.plan_id = p.id and o.status = 'paid'))
    -- 결제했거나 전체 일정이 있으면 여행 마지막 날에서 1년도 지나야 한다 (한국 날짜)
    or p.start_date + p.duration_days - 1 + interval '1 year' < (now() at time zone 'Asia/Seoul')::date
  );

-- 2. 주문. confirming 은 돈이 나갔는지 아직 모르므로 지우지 않는다
delete from public.orders
where (status in ('pending', 'failed') and created_at < now() - interval '12 months')
   or (status in ('paid', 'refunded') and coalesce(paid_at, created_at) < now() - interval '5 years');

-- 3. 문의 폼 질문
delete from public.inquiries where created_at < now() - interval '1 year';

$job$);

-- 예전 전체 일정 신청(consultations)은 저절로 지우지 않는다. '마지막으로 연락한 뒤 3년'인데 연락한 날이 DB 에 없다.
-- 가장 빠른 것이 2029년 8월이다. 그때 메일을 보고 손으로 지운다.
