-- Trip functions: tenancy, snapshots, create, change sets, to-do status, the
-- Highlights read path, day weather places, car rentals, delete and unlock
-- throttling.
--
-- Workspace A holds trip A (dated, with public and private content) and trip
-- B. Workspace B holds trip X. Nothing of trip B may be reachable through
-- trip A, and nothing of workspace B through workspace A.
begin;

create extension if not exists pgtap with schema extensions;

select plan(80);

insert into auth.users (id, email) values ('11111111-1111-4111-8111-111111111111', 'owner@example.test');

insert into public.workspaces (id, name) values
  ('0a000000-0000-4000-8000-000000000000', 'Workspace A'),
  ('0b000000-0000-4000-8000-000000000000', 'Workspace B');

insert into public.trips (id, workspace_id, slug, title, start_date, end_date, time_zone) values
  ('a0000000-0000-4000-8000-000000000000', '0a000000-0000-4000-8000-000000000000', 'trip-a', 'Trip A',
   '2027-01-24', '2027-01-30', 'Pacific/Auckland'),
  ('b0000000-0000-4000-8000-000000000000', '0a000000-0000-4000-8000-000000000000', 'trip-b', 'Trip B',
   null, null, 'Europe/Bucharest'),
  ('f0000000-0000-4000-8000-000000000000', '0b000000-0000-4000-8000-000000000000', 'trip-x', 'Trip X',
   null, null, 'UTC');

insert into public.trip_places (id, trip_id, name) values
  ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'Harbour cafe'),
  ('b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'Old town');

insert into public.trip_accommodations (id, trip_id, name, reservation_url) values
  ('a0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'Lake lodge',
   'https://booking.example/reservation/SENTINEL-RESERVATION');

insert into public.trip_sections (id, trip_id, date, title, sort_order, booking_note) values
  ('a0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000000', '2027-01-24', 'Arrival', 1,
   'SENTINEL-BOOKING-NOTE'),
  ('a0000000-0000-4000-8000-000000000015', 'a0000000-0000-4000-8000-000000000000', '2027-01-25', 'Lake day', 2, null),
  ('b0000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000000', null, 'Ideas', 1, null);

insert into public.itinerary_items (id, trip_id, section_id, type, title, sort_order) values
  ('a0000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000000',
   'a0000000-0000-4000-8000-000000000005', 'meal', 'Lunch', 1),
  ('b0000000-0000-4000-8000-000000000006', 'b0000000-0000-4000-8000-000000000000',
   'b0000000-0000-4000-8000-000000000005', 'activity', 'Museum', 1);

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
  ('b0000000-0000-4000-8000-000000000009', 'b0000000-0000-4000-8000-000000000000', null, 'Other trip task', 1, 'private'),
  ('f0000000-0000-4000-8000-000000000009', 'f0000000-0000-4000-8000-000000000000', null, 'Other workspace task', 1, 'private');

insert into public.trip_notes (id, trip_id, section_id, item_id, text, sort_order, visibility) values
  ('a0000000-0000-4000-8000-000000000010', 'a0000000-0000-4000-8000-000000000000', null, null, 'Bring layers', 1, 'shareable'),
  ('a0000000-0000-4000-8000-000000000020', 'a0000000-0000-4000-8000-000000000000', null, null, 'SENTINEL-PRIVATE-NOTE', 2, 'private'),
  ('a0000000-0000-4000-8000-000000000030', 'a0000000-0000-4000-8000-000000000000',
   'a0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000006', 'Book a table', 1, 'shareable');

insert into public.trip_resources (id, trip_id, title, url, kind, sort_order, visibility) values
  ('a0000000-0000-4000-8000-000000000011', 'a0000000-0000-4000-8000-000000000000',
   'Drive folder', 'https://drive.google.com/drive/folders/SENTINEL-DRIVE', 'google_drive', 1, 'shareable');

insert into public.trip_private_details (id, trip_id, category, fields) values
  ('a0000000-0000-4000-8000-000000000012', 'a0000000-0000-4000-8000-000000000000', 'price', '{"amount": "SENTINEL-PRICE"}');

insert into public.trip_share_links (id, trip_id, name, access_level, enabled, password_hash) values
  ('a0000000-0000-4000-8000-000000000013', 'a0000000-0000-4000-8000-000000000000', 'Friends', 'highlights', true, 'hash');


-- ---------------------------------------------------------------------------
-- Tenancy: another workspace's trip behaves as if it did not exist
-- ---------------------------------------------------------------------------

select is(
  public.trip_snapshot('0b000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000'),
  null,
  'a trip has no snapshot from another workspace'
);

select throws_ok(
  $sql$select public.trip_apply_changes('0b000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
    null, '[]'::jsonb, null)$sql$,
  'TR404', null, 'a trip cannot be changed from another workspace'
);

select throws_ok(
  $sql$select public.trip_set_todo_status('0b000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
    'a0000000-0000-4000-8000-000000000009', 'done', null)$sql$,
  'TR404', null, 'a to-do cannot be ticked from another workspace'
);

select throws_ok(
  $sql$select public.trip_delete('0b000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', null)$sql$,
  'TR404', null, 'a trip cannot be deleted from another workspace'
);

select is(
  (select workspace_id from public.share_link_lookup('a0000000-0000-4000-8000-000000000013')),
  '0a000000-0000-4000-8000-000000000000'::uuid,
  'a share link resolves to its trip and workspace'
);


-- ---------------------------------------------------------------------------
-- trip_snapshot
-- ---------------------------------------------------------------------------

select is(
  jsonb_array_length(public.trip_snapshot('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000') -> 'todos'),
  2,
  'the snapshot holds every to-do of the trip'
);

select ok(
  not (public.trip_snapshot('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000') ? 'share_links'),
  'the snapshot never includes share links'
);

select is(
  public.trip_snapshot('0a000000-0000-4000-8000-000000000000', 'c9999999-0000-4000-8000-000000000000'),
  null,
  'an unknown trip has no snapshot'
);


-- ---------------------------------------------------------------------------
-- trip_create_from_snapshot
-- ---------------------------------------------------------------------------

select is(
  public.trip_create_from_snapshot(
    '0a000000-0000-4000-8000-000000000000',
    $json${
      "trip": {"id": "c0000000-0000-4000-8000-000000000000", "slug": "created", "title": "Created",
               "start_date": "2027-03-01", "end_date": "2027-03-03", "time_zone": "Europe/Bucharest"},
      "places": [{"id": "c0000000-0000-4000-8000-000000000001", "name": "Square"}],
      "sections": [{"id": "c0000000-0000-4000-8000-000000000005", "date": "2027-03-01", "title": "Day 1", "sort_order": 1}],
      "todos": [{"id": "c0000000-0000-4000-8000-000000000009", "title": "Done task", "sort_order": 1, "status": "done",
                 "completed_at": "2027-01-01T00:00:00Z", "completed_by": "11111111-1111-4111-8111-111111111111"}],
      "private_details": [{"id": "c0000000-0000-4000-8000-000000000012", "category": "price", "fields": {"amount": 1}}]
    }$json$::jsonb,
    'e0000000-0000-4000-8000-000000000001',
    'import',
    '11111111-1111-4111-8111-111111111111'
  ),
  'c0000000-0000-4000-8000-000000000000'::uuid,
  'creating from a snapshot returns the new trip id'
);

select is(
  (select workspace_id from public.trips where id = 'c0000000-0000-4000-8000-000000000000'),
  '0a000000-0000-4000-8000-000000000000'::uuid,
  'the new trip belongs to the workspace it was created in'
);

select is(
  (select links from public.trip_places where id = 'c0000000-0000-4000-8000-000000000001'),
  '[]'::jsonb,
  'omitted snapshot columns take their defaults'
);

select is(
  (select sort_order from public.trip_private_details where id = 'c0000000-0000-4000-8000-000000000012'),
  0,
  'a private detail without sort order gets the default'
);

select is(
  (select completed_by from public.trip_todos where id = 'c0000000-0000-4000-8000-000000000009'),
  '11111111-1111-4111-8111-111111111111'::uuid,
  'completion attribution is kept when the user exists'
);

select is(
  public.trip_create_from_snapshot(
    '0a000000-0000-4000-8000-000000000000',
    '{"trip": {"id": "c1111111-0000-4000-8000-000000000000", "slug": "again", "title": "Again"}}'::jsonb,
    'e0000000-0000-4000-8000-000000000001', 'import', null
  ),
  'c0000000-0000-4000-8000-000000000000'::uuid,
  'repeating an operation key returns the trip it already created'
);

select throws_ok(
  $sql$select public.trip_create_from_snapshot('0a000000-0000-4000-8000-000000000000',
    '{"trip": {"id": "c2222222-0000-4000-8000-000000000000", "slug": "dup", "title": "Dup"}}'::jsonb,
    'e0000000-0000-4000-8000-000000000001', 'duplicate', null)$sql$,
  'TR409', null, 'an operation key cannot be reused for another kind of operation'
);

select is(
  public.trip_create_from_snapshot(
    '0b000000-0000-4000-8000-000000000000',
    '{"trip": {"id": "c3333333-0000-4000-8000-000000000000", "slug": "other", "title": "Other"}}'::jsonb,
    'e0000000-0000-4000-8000-000000000001', 'import', null
  ),
  'c3333333-0000-4000-8000-000000000000'::uuid,
  'the same operation key in another workspace is a separate operation'
);

select is(
  (select count(*)::integer from public.trips where id in ('c1111111-0000-4000-8000-000000000000', 'c2222222-0000-4000-8000-000000000000')),
  0,
  'repeated or conflicting operation keys create nothing new'
);

select throws_ok(
  $sql$select public.trip_create_from_snapshot('0a000000-0000-4000-8000-000000000000',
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
  $sql$select public.trip_apply_changes('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
    7, '[]'::jsonb, null)$sql$,
  'TR409', null, 'a stale trip revision is rejected'
);

select is(
  public.trip_apply_changes(
    '0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', 1,
    '[{"op": "insert", "table": "trip_places", "row": {"id": "a0000000-0000-4000-8000-000000000021", "name": "Lookout", "kind": "attraction"}}]'::jsonb,
    null
  ),
  2::bigint,
  'applying a change set bumps the trip revision'
);

select is(
  (select kind::text from public.trip_places where id = 'a0000000-0000-4000-8000-000000000021'),
  'attraction',
  'an insert creates the row'
);

select throws_ok(
  $sql$select public.trip_apply_changes('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', null,
    '[{"op": "insert", "table": "trip_places", "row": {"id": "a0000000-0000-4000-8000-000000000001", "name": "Overwrite?"}}]'::jsonb, null)$sql$,
  'TR409', null, 'an insert never overwrites an existing record'
);

select is(
  public.trip_apply_changes(
    '0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', 2,
    '[{"op": "update", "table": "trip_places", "expectedVersion": 1, "row": {"id": "a0000000-0000-4000-8000-000000000001", "name": "Harbour cafe & bakery"}}]'::jsonb,
    null
  ),
  3::bigint,
  'an update changes an existing record'
);

select is(
  (select version from public.trip_places where id = 'a0000000-0000-4000-8000-000000000001'),
  2,
  'an update bumps the record version'
);

select throws_ok(
  $sql$select public.trip_apply_changes('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', null,
    '[{"op": "update", "table": "trip_places", "expectedVersion": 1, "row": {"id": "a0000000-0000-4000-8000-000000000001", "name": "Stale"}}]'::jsonb, null)$sql$,
  'TR409', null, 'a stale record version is rejected'
);

select throws_ok(
  $sql$select public.trip_apply_changes('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', null,
    '[{"op": "update", "table": "trip_places", "row": {"id": "a0000000-0000-4000-8000-000000000099", "name": "Ghost"}}]'::jsonb, null)$sql$,
  'TR404', null, 'an update never brings back a deleted or unknown record'
);

select throws_ok(
  $sql$select public.trip_apply_changes('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', null,
    '[{"op": "update", "table": "trip_places", "row": {"id": "b0000000-0000-4000-8000-000000000001", "name": "Hijacked"}}]'::jsonb, null)$sql$,
  'TR404', null, 'a record of another trip cannot be changed through this trip'
);

select throws_ok(
  $sql$select public.trip_apply_changes('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', null,
    '[{"op": "delete", "table": "trip_todos", "id": "b0000000-0000-4000-8000-000000000009"}]'::jsonb, null)$sql$,
  'TR404', null, 'a record of another trip cannot be deleted through this trip'
);

select throws_ok(
  $sql$select public.trip_apply_changes('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', null,
    '[{"op": "update", "table": "trip_todos", "row": {"id": "a0000000-0000-4000-8000-000000000009", "status": "done"}}]'::jsonb, null)$sql$,
  'TR422', null, 'change sets cannot set to-do status'
);

select throws_ok(
  $sql$select public.trip_apply_changes('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', null,
    '[{"op": "update", "table": "trip_share_links", "row": {"id": "a0000000-0000-4000-8000-000000000013", "enabled": false}}]'::jsonb, null)$sql$,
  'TR422', null, 'change sets cannot touch share links'
);

select throws_ok(
  $sql$select public.trip_apply_changes('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', null,
    '[{"op": "upsert", "table": "trip_places", "row": {"id": "a0000000-0000-4000-8000-000000000031", "name": "Old style"}}]'::jsonb, null)$sql$,
  'TR422', null, 'the old ambiguous upsert operation is gone'
);

select throws_ok(
  $sql$select public.trip_apply_changes('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', null,
    '[{"op": "insert", "table": "trip_places", "row": {"id": "a0000000-0000-4000-8000-000000000022", "name": "First"}},
      {"op": "update", "table": "trip_sections", "row": {"id": "a0000000-0000-4000-8000-000000000005", "date": "2027-05-01"}}]'::jsonb, null)$sql$,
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
  $sql$select public.trip_apply_changes('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', 3,
    '[{"op": "insert", "table": "itinerary_item_places", "row": {"item_id": "a0000000-0000-4000-8000-000000000006", "place_id": "a0000000-0000-4000-8000-000000000001"}}]'::jsonb, null)$sql$,
  'an itinerary item can be linked to a place of its trip'
);

select throws_ok(
  $sql$select public.trip_apply_changes('0a000000-0000-4000-8000-000000000000', 'b0000000-0000-4000-8000-000000000000', null,
    '[{"op": "insert", "table": "itinerary_item_places", "row": {"item_id": "a0000000-0000-4000-8000-000000000006", "place_id": "a0000000-0000-4000-8000-000000000001"}}]'::jsonb, null)$sql$,
  null, 'an existing link of another trip cannot be touched through this trip'
);

select throws_ok(
  $sql$select public.trip_apply_changes('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', null,
    '[{"op": "delete", "table": "itinerary_item_places", "row": {"item_id": "a0000000-0000-4000-8000-000000000006", "place_id": "a0000000-0000-4000-8000-000000000021"}}]'::jsonb, null)$sql$,
  'TR404', null, 'unlinking a link that does not exist fails'
);

select lives_ok(
  $sql$select public.trip_apply_changes('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', 4,
    '[{"op": "update", "table": "itinerary_items", "row": {"id": "a0000000-0000-4000-8000-000000000006", "section_id": "a0000000-0000-4000-8000-000000000015"}}]'::jsonb, null)$sql$,
  'an item with notes can move to another day'
);

select is(
  (select section_id from public.trip_notes where id = 'a0000000-0000-4000-8000-000000000030'),
  'a0000000-0000-4000-8000-000000000015'::uuid,
  'the item''s notes move with it'
);


-- ---------------------------------------------------------------------------
-- trip_set_todo_status
-- ---------------------------------------------------------------------------

select is(
  public.trip_set_todo_status('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
    'a0000000-0000-4000-8000-000000000009', 'done', '11111111-1111-4111-8111-111111111111') ->> 'completed_by',
  '11111111-1111-4111-8111-111111111111',
  'ticking a to-do records who completed it'
);

select is(
  (
    select (r ->> 'version')::integer = d.version and r ->> 'completed_by' = '11111111-1111-4111-8111-111111111111'
    from public.trip_todos d,
      lateral (select public.trip_set_todo_status('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
        'a0000000-0000-4000-8000-000000000009', 'done', null) as r) as tick
    where d.id = 'a0000000-0000-4000-8000-000000000009'
  ),
  true,
  'ticking a done to-do again changes nothing: same version, same completer'
);

select is(
  (select revision from public.trips where id = 'a0000000-0000-4000-8000-000000000000'),
  5::bigint,
  'ticking a to-do does not change the trip revision'
);

select is(
  public.trip_set_todo_status('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
    'a0000000-0000-4000-8000-000000000009', 'open', null) ->> 'completed_at',
  null,
  'reopening a to-do clears its completion'
);

select throws_ok(
  $sql$select public.trip_set_todo_status('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
    'b0000000-0000-4000-8000-000000000009', 'done', null)$sql$,
  'TR404', null, 'a to-do of another trip cannot be ticked through this trip'
);


-- ---------------------------------------------------------------------------
-- highlights_trip_snapshot
-- ---------------------------------------------------------------------------

select is(
  jsonb_array_length(public.highlights_trip_snapshot('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000') -> 'todos'),
  1,
  'Highlights sees shareable to-dos only'
);

select is(
  jsonb_array_length(public.highlights_trip_snapshot('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000') -> 'todo_categories'),
  1,
  'Highlights sees no category that only holds private tasks'
);

select is(
  jsonb_array_length(public.highlights_trip_snapshot('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000') -> 'notes'),
  2,
  'Highlights sees shareable notes only'
);

select ok(
  (select bool_and(x ->> 'visibility' = 'shareable')
   from jsonb_array_elements(
     (public.highlights_trip_snapshot('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000') -> 'todos')
     || (public.highlights_trip_snapshot('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000') -> 'notes')
   ) as x),
  'Highlights returns the visibility of to-dos and notes, so the projection keeps them'
);

select is(
  public.highlights_trip_snapshot('0b000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000'),
  null,
  'another workspace cannot read a trip through the Highlights path'
);

select ok(
  not (public.highlights_trip_snapshot('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000') ?| array['resources', 'private_details', 'share_links']),
  'Highlights never includes resources, private details or share links, even shareable resources'
);

select ok(
  public.highlights_trip_snapshot('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000')::text !~ 'SENTINEL',
  'no private value appears anywhere in the Highlights snapshot'
);

select ok(
  public.highlights_trip_snapshot('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000') -> 'trip' ? 'countries',
  'Highlights shows the countries a trip visits'
);

select ok(
  public.trip_snapshot('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000')::text ~ 'SENTINEL-PRICE',
  'the full snapshot still holds private values'
);


-- ---------------------------------------------------------------------------
-- Day weather places (trip W in workspace A: 11 places, one undated day)
-- ---------------------------------------------------------------------------

select is(
  public.trip_create_from_snapshot(
    '0a000000-0000-4000-8000-000000000000',
    jsonb_build_object(
      'trip', '{"id": "c5000000-0000-4000-8000-000000000000", "slug": "weather", "title": "Weather"}'::jsonb,
      'places', (
        select jsonb_agg(jsonb_build_object('id', format('c5000000-0000-4000-8000-%s', lpad(n::text, 12, '0')), 'name', 'Town ' || n))
        from generate_series(101, 111) as n
      ),
      'sections', '[{"id": "c5000000-0000-4000-8000-000000000005", "title": "Ideas", "sort_order": 1}]'::jsonb,
      'section_weather_places', '[
        {"section_id": "c5000000-0000-4000-8000-000000000005", "place_id": "c5000000-0000-4000-8000-000000000102", "sort_order": 0},
        {"section_id": "c5000000-0000-4000-8000-000000000005", "place_id": "c5000000-0000-4000-8000-000000000101", "sort_order": 1}
      ]'::jsonb
    ),
    'e0000000-0000-4000-8000-000000000003', 'import', null
  ),
  'c5000000-0000-4000-8000-000000000000'::uuid,
  'a trip is created from a snapshot with its days'' weather places'
);

select is(
  (select array_agg(x ->> 'place_id' order by i)
   from jsonb_array_elements(public.trip_snapshot('0a000000-0000-4000-8000-000000000000', 'c5000000-0000-4000-8000-000000000000')
     -> 'section_weather_places') with ordinality as w(x, i)),
  array['c5000000-0000-4000-8000-000000000102', 'c5000000-0000-4000-8000-000000000101'],
  'the snapshot returns a day''s weather places in their order, as they were created'
);

select is(
  (select array_agg(x ->> 'place_id' order by i)
   from jsonb_array_elements(public.highlights_trip_snapshot('0a000000-0000-4000-8000-000000000000', 'c5000000-0000-4000-8000-000000000000')
     -> 'section_weather_places') with ordinality as w(x, i)),
  array['c5000000-0000-4000-8000-000000000102', 'c5000000-0000-4000-8000-000000000101'],
  'Highlights shows a day''s weather places, in order'
);

select throws_ok(
  $sql$select public.trip_apply_changes('0a000000-0000-4000-8000-000000000000', 'c5000000-0000-4000-8000-000000000000', null,
    (select jsonb_agg(jsonb_build_object('op', 'insert', 'table', 'trip_section_weather_places', 'row', jsonb_build_object(
       'section_id', 'c5000000-0000-4000-8000-000000000005',
       'place_id', format('c5000000-0000-4000-8000-%s', lpad(n::text, 12, '0')), 'sort_order', n)))
     from generate_series(103, 111) as n), null)$sql$,
  'TR422', null, 'an 11th weather place for a day is rejected'
);

select lives_ok(
  $sql$select public.trip_apply_changes('0a000000-0000-4000-8000-000000000000', 'c5000000-0000-4000-8000-000000000000', null,
    (select jsonb_agg(jsonb_build_object('op', 'insert', 'table', 'trip_section_weather_places', 'row', jsonb_build_object(
       'section_id', 'c5000000-0000-4000-8000-000000000005',
       'place_id', format('c5000000-0000-4000-8000-%s', lpad(n::text, 12, '0')), 'sort_order', n)))
     from generate_series(103, 110) as n), null)$sql$,
  'a day can have ten weather places'
);

select is(
  (select count(*)::integer from public.trip_section_weather_places where section_id = 'c5000000-0000-4000-8000-000000000005'),
  10,
  'the rejected change set added nothing; the accepted one added its links'
);

select throws_ok(
  $sql$select public.trip_apply_changes('0a000000-0000-4000-8000-000000000000', 'c5000000-0000-4000-8000-000000000000', null,
    '[{"op": "delete", "table": "trip_section_weather_places", "row": {"section_id": "c5000000-0000-4000-8000-000000000005", "place_id": "c5000000-0000-4000-8000-000000000101"}},
      {"op": "insert", "table": "trip_section_weather_places", "row": {"section_id": "c5000000-0000-4000-8000-000000000005", "place_id": "a0000000-0000-4000-8000-000000000001"}}]'::jsonb, null)$sql$,
  '23503', null, 'a day cannot show the weather of a place of another trip'
);

select lives_ok(
  $sql$select public.trip_apply_changes('0a000000-0000-4000-8000-000000000000', 'c5000000-0000-4000-8000-000000000000', null,
    '[{"op": "insert", "table": "trip_section_weather_places", "row": {"section_id": "c5000000-0000-4000-8000-000000000005", "place_id": "c5000000-0000-4000-8000-000000000101", "sort_order": -1}}]'::jsonb, null)$sql$,
  'linking an already linked weather place re-orders it'
);

select is(
  (select place_id from public.trip_section_weather_places
   where section_id = 'c5000000-0000-4000-8000-000000000005' order by sort_order limit 1),
  'c5000000-0000-4000-8000-000000000101'::uuid,
  'the re-ordered weather place comes first'
);

select throws_ok(
  $sql$select public.trip_apply_changes('0a000000-0000-4000-8000-000000000000', 'c5000000-0000-4000-8000-000000000000', null,
    '[{"op": "delete", "table": "trip_section_weather_places", "row": {"section_id": "c5000000-0000-4000-8000-000000000005", "place_id": "c5000000-0000-4000-8000-000000000111"}}]'::jsonb, null)$sql$,
  'TR404', null, 'unlinking a weather place that is not linked fails'
);


-- ---------------------------------------------------------------------------
-- Car rentals (trip R in workspace A: one place, one rental with private
-- fields and a private detail, one item with a Google place id)
-- ---------------------------------------------------------------------------

select is(
  public.trip_create_from_snapshot(
    '0a000000-0000-4000-8000-000000000000',
    $json${
      "trip": {"id": "c6000000-0000-4000-8000-000000000000", "slug": "rental", "title": "Rental",
               "start_date": "2027-03-01", "end_date": "2027-03-03", "rents_car": true},
      "places": [{"id": "c6000000-0000-4000-8000-000000000001", "name": "Airport", "kind": "airport"}],
      "car_rentals": [{"id": "c6000000-0000-4000-8000-000000000014", "company": "Lakes Car Hire",
                       "vehicle": "Compact SUV or similar",
                       "pick_up_date": "2027-03-01", "pick_up_time": "13:50",
                       "pick_up_place_id": "c6000000-0000-4000-8000-000000000001",
                       "drop_off_date": "2027-03-03", "drop_off_time": "10:00", "drop_off_location": "Depot",
                       "status": "booked", "notes": "SENTINEL-CAR-NOTE",
                       "links": [{"url": "https://maps.example.test/depot"}],
                       "reservation_url": "https://booking.example.test/SENTINEL-CAR-RESERVATION"}],
      "sections": [{"id": "c6000000-0000-4000-8000-000000000005", "date": "2027-03-01", "title": "Pick-up", "sort_order": 1}],
      "items": [{"id": "c6000000-0000-4000-8000-000000000006", "section_id": "c6000000-0000-4000-8000-000000000005",
                 "type": "activity", "title": "Cave", "sort_order": 1, "google_place_id": "ChIJ-example-cave"}],
      "private_details": [{"id": "c6000000-0000-4000-8000-000000000012", "category": "booking_reference",
                           "fields": {"reference": "SENTINEL-CAR-REF"},
                           "car_rental_id": "c6000000-0000-4000-8000-000000000014"}]
    }$json$::jsonb,
    'e0000000-0000-4000-8000-000000000004', 'import', null
  ),
  'c6000000-0000-4000-8000-000000000000'::uuid,
  'a trip is created from a snapshot with a car rental and a private detail on it'
);

select ok(
  (public.trip_snapshot('0a000000-0000-4000-8000-000000000000', 'c6000000-0000-4000-8000-000000000000') -> 'trip' -> 'rents_car')
    = 'true'::jsonb,
  'the snapshot keeps that the trip rents a car'
);

select ok(
  (public.trip_snapshot('0a000000-0000-4000-8000-000000000000', 'c6000000-0000-4000-8000-000000000000') -> 'car_rentals' -> 0)
    @> $json${"id": "c6000000-0000-4000-8000-000000000014", "company": "Lakes Car Hire", "vehicle": "Compact SUV or similar",
              "pick_up_date": "2027-03-01", "pick_up_time": "13:50:00",
              "pick_up_place_id": "c6000000-0000-4000-8000-000000000001",
              "drop_off_date": "2027-03-03", "drop_off_time": "10:00:00", "drop_off_location": "Depot",
              "status": "booked", "notes": "SENTINEL-CAR-NOTE", "sort_order": 0, "version": 1,
              "reservation_url": "https://booking.example.test/SENTINEL-CAR-RESERVATION"}$json$::jsonb,
  'the snapshot returns the rental as it was created, private fields included'
);

select is(
  public.trip_snapshot('0a000000-0000-4000-8000-000000000000', 'c6000000-0000-4000-8000-000000000000')
    -> 'private_details' -> 0 ->> 'car_rental_id',
  'c6000000-0000-4000-8000-000000000014',
  'a private detail keeps its car rental target'
);

select ok(
  (public.highlights_trip_snapshot('0a000000-0000-4000-8000-000000000000', 'c6000000-0000-4000-8000-000000000000') -> 'trip' -> 'rents_car')
    = 'true'::jsonb,
  'Highlights shows that the trip rents a car'
);

select ok(
  (public.highlights_trip_snapshot('0a000000-0000-4000-8000-000000000000', 'c6000000-0000-4000-8000-000000000000') -> 'car_rentals' -> 0)
    @> $json${"id": "c6000000-0000-4000-8000-000000000014", "company": "Lakes Car Hire", "vehicle": "Compact SUV or similar",
              "pick_up_date": "2027-03-01", "pick_up_place_id": "c6000000-0000-4000-8000-000000000001",
              "drop_off_date": "2027-03-03", "drop_off_location": "Depot",
              "links": [{"url": "https://maps.example.test/depot"}]}$json$::jsonb,
  'Highlights shows the rental''s shareable columns'
);

select ok(
  not ((public.highlights_trip_snapshot('0a000000-0000-4000-8000-000000000000', 'c6000000-0000-4000-8000-000000000000') -> 'car_rentals' -> 0)
    ?| array['reservation_url', 'notes', 'status']),
  'Highlights never shows a rental''s reservation link, notes or status'
);

select ok(
  public.highlights_trip_snapshot('0a000000-0000-4000-8000-000000000000', 'c6000000-0000-4000-8000-000000000000')::text !~ 'SENTINEL',
  'no private rental value appears anywhere in the Highlights snapshot'
);

select is(
  public.highlights_trip_snapshot('0a000000-0000-4000-8000-000000000000', 'c6000000-0000-4000-8000-000000000000')
    -> 'items' -> 0 ->> 'google_place_id',
  'ChIJ-example-cave',
  'Highlights shows an item''s Google place id'
);

select lives_ok(
  $sql$select public.trip_apply_changes('0a000000-0000-4000-8000-000000000000', 'c6000000-0000-4000-8000-000000000000', null,
    '[{"op": "update", "table": "trip_car_rentals", "expectedVersion": 1,
       "row": {"id": "c6000000-0000-4000-8000-000000000014", "vehicle": "Small hatchback"}},
      {"op": "update", "table": "trips", "row": {"rents_car": false}}]'::jsonb, null)$sql$,
  'a change set edits a rental and the trip''s rents_car'
);

select is(
  (select format('%s v%s, rents_car %s', r.vehicle, r.version, t.rents_car)
   from public.trip_car_rentals r join public.trips t on t.id = r.trip_id
   where r.id = 'c6000000-0000-4000-8000-000000000014'),
  'Small hatchback v2, rents_car f',
  'the edited rental has a new version and the trip no longer rents a car'
);


-- ---------------------------------------------------------------------------
-- throttling and delete
-- ---------------------------------------------------------------------------

select ok(public.share_attempt_hit('link:test', 900, 2), 'first unlock attempt is allowed');
select ok(public.share_attempt_hit('link:test', 900, 2), 'second unlock attempt is allowed');
select ok(not public.share_attempt_hit('link:test', 900, 2), 'third unlock attempt in the window is refused');

select throws_ok(
  $sql$select public.trip_delete('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', 1)$sql$,
  'TR409', null, 'deleting with a stale revision is rejected'
);

select lives_ok(
  $sql$select public.trip_delete('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', 5)$sql$,
  'deleting with the current revision succeeds'
);

select is(
  (select count(*)::integer from public.share_link_lookup('a0000000-0000-4000-8000-000000000013')),
  0,
  'deleting a trip removes its share links'
);

select * from finish();

rollback;
