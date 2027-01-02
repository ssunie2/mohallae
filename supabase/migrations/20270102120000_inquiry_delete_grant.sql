-- 관리자 화면(/admin)에서 문의 한 줄을 지울 수 있게, 서버(service_role)에 inquiries 표의 지우기(DELETE) 권한을 준다.
--
-- 지금까지 서버에는 지우기 권한이 없었다 (20260810120000_grants.sql — 일부러 그렇게 했다).
-- 문의 폼으로 들어온 스팸을 화면에서 지우려면 이 권한이 필요하다. 이 표 하나에만 준다.
-- plans, consultations, orders 는 그대로라 서버 키가 새거나 코드가 틀려도 앱으로는 지울 수 없다.
-- DB 안에서 도는 자동 삭제(20261229120000_auto_delete.sql)는 앱 서버가 아니라 DB 예약 작업이 하므로 이 권한과 상관없다.
grant delete on public.inquiries to service_role;
