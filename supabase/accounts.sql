-- 여행 노트 · 구글 계정 동기화 (Supabase SQL Editor에 붙여넣고 Run)
--
-- 새로 추가만 해요. 예전 코드 동기화 테이블(trip_sync)과 함수(trip_pull, trip_push)는 건드리지 않아요.
--
-- 동작 방식
--   - 구글로 로그인한 사용자마다 여행 하나 = 행 하나로 저장해요 (user_id + trip_id).
--   - 행 수준 보안(RLS)으로 자기 행만 읽고 쓸 수 있어요. 로그인하지 않은 공개 키로는 아무것도 못 봐요.
--   - version 으로 동시 수정 충돌을 감지해요. 지울 때는 행을 없애지 않고 deleted 표시만 해요.

create table if not exists public.user_trips (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  trip_id    text        not null check (length(trip_id) between 3 and 64),
  data       jsonb       not null,
  version    bigint      not null default 1,
  deleted    boolean     not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, trip_id)
);

alter table public.user_trips enable row level security;

revoke all on table public.user_trips from anon;
grant select, insert, update on table public.user_trips to authenticated;

drop policy if exists "user_trips_select_own" on public.user_trips;
drop policy if exists "user_trips_insert_own" on public.user_trips;
drop policy if exists "user_trips_update_own" on public.user_trips;
create policy "user_trips_select_own" on public.user_trips for select to authenticated using (user_id = (select auth.uid()));
create policy "user_trips_insert_own" on public.user_trips for insert to authenticated with check (user_id = (select auth.uid()));
create policy "user_trips_update_own" on public.user_trips for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- 저장 (버전이 맞을 때만. p_base_version 이 null 이면 "이 기기 내용으로 덮어쓰기")
create or replace function public.user_trip_push(p_trip_id text, p_data jsonb, p_base_version bigint)
returns table (out_ok boolean, out_version bigint, out_updated_at timestamptz)
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  cur bigint;
  ts  timestamptz;
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  if p_trip_id is null or length(p_trip_id) < 3 or length(p_trip_id) > 64 then
    raise exception 'bad trip id';
  end if;
  if pg_column_size(p_data) > 8000000 then
    raise exception 'data too large';
  end if;

  select t.version, t.updated_at into cur, ts
  from public.user_trips t
  where t.user_id = uid and t.trip_id = p_trip_id
  for update;

  if not found then
    insert into public.user_trips (user_id, trip_id, data, version, deleted, updated_at)
    values (uid, p_trip_id, p_data, 1, false, now());
    return query select true, 1::bigint, now();
  elsif p_base_version is null or p_base_version = cur then
    update public.user_trips t
    set data = p_data, version = cur + 1, deleted = false, updated_at = now()
    where t.user_id = uid and t.trip_id = p_trip_id;
    return query select true, cur + 1, now();
  else
    return query select false, cur, ts;
  end if;
end;
$$;

-- 지우기 (행은 남기고 deleted 표시 → 다른 기기에서도 목록에서 빠짐)
create or replace function public.user_trip_remove(p_trip_id text)
returns void
language sql
security invoker
set search_path = public
as $$
  update public.user_trips t
  set deleted = true, version = t.version + 1, updated_at = now()
  where t.user_id = auth.uid() and t.trip_id = p_trip_id;
$$;

revoke all on function public.user_trip_push(text, jsonb, bigint) from public, anon;
revoke all on function public.user_trip_remove(text) from public, anon;
grant execute on function public.user_trip_push(text, jsonb, bigint) to authenticated;
grant execute on function public.user_trip_remove(text) to authenticated;
