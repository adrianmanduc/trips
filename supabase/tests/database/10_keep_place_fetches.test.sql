-- Fetch dates kept across a duplicate or a restore: read per trip and
-- workspace, written back only for Google-sourced places, never later than now
-- and never later than a date already there, out of reach of browser roles.
begin;

create extension if not exists pgtap with schema extensions;

select plan(8);

insert into public.workspaces (id, name) values
  ('0a000000-0000-4000-8000-000000000000', 'Workspace A'),
  ('0b000000-0000-4000-8000-000000000000', 'Workspace B');

insert into public.trips (id, workspace_id, slug, title, time_zone) values
  ('a0000000-0000-4000-8000-000000000000', '0a000000-0000-4000-8000-000000000000', 'trip-a', 'Trip A', 'UTC'),
  ('b0000000-0000-4000-8000-000000000000', '0b000000-0000-4000-8000-000000000000', 'trip-b', 'Trip B', 'UTC');

insert into public.trip_places (id, trip_id, name, kind, lat, lng, coordinate_source, google_place_id) values
  ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'Google', 'cafe', -44.7, 169.1, 'google_places', 'ChIJgoogle00001'),
  ('a0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'By hand', 'cafe', -44.8, 169.2, 'manual', null),
  ('a0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'Dated', 'cafe', -44.9, 169.3, 'google_places', 'ChIJdated000003'),
  ('b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'Other workspace', 'cafe', -45.1, 169.5, 'google_places', 'ChIJother00001');

insert into public.trip_place_fetches (trip_id, place_id, fetched_at) values
  ('a0000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000003', '2030-01-01T00:00:00Z');

select results_eq(
  $$ select place_id, fetched_at from public.trip_place_fetch_dates('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000') $$,
  $$ values ('a0000000-0000-4000-8000-000000000003'::uuid, '2030-01-01T00:00:00Z'::timestamptz) $$,
  'the trip''s fetch dates are read'
);

select is(
  (select count(*)::int from public.trip_place_fetch_dates('0b000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000')),
  0, 'another workspace reads none of them'
);

update public.trip_place_fetches set fetched_at = now() - interval '5 days' where place_id = 'a0000000-0000-4000-8000-000000000003';

select public.trip_places_keep_fetched(
  '0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
  jsonb_build_array(
    jsonb_build_object('place_id', 'a0000000-0000-4000-8000-000000000001', 'fetched_at', now() - interval '3 days'),
    jsonb_build_object('place_id', 'a0000000-0000-4000-8000-000000000002', 'fetched_at', now() - interval '3 days'),
    jsonb_build_object('place_id', 'a0000000-0000-4000-8000-000000000003', 'fetched_at', now() - interval '1 day')
  )
);

select ok(
  (select fetched_at between now() - interval '3 days 1 minute' and now() - interval '2 days 23 hours'
   from public.trip_place_fetches where place_id = 'a0000000-0000-4000-8000-000000000001'),
  'a Google place gets the date it was given'
);

select is(
  (select count(*)::int from public.trip_place_fetches where place_id = 'a0000000-0000-4000-8000-000000000002'),
  0, 'a place placed by hand gets no date'
);

select ok(
  (select fetched_at < now() - interval '4 days' from public.trip_place_fetches where place_id = 'a0000000-0000-4000-8000-000000000003'),
  'an earlier date already there is not renewed'
);

select public.trip_places_keep_fetched(
  '0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
  jsonb_build_array(jsonb_build_object('place_id', 'a0000000-0000-4000-8000-000000000001', 'fetched_at', now() + interval '60 days'))
);

select ok(
  (select fetched_at < now() - interval '2 days' from public.trip_place_fetches where place_id = 'a0000000-0000-4000-8000-000000000001'),
  'a date in the future never pushes a date forward'
);

select public.trip_places_keep_fetched(
  '0a000000-0000-4000-8000-000000000000', 'b0000000-0000-4000-8000-000000000000',
  jsonb_build_array(jsonb_build_object('place_id', 'b0000000-0000-4000-8000-000000000001', 'fetched_at', now()))
);

select is(
  (select count(*)::int from public.trip_place_fetches where trip_id = 'b0000000-0000-4000-8000-000000000000'),
  0, 'another workspace''s trip gets no dates'
);

select is(
  (select count(*)::int from information_schema.role_routine_grants
   where routine_schema = 'public' and routine_name in ('trip_place_fetch_dates', 'trip_places_keep_fetched')
     and grantee in ('anon', 'authenticated', 'PUBLIC')),
  0, 'browser roles can call neither function'
);

select * from finish();
rollback;
