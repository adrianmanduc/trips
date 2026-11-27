-- ----------------------------------------------------------------------------
-- Expiry of coordinates fetched from Google.
--
-- A place's coordinates may come from a Google lookup (`coordinate_source =
-- 'google_places'`). Google's terms let them be kept for 30 consecutive days
-- at most; the place id may be kept for good. So every fetch is recorded here
-- with its time, a place whose fetch is getting old is fetched again by id
-- when a planner opens the map, and a nightly job removes the coordinates of
-- any place that was not refreshed in time. Such a place keeps its Google id,
-- so one lookup puts it back on the map.
--
-- The record is a table of its own, not a column of `trip_places`: it is not
-- part of the trip (never exported, imported, snapshotted or edited), and a
-- place that arrives by any of those routes has no record, which reads as
-- "age unknown" and is refreshed or removed like an old one.
-- ----------------------------------------------------------------------------

create table public.trip_place_fetches (
  trip_id uuid not null,
  place_id uuid not null,
  fetched_at timestamptz not null default now(),
  primary key (trip_id, place_id),
  foreign key (trip_id, place_id) references public.trip_places (trip_id, id) on delete cascade
);

create index trip_place_fetches_fetched_at_idx on public.trip_place_fetches (fetched_at);

alter table public.trip_place_fetches enable row level security;
revoke all on table public.trip_place_fetches from public, anon, authenticated;
grant all on table public.trip_place_fetches to service_role;

-- Coordinates already fetched count from when the place last changed.
insert into public.trip_place_fetches (trip_id, place_id, fetched_at)
select p.trip_id, p.id, p.updated_at
from public.trip_places p
where p.coordinate_source = 'google_places' and p.lat is not null;

-- A place whose coordinates or their source change is no longer what was
-- fetched: its record goes. A fresh fetch is recorded again right after the
-- change (see `trip_places_mark_fetched`).
create or replace function public.trip_places_forget_fetch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.lat, new.lng, new.coordinate_source) is distinct from (old.lat, old.lng, old.coordinate_source) then
    delete from public.trip_place_fetches f where f.trip_id = new.trip_id and f.place_id = new.id;
  end if;

  return null;
end;
$$;

create trigger trip_places_forget_fetch
  after update on public.trip_places
  for each row execute function public.trip_places_forget_fetch();

-- Records that these places' coordinates were fetched from Google just now.
-- Only places of this trip whose coordinates are Google's are recorded.
create or replace function public.trip_places_mark_fetched(p_workspace_id uuid, p_trip_id uuid, p_place_ids uuid[])
returns void
language sql
set search_path = ''
as $$
  insert into public.trip_place_fetches (trip_id, place_id, fetched_at)
  select p.trip_id, p.id, now()
  from public.trip_places p
  join public.trips t on t.id = p.trip_id
  where t.id = p_trip_id
    and t.workspace_id = p_workspace_id
    and p.id = any (p_place_ids)
    and p.coordinate_source = 'google_places'
    and p.lat is not null
  on conflict (trip_id, place_id) do update set fetched_at = excluded.fetched_at;
$$;

-- The trip's places whose Google coordinates were fetched before `p_before`,
-- or at an unknown time: the ones to fetch again, oldest first.
create or replace function public.trip_places_stale(p_workspace_id uuid, p_trip_id uuid, p_before timestamptz, p_limit integer)
returns table (id uuid, google_place_id text)
language sql
stable
set search_path = ''
as $$
  select p.id, p.google_place_id
  from public.trip_places p
  join public.trips t on t.id = p.trip_id
  left join public.trip_place_fetches f on f.trip_id = p.trip_id and f.place_id = p.id
  where t.id = p_trip_id
    and t.workspace_id = p_workspace_id
    and p.coordinate_source = 'google_places'
    and p.lat is not null
    and (f.fetched_at is null or f.fetched_at < p_before)
  order by f.fetched_at asc nulls first, p.id
  limit greatest(p_limit, 0);
$$;

-- Maintenance, for every workspace at once: removes Google coordinates fetched
-- before `p_before` or at an unknown time. The places keep their Google id.
-- Each changed trip moves to a new revision, so open pages reload it.
-- Returns how many places lost their coordinates.
create or replace function public.trip_places_expire_coordinates(p_before timestamptz)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  with expired as (
    update public.trip_places p
    set lat = null, lng = null, coordinate_source = null, version = p.version + 1
    where p.coordinate_source = 'google_places'
      and p.lat is not null
      and not exists (
        select 1 from public.trip_place_fetches f
        where f.trip_id = p.trip_id and f.place_id = p.id and f.fetched_at >= p_before
      )
    returning p.trip_id
  ),
  bumped as (
    update public.trips t
    set revision = t.revision + 1
    where t.id in (select e.trip_id from expired e)
    returning 1
  )
  select count(*)::integer into v_count from expired;

  return v_count;
end;
$$;

do $$
declare
  v_function regprocedure;
begin
  for v_function in
    select p.oid::regprocedure
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'trip_places_forget_fetch', 'trip_places_mark_fetched', 'trip_places_stale', 'trip_places_expire_coordinates'
      )
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', v_function);
    execute format('grant execute on function %s to service_role', v_function);
  end loop;
end;
$$;

-- Every night: remove what is 29 days old, a day inside Google's limit.
create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'expire-place-coordinates',
  '17 3 * * *',
  $$ select public.trip_places_expire_coordinates(now() - interval '29 days') $$
);
