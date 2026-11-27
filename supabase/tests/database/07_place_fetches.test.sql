-- Coordinates fetched from Google: every fetch is recorded, a change to the
-- coordinates forgets it, old ones are listed to fetch again and removed when
-- nobody did, all workspace-scoped and out of reach of browser roles.
begin;

create extension if not exists pgtap with schema extensions;

select plan(14);

insert into public.workspaces (id, name) values
  ('0a000000-0000-4000-8000-000000000000', 'Workspace A'),
  ('0b000000-0000-4000-8000-000000000000', 'Workspace B');

insert into public.trips (id, workspace_id, slug, title, time_zone) values
  ('a0000000-0000-4000-8000-000000000000', '0a000000-0000-4000-8000-000000000000', 'trip-a', 'Trip A', 'UTC'),
  ('b0000000-0000-4000-8000-000000000000', '0b000000-0000-4000-8000-000000000000', 'trip-b', 'Trip B', 'UTC');

insert into public.trip_places (id, trip_id, name, kind, lat, lng, coordinate_source, google_place_id) values
  ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'Fetched', 'cafe', -44.7, 169.1, 'google_places', 'ChIJfetched0001'),
  ('a0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'Old', 'cafe', -44.8, 169.2, 'google_places', 'ChIJold0000002'),
  ('a0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'By hand', 'cafe', -44.9, 169.3, 'manual', 'ChIJmanual0003'),
  ('a0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000000', 'Unknown age', 'cafe', -45.0, 169.4, 'google_places', 'ChIJunknown004'),
  ('b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'Other workspace', 'cafe', -45.1, 169.5, 'google_places', 'ChIJother00001');

select public.trip_places_mark_fetched(
  '0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
  array['a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000003']::uuid[]
);

select results_eq(
  $$ select place_id from public.trip_place_fetches where trip_id = 'a0000000-0000-4000-8000-000000000000' order by place_id $$,
  $$ values ('a0000000-0000-4000-8000-000000000001'::uuid), ('a0000000-0000-4000-8000-000000000002'::uuid) $$,
  'a fetch is recorded for places with Google coordinates only'
);

select public.trip_places_mark_fetched(
  '0a000000-0000-4000-8000-000000000000', 'b0000000-0000-4000-8000-000000000000',
  array['b0000000-0000-4000-8000-000000000001']::uuid[]
);
select is(
  (select count(*)::int from public.trip_place_fetches where trip_id = 'b0000000-0000-4000-8000-000000000000'),
  0, 'another workspace''s trip is not marked'
);

update public.trip_place_fetches set fetched_at = now() - interval '26 days' where place_id = 'a0000000-0000-4000-8000-000000000002';

select results_eq(
  $$ select id, google_place_id from public.trip_places_stale(
       '0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', now() - interval '25 days', 10) $$,
  $$ values ('a0000000-0000-4000-8000-000000000004'::uuid, 'ChIJunknown004'::text),
            ('a0000000-0000-4000-8000-000000000002'::uuid, 'ChIJold0000002'::text) $$,
  'stale places are the ones fetched too long ago or at an unknown time, unknown first'
);

select is(
  (select count(*)::int from public.trip_places_stale(
     '0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', now() - interval '25 days', 1)),
  1, 'the list is limited'
);

select is(
  (select count(*)::int from public.trip_places_stale(
     '0b000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', now(), 10)),
  0, 'another workspace sees no stale places of the trip'
);

-- Marking again renews the record.
select public.trip_places_mark_fetched(
  '0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
  array['a0000000-0000-4000-8000-000000000002']::uuid[]
);
select ok(
  (select fetched_at > now() - interval '1 minute' from public.trip_place_fetches where place_id = 'a0000000-0000-4000-8000-000000000002'),
  'a new fetch renews the record'
);

update public.trip_places set name = 'Fetched, renamed' where id = 'a0000000-0000-4000-8000-000000000001';
select is(
  (select count(*)::int from public.trip_place_fetches where place_id = 'a0000000-0000-4000-8000-000000000001'),
  1, 'a change that leaves the coordinates alone keeps the record'
);

update public.trip_places set lat = -44.71, coordinate_source = 'manual' where id = 'a0000000-0000-4000-8000-000000000001';
select is(
  (select count(*)::int from public.trip_place_fetches where place_id = 'a0000000-0000-4000-8000-000000000001'),
  0, 'moving the pin by hand forgets the fetch'
);

-- Nobody refreshed the old one in time.
update public.trip_place_fetches set fetched_at = now() - interval '30 days' where place_id = 'a0000000-0000-4000-8000-000000000002';

create temporary table before_expiry as
  select id, revision from public.trips;

-- The count covers every workspace, and a development database may hold other places.
select cmp_ok(
  public.trip_places_expire_coordinates(now() - interval '29 days'),
  '>=', 3, 'expiry removes old coordinates and those of unknown age, in every workspace'
);

select is(
  (select lat from public.trip_places where id = 'b0000000-0000-4000-8000-000000000001'),
  null, 'another workspace''s place of unknown age is expired too'
);

select results_eq(
  $$ select id, lat, coordinate_source::text, google_place_id from public.trip_places
     where trip_id = 'a0000000-0000-4000-8000-000000000000' order by id $$,
  $$ values
       ('a0000000-0000-4000-8000-000000000001'::uuid, -44.71::double precision, 'manual'::text, 'ChIJfetched0001'::text),
       ('a0000000-0000-4000-8000-000000000002'::uuid, null, null, 'ChIJold0000002'),
       ('a0000000-0000-4000-8000-000000000003'::uuid, -44.9, 'manual', 'ChIJmanual0003'),
       ('a0000000-0000-4000-8000-000000000004'::uuid, null, null, 'ChIJunknown004') $$,
  'an expired place loses its coordinates and keeps its Google id; other places are untouched'
);

select is(
  (select count(*)::int from public.trips t join before_expiry b on b.id = t.id
   where t.revision = b.revision + 1 and t.slug in ('trip-a', 'trip-b')),
  2, 'each trip that lost coordinates moves to a new revision, once'
);

delete from public.trip_places where id = 'a0000000-0000-4000-8000-000000000003';
delete from public.trips where id = 'a0000000-0000-4000-8000-000000000000';
select is(
  (select count(*)::int from public.trip_place_fetches where trip_id = 'a0000000-0000-4000-8000-000000000000'),
  0, 'records go with their place and their trip'
);

select ok(
  not has_table_privilege('authenticated', 'public.trip_place_fetches', 'select')
  and not has_table_privilege('anon', 'public.trip_place_fetches', 'select')
  and not has_function_privilege('authenticated', 'public.trip_places_mark_fetched(uuid, uuid, uuid[])', 'execute')
  and not has_function_privilege('anon', 'public.trip_places_stale(uuid, uuid, timestamptz, integer)', 'execute')
  and not has_function_privilege('authenticated', 'public.trip_places_expire_coordinates(timestamptz)', 'execute'),
  'browser roles cannot reach the records or the functions'
);

select * from finish();
rollback;
