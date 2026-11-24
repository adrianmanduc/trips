-- Replacing a trip's content from a snapshot (import into an existing trip):
-- the trip keeps its identity, everything it held is replaced, the revision
-- check and tenancy hold, a file that fails validation changes nothing, and
-- other trips are untouched.
begin;

create extension if not exists pgtap with schema extensions;

select plan(15);

insert into public.workspaces (id, name) values
  ('0a000000-0000-4000-8000-000000000000', 'Workspace A'),
  ('0b000000-0000-4000-8000-000000000000', 'Workspace B');

insert into public.trips (id, workspace_id, slug, title, start_date, end_date, time_zone) values
  ('a0000000-0000-4000-8000-000000000000', '0a000000-0000-4000-8000-000000000000', 'trip-a', 'Trip A',
   '2027-01-24', '2027-01-25', 'Pacific/Auckland'),
  ('b0000000-0000-4000-8000-000000000000', '0a000000-0000-4000-8000-000000000000', 'trip-b', 'Trip B',
   null, null, 'UTC');

insert into public.trip_places (id, trip_id, name) values
  ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'Old cafe'),
  ('b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'Trip B place');

insert into public.trip_sections (id, trip_id, date, title, sort_order) values
  ('a0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000000', '2027-01-24', 'Old day 1', 0),
  ('a0000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000000', '2027-01-25', 'Old day 2', 1);

insert into public.itinerary_items (id, trip_id, section_id, type, title, sort_order) values
  ('a0000000-0000-4000-8000-000000000007', 'a0000000-0000-4000-8000-000000000000',
   'a0000000-0000-4000-8000-000000000005', 'activity', 'Old entry', 0);

insert into public.trip_private_details (id, trip_id, category, fields) values
  ('a0000000-0000-4000-8000-000000000008', 'a0000000-0000-4000-8000-000000000000', 'private_note',
   '{"text": "Old private note"}');

-- The file: a new title and dates, one day with one entry at a new place, and a done to-do.
create temporary table replacement as
select jsonb_build_object(
  'trip', jsonb_build_object(
    'slug', 'replaced', 'title', 'Replaced trip', 'status', 'planned', 'start_date', '2027-03-01',
    'end_date', '2027-03-01', 'time_zone', 'Europe/Lisbon', 'countries', '{PT}', 'rents_car', true
  ),
  'places', jsonb_build_array(jsonb_build_object(
    'id', 'c0000000-0000-4000-8000-000000000001', 'name', 'New bakery', 'kind', 'cafe', 'sort_order', 0
  )),
  'sections', jsonb_build_array(jsonb_build_object(
    'id', 'c0000000-0000-4000-8000-000000000005', 'date', '2027-03-01', 'title', 'Lisbon', 'sort_order', 0
  )),
  'items', jsonb_build_array(jsonb_build_object(
    'id', 'c0000000-0000-4000-8000-000000000007', 'section_id', 'c0000000-0000-4000-8000-000000000005',
    'type', 'meal', 'title', 'Breakfast', 'sort_order', 0
  )),
  'item_places', jsonb_build_array(jsonb_build_object(
    'item_id', 'c0000000-0000-4000-8000-000000000007', 'place_id', 'c0000000-0000-4000-8000-000000000001', 'sort_order', 0
  )),
  'todos', jsonb_build_array(jsonb_build_object(
    'id', 'c0000000-0000-4000-8000-000000000009', 'title', 'Book the tram', 'status', 'done',
    'completed_at', '2027-02-01T10:00:00Z', 'sort_order', 0
  ))
) as snapshot;

select throws_ok(
  $sql$select public.trip_replace_from_snapshot('0a000000-0000-4000-8000-000000000000',
    'a0000000-0000-4000-8000-000000000000', 5, (select snapshot from replacement), null)$sql$,
  'TR409', null, 'replacing at a stale revision is rejected'
);

select throws_ok(
  $sql$select public.trip_replace_from_snapshot('0b000000-0000-4000-8000-000000000000',
    'a0000000-0000-4000-8000-000000000000', 1, (select snapshot from replacement), null)$sql$,
  'TR404', null, 'a trip cannot be replaced from another workspace'
);

select throws_ok(
  $sql$select public.trip_replace_from_snapshot('0a000000-0000-4000-8000-000000000000',
    'a0000000-0000-4000-8000-000000000000', null, (select snapshot from replacement), null)$sql$,
  'TR422', null, 'replacing without naming the revision is refused'
);

-- A file whose day falls outside its own dates fails validation after the old content was emptied.
select throws_ok(
  $sql$select public.trip_replace_from_snapshot('0a000000-0000-4000-8000-000000000000',
    'a0000000-0000-4000-8000-000000000000', 1,
    jsonb_set((select snapshot from replacement), '{sections,0,date}', '"2027-05-01"'), null)$sql$,
  'TR422', null, 'a file that fails validation is refused'
);

select is(
  (select array_agg(title order by sort_order) from public.trip_sections where trip_id = 'a0000000-0000-4000-8000-000000000000'),
  array['Old day 1', 'Old day 2'],
  'a refused replace leaves the trip as it was'
);

select throws_ok(
  $sql$select public.trip_replace_from_snapshot('0a000000-0000-4000-8000-000000000000',
    'a0000000-0000-4000-8000-000000000000', null, '{"places": []}'::jsonb, null)$sql$,
  'TR422', null, 'a snapshot without a trip is rejected'
);

select is(
  public.trip_replace_from_snapshot('0a000000-0000-4000-8000-000000000000',
    'a0000000-0000-4000-8000-000000000000', 1, (select snapshot from replacement), null),
  2::bigint,
  'replacing at the current revision returns the next revision'
);

select is(
  (select title || ' ' || start_date::text || ' ' || time_zone || ' ' || rents_car::text
   from public.trips where id = 'a0000000-0000-4000-8000-000000000000'),
  'Replaced trip 2027-03-01 Europe/Lisbon true',
  'the trip takes its fields from the file'
);

select is(
  (select workspace_id from public.trips where id = 'a0000000-0000-4000-8000-000000000000'),
  '0a000000-0000-4000-8000-000000000000'::uuid,
  'the trip keeps its id and workspace'
);

select is(
  (select array_agg(title order by sort_order) from public.trip_sections where trip_id = 'a0000000-0000-4000-8000-000000000000'),
  array['Lisbon'],
  'the old days are gone and the file''s days are in'
);

select is(
  (select count(*)::integer from public.itinerary_items where trip_id = 'a0000000-0000-4000-8000-000000000000' and title = 'Old entry'),
  0,
  'old timeline entries are gone'
);

select is(
  (select count(*)::integer from public.trip_private_details where trip_id = 'a0000000-0000-4000-8000-000000000000'),
  0,
  'old private details are gone'
);

select is(
  (select p.name from public.itinerary_item_places l join public.trip_places p on p.id = l.place_id
   where l.item_id = 'c0000000-0000-4000-8000-000000000007'),
  'New bakery',
  'the file''s entries keep their places'
);

select is(
  (select status::text from public.trip_todos where id = 'c0000000-0000-4000-8000-000000000009'),
  'done',
  'the file''s to-dos keep their completion'
);

select is(
  (select name from public.trip_places where trip_id = 'b0000000-0000-4000-8000-000000000000'),
  'Trip B place',
  'other trips are untouched'
);

select * from finish();

rollback;
