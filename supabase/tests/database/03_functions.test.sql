-- Trip functions: snapshots, create, change sets, to-do status, the
-- Highlights read path, delete and unlock throttling.
--
-- Trip A (dated) holds public and private content; trip B is another trip
-- whose ids must never be reachable through trip A.
begin;

create extension if not exists pgtap with schema extensions;

select plan(41);

insert into auth.users (id, email) values ('11111111-1111-4111-8111-111111111111', 'admin@example.test');

insert into public.trips (id, slug, title, start_date, end_date, time_zone) values
  ('a0000000-0000-4000-8000-000000000000', 'trip-a', 'Trip A', '2027-01-24', '2027-01-30', 'Pacific/Auckland'),
  ('b0000000-0000-4000-8000-000000000000', 'trip-b', 'Trip B', null, null, 'Europe/Bucharest');

insert into public.trip_places (id, trip_id, name) values
  ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'Harbour cafe'),
  ('b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'Old town');

insert into public.trip_accommodations (id, trip_id, name, reservation_url) values
  ('a0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'Lake lodge',
   'https://booking.example/reservation/SENTINEL-RESERVATION');

insert into public.trip_sections (id, trip_id, date, title, sort_order, booking_note) values
  ('a0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000000', '2027-01-24', 'Arrival', 1,
   'SENTINEL-BOOKING-NOTE');

insert into public.itinerary_items (id, trip_id, section_id, type, title, sort_order) values
  ('a0000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000000',
   'a0000000-0000-4000-8000-000000000005', 'meal', 'Lunch', 1);

insert into public.trip_booking_items (id, trip_id, section_id, name, status, detail, sort_order) values
  ('a0000000-0000-4000-8000-000000000007', 'a0000000-0000-4000-8000-000000000000',
   'a0000000-0000-4000-8000-000000000005', 'Boat', 'booked_paid', 'SENTINEL-REF-123', 1);

insert into public.trip_todo_categories (id, trip_id, title, sort_order) values
  ('a0000000-0000-4000-8000-000000000008', 'a0000000-0000-4000-8000-000000000000', 'Shared tasks', 1),
  ('a0000000-0000-4000-8000-000000000018', 'a0000000-0000-4000-8000-000000000000', 'Private tasks', 2);

insert into public.trip_todos (id, trip_id, category_id, title, sort_order, visibility) values
  ('a0000000-0000-4000-8000-000000000009', 'a0000000-0000-4000-8000-000000000000',
   'a0000000-0000-4000-8000-000000000008', 'Pack', 1, 'shareable'),
  ('a0000000-0000-4000-8000-000000000019', 'a0000000-0000-4000-8000-000000000000',
   'a0000000-0000-4000-8000-000000000018', 'SENTINEL-PRIVATE-TODO', 2, 'private'),
  ('b0000000-0000-4000-8000-000000000009', 'b0000000-0000-4000-8000-000000000000', null, 'Other trip task', 1, 'private');

insert into public.trip_notes (id, trip_id, text, sort_order, visibility) values
  ('a0000000-0000-4000-8000-000000000010', 'a0000000-0000-4000-8000-000000000000', 'Bring layers', 1, 'shareable'),
  ('a0000000-0000-4000-8000-000000000020', 'a0000000-0000-4000-8000-000000000000', 'SENTINEL-PRIVATE-NOTE', 2, 'private');

insert into public.trip_resources (id, trip_id, title, url, kind, sort_order) values
  ('a0000000-0000-4000-8000-000000000011', 'a0000000-0000-4000-8000-000000000000',
   'Drive folder', 'https://drive.google.com/drive/folders/SENTINEL-DRIVE', 'google_drive', 1);

insert into public.trip_private_details (id, trip_id, category, fields) values
  ('a0000000-0000-4000-8000-000000000012', 'a0000000-0000-4000-8000-000000000000', 'price', '{"amount": "SENTINEL-PRICE"}');

insert into public.trip_share_links (id, trip_id, name, access_level, enabled, password_hash) values
  ('a0000000-0000-4000-8000-000000000013', 'a0000000-0000-4000-8000-000000000000', 'Friends', 'highlights', true, 'hash');


-- ---------------------------------------------------------------------------
-- trip_snapshot
-- ---------------------------------------------------------------------------

select is(
  jsonb_array_length(public.trip_snapshot('a0000000-0000-4000-8000-000000000000') -> 'todos'),
  2,
  'the snapshot holds every to-do of the trip'
);

select ok(
  not (public.trip_snapshot('a0000000-0000-4000-8000-000000000000') ? 'share_links'),
  'the snapshot never includes share links'
);

select is(public.trip_snapshot('c9999999-0000-4000-8000-000000000000'), null, 'an unknown trip has no snapshot');


-- ---------------------------------------------------------------------------
-- trip_create_from_snapshot
-- ---------------------------------------------------------------------------

select is(
  public.trip_create_from_snapshot(
    $json${
      "trip": {"id": "c0000000-0000-4000-8000-000000000000", "slug": "created", "title": "Created",
               "start_date": "2027-03-01", "end_date": "2027-03-03", "time_zone": "Europe/Bucharest"},
      "places": [{"id": "c0000000-0000-4000-8000-000000000001", "name": "Square"}],
      "sections": [{"id": "c0000000-0000-4000-8000-000000000005", "date": "2027-03-01", "title": "Day 1", "sort_order": 1}],
      "todos": [{"id": "c0000000-0000-4000-8000-000000000009", "title": "Done task", "sort_order": 1, "status": "done",
                 "completed_at": "2027-01-01T00:00:00Z", "completed_by": "11111111-1111-4111-8111-111111111111"}]
    }$json$::jsonb,
    'e0000000-0000-4000-8000-000000000001',
    'import',
    '11111111-1111-4111-8111-111111111111'
  ),
  'c0000000-0000-4000-8000-000000000000'::uuid,
  'creating from a snapshot returns the new trip id'
);

select is(
  (select links from public.trip_places where id = 'c0000000-0000-4000-8000-000000000001'),
  '[]'::jsonb,
  'omitted snapshot columns take their defaults'
);

select is(
  (select completed_by from public.trip_todos where id = 'c0000000-0000-4000-8000-000000000009'),
  '11111111-1111-4111-8111-111111111111'::uuid,
  'completion attribution is kept when the user exists'
);

select is(
  public.trip_create_from_snapshot(
    '{"trip": {"id": "c1111111-0000-4000-8000-000000000000", "slug": "again", "title": "Again"}}'::jsonb,
    'e0000000-0000-4000-8000-000000000001',
    'import',
    '11111111-1111-4111-8111-111111111111'
  ),
  'c0000000-0000-4000-8000-000000000000'::uuid,
  'repeating an operation key returns the trip it already created'
);

select is(
  (select count(*)::integer from public.trips where id = 'c1111111-0000-4000-8000-000000000000'),
  0,
  'a repeated operation key creates nothing new'
);

select throws_ok(
  $sql$select public.trip_create_from_snapshot(
    '{"trip": {"id": "d0000000-0000-4000-8000-000000000000", "slug": "broken", "title": "Broken"},
      "places": [{"id": "d0000000-0000-4000-8000-000000000001", "name": "Kept?"}],
      "sections": [{"id": "d0000000-0000-4000-8000-000000000005", "title": "Day", "sort_order": 1,
                    "accommodation_id": "d0000000-0000-4000-8000-000000000002"}]}'::jsonb,
    'e0000000-0000-4000-8000-000000000002', 'import', null)$sql$,
  '23503', null, 'a snapshot with a dangling reference fails'
);

select is(
  (
    select (select count(*) from public.trips where id = 'd0000000-0000-4000-8000-000000000000')
      + (select count(*) from public.trip_places where id = 'd0000000-0000-4000-8000-000000000001')
      + (select count(*) from public.trip_operations where op_key = 'e0000000-0000-4000-8000-000000000002')
  )::integer,
  0,
  'a failed create leaves no trip, no rows and no operation record'
);


-- ---------------------------------------------------------------------------
-- trip_apply_changes
-- ---------------------------------------------------------------------------

select throws_ok(
  $sql$select public.trip_apply_changes('a0000000-0000-4000-8000-000000000000', 7, '[]'::jsonb, null)$sql$,
  'TR409', null, 'a stale trip revision is rejected'
);

select is(
  public.trip_apply_changes(
    'a0000000-0000-4000-8000-000000000000', 1,
    '[{"op": "upsert", "table": "trip_places", "row": {"id": "a0000000-0000-4000-8000-000000000021", "name": "Lookout", "kind": "attraction"}}]'::jsonb,
    null
  ),
  2::bigint,
  'applying a change set bumps the trip revision'
);

select is(
  (select kind::text from public.trip_places where id = 'a0000000-0000-4000-8000-000000000021'),
  'attraction',
  'an upsert of a new id inserts the row'
);

select is(
  public.trip_apply_changes(
    'a0000000-0000-4000-8000-000000000000', 2,
    '[{"op": "upsert", "table": "trip_places", "expectedVersion": 1, "row": {"id": "a0000000-0000-4000-8000-000000000001", "name": "Harbour cafe & bakery"}}]'::jsonb,
    null
  ),
  3::bigint,
  'an upsert of an existing id updates it'
);

select is(
  (select version from public.trip_places where id = 'a0000000-0000-4000-8000-000000000001'),
  2,
  'an update bumps the record version'
);

select throws_ok(
  $sql$select public.trip_apply_changes('a0000000-0000-4000-8000-000000000000', null,
    '[{"op": "upsert", "table": "trip_places", "expectedVersion": 1, "row": {"id": "a0000000-0000-4000-8000-000000000001", "name": "Stale"}}]'::jsonb, null)$sql$,
  'TR409', null, 'a stale record version is rejected'
);

select throws_ok(
  $sql$select public.trip_apply_changes('a0000000-0000-4000-8000-000000000000', null,
    '[{"op": "upsert", "table": "trip_places", "row": {"id": "b0000000-0000-4000-8000-000000000001", "name": "Hijacked"}}]'::jsonb, null)$sql$,
  'TR404', null, 'a record of another trip cannot be changed through this trip'
);

select throws_ok(
  $sql$select public.trip_apply_changes('a0000000-0000-4000-8000-000000000000', null,
    '[{"op": "delete", "table": "trip_todos", "id": "b0000000-0000-4000-8000-000000000009"}]'::jsonb, null)$sql$,
  'TR404', null, 'a record of another trip cannot be deleted through this trip'
);

select throws_ok(
  $sql$select public.trip_apply_changes('a0000000-0000-4000-8000-000000000000', null,
    '[{"op": "upsert", "table": "trip_todos", "row": {"id": "a0000000-0000-4000-8000-000000000009", "status": "done"}}]'::jsonb, null)$sql$,
  'TR422', null, 'change sets cannot set to-do status'
);

select throws_ok(
  $sql$select public.trip_apply_changes('a0000000-0000-4000-8000-000000000000', null,
    '[{"op": "upsert", "table": "trip_share_links", "row": {"id": "a0000000-0000-4000-8000-000000000013", "enabled": false}}]'::jsonb, null)$sql$,
  'TR422', null, 'change sets cannot touch share links'
);

select throws_ok(
  $sql$select public.trip_apply_changes('a0000000-0000-4000-8000-000000000000', null,
    '[{"op": "upsert", "table": "trip_places", "row": {"id": "a0000000-0000-4000-8000-000000000022", "name": "First"}},
      {"op": "upsert", "table": "trip_sections", "row": {"id": "a0000000-0000-4000-8000-000000000005", "date": "2027-05-01"}}]'::jsonb, null)$sql$,
  'TR422', null, 'a dated day outside the trip dates is rejected'
);

select is(
  (
    select (select revision from public.trips where id = 'a0000000-0000-4000-8000-000000000000')::integer
      + (select count(*) from public.trip_places where id = 'a0000000-0000-4000-8000-000000000022')::integer
  ),
  3,
  'a rejected change set changes nothing, not even its earlier operations'
);

select lives_ok(
  $sql$select public.trip_apply_changes('a0000000-0000-4000-8000-000000000000', 3,
    '[{"op": "upsert", "table": "itinerary_item_places", "row": {"item_id": "a0000000-0000-4000-8000-000000000006", "place_id": "a0000000-0000-4000-8000-000000000001"}}]'::jsonb, null)$sql$,
  'an itinerary item can be linked to a place of its trip'
);


-- ---------------------------------------------------------------------------
-- trip_set_todo_status
-- ---------------------------------------------------------------------------

select is(
  public.trip_set_todo_status('a0000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000009',
    'done', '11111111-1111-4111-8111-111111111111') ->> 'completed_by',
  '11111111-1111-4111-8111-111111111111',
  'ticking a to-do records who completed it'
);

select is(
  (select revision from public.trips where id = 'a0000000-0000-4000-8000-000000000000'),
  4::bigint,
  'ticking a to-do does not change the trip revision'
);

select is(
  public.trip_set_todo_status('a0000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000009',
    'open', null) ->> 'completed_at',
  null,
  'reopening a to-do clears its completion'
);

select throws_ok(
  $sql$select public.trip_set_todo_status('a0000000-0000-4000-8000-000000000000',
    'b0000000-0000-4000-8000-000000000009', 'done', null)$sql$,
  'TR404', null, 'a to-do of another trip cannot be ticked through this trip'
);


-- ---------------------------------------------------------------------------
-- highlights_trip_snapshot
-- ---------------------------------------------------------------------------

select is(
  jsonb_array_length(public.highlights_trip_snapshot('a0000000-0000-4000-8000-000000000000') -> 'todos'),
  1,
  'Highlights sees shareable to-dos only'
);

select is(
  jsonb_array_length(public.highlights_trip_snapshot('a0000000-0000-4000-8000-000000000000') -> 'todo_categories'),
  1,
  'Highlights sees no category that only holds private tasks'
);

select is(
  jsonb_array_length(public.highlights_trip_snapshot('a0000000-0000-4000-8000-000000000000') -> 'notes'),
  1,
  'Highlights sees shareable notes only'
);

select is(
  jsonb_array_length(public.highlights_trip_snapshot('a0000000-0000-4000-8000-000000000000') -> 'resources'),
  0,
  'Highlights sees no private resources'
);

select ok(
  public.highlights_trip_snapshot('a0000000-0000-4000-8000-000000000000')::text !~ 'SENTINEL',
  'no private value appears anywhere in the Highlights snapshot'
);

select ok(
  not (public.highlights_trip_snapshot('a0000000-0000-4000-8000-000000000000') ?| array['private_details', 'share_links']),
  'the Highlights snapshot has no private details or share links'
);

select ok(
  public.trip_snapshot('a0000000-0000-4000-8000-000000000000')::text ~ 'SENTINEL-PRICE',
  'the full snapshot still holds private values'
);


-- ---------------------------------------------------------------------------
-- share links and throttling
-- ---------------------------------------------------------------------------

select is(
  (select trip_id from public.share_link_lookup('a0000000-0000-4000-8000-000000000013')),
  'a0000000-0000-4000-8000-000000000000'::uuid,
  'a share link resolves to its own trip'
);

select ok(public.share_attempt_hit('link:test', 900, 2), 'first unlock attempt is allowed');
select ok(public.share_attempt_hit('link:test', 900, 2), 'second unlock attempt is allowed');
select ok(not public.share_attempt_hit('link:test', 900, 2), 'third unlock attempt in the window is refused');


-- ---------------------------------------------------------------------------
-- trip_delete
-- ---------------------------------------------------------------------------

select throws_ok(
  $sql$select public.trip_delete('a0000000-0000-4000-8000-000000000000', 1)$sql$,
  'TR409', null, 'deleting with a stale revision is rejected'
);

select lives_ok(
  $sql$select public.trip_delete('a0000000-0000-4000-8000-000000000000', 4)$sql$,
  'deleting with the current revision succeeds'
);

select is(
  (select count(*)::integer from public.share_link_lookup('a0000000-0000-4000-8000-000000000013')),
  0,
  'deleting a trip removes its share links'
);

select * from finish();

rollback;
