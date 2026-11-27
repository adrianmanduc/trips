-- ----------------------------------------------------------------------------
-- Keeping fetch dates when a trip is duplicated.
--
-- A duplicate gives every place a new id, so the copy's places had no
-- `trip_place_fetches` records and the nightly job removed their coordinates
-- as being of unknown age. The server knows when Google returned the
-- original's, so it reads those dates and writes them onto the copy.
--
-- Dates are only ever kept, never renewed: a written date can't be later than
-- now, and where a record already exists the earlier date wins. So nothing here
-- can stretch Google's 30 days. A file imported from elsewhere still arrives
-- without dates, as before; a restored version holds no Google coordinates.
-- ----------------------------------------------------------------------------

-- When each of the trip's places last had its Google coordinates fetched.
create or replace function public.trip_place_fetch_dates(p_workspace_id uuid, p_trip_id uuid)
returns table (place_id uuid, fetched_at timestamptz)
language sql
stable
set search_path = ''
as $$
  select f.place_id, f.fetched_at
  from public.trip_place_fetches f
  join public.trips t on t.id = f.trip_id
  where t.id = p_trip_id
    and t.workspace_id = p_workspace_id;
$$;

-- Writes back fetch dates read earlier (`[{ "place_id": …, "fetched_at": … }]`),
-- for places of this trip whose coordinates are Google's.
create or replace function public.trip_places_keep_fetched(p_workspace_id uuid, p_trip_id uuid, p_fetches jsonb)
returns void
language sql
set search_path = ''
as $$
  insert into public.trip_place_fetches (trip_id, place_id, fetched_at)
  select p.trip_id, p.id, least(x.fetched_at, now())
  from jsonb_to_recordset(p_fetches) as x (place_id uuid, fetched_at timestamptz)
  join public.trip_places p on p.trip_id = p_trip_id and p.id = x.place_id
  join public.trips t on t.id = p.trip_id
  where t.workspace_id = p_workspace_id
    and x.fetched_at is not null
    and p.coordinate_source = 'google_places'
    and p.lat is not null
  on conflict (trip_id, place_id) do update
    set fetched_at = least(public.trip_place_fetches.fetched_at, excluded.fetched_at);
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
      and p.proname in ('trip_place_fetch_dates', 'trip_places_keep_fetched')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', v_function);
    execute format('grant execute on function %s to service_role', v_function);
  end loop;
end;
$$;
