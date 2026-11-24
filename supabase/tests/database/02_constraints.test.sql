-- Same-trip foreign keys, table checks and cascades.
--
-- Fixture: trip A (dated, Pacific/Auckland) and trip B (undated), each with
-- one record of every kind. Ids end in the same two digits per kind:
-- 01 place, 02 accommodation, 03 driving plan, 04 stop, 05 section, 06 item,
-- 07 booking item, 08 to-do category, 09 to-do, 10 note, 11 resource,
-- 12 private detail, 13 share link, 14 car rental.
begin;

create extension if not exists pgtap with schema extensions;

select plan(58);

insert into public.workspaces (id, name) values ('0a000000-0000-4000-8000-000000000000', 'Workspace');

insert into public.trips (id, workspace_id, slug, title, start_date, end_date, time_zone) values
  ('a0000000-0000-4000-8000-000000000000', '0a000000-0000-4000-8000-000000000000', 'trip-a', 'Trip A',
   '2027-01-24', '2027-01-30', 'Pacific/Auckland'),
  ('b0000000-0000-4000-8000-000000000000', '0a000000-0000-4000-8000-000000000000', 'trip-b', 'Trip B',
   null, null, 'Europe/Bucharest');

insert into public.trip_places (id, trip_id, name, kind) values
  ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'Harbour cafe', 'cafe'),
  ('b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'Old town', 'attraction');

insert into public.trip_accommodations (id, trip_id, name) values
  ('a0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'Lake lodge'),
  ('b0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000000', 'City hotel');

insert into public.trip_driving_plans (id, trip_id, title) values
  ('a0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'Coast drive'),
  ('b0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000000', 'Hill drive');

insert into public.trip_driving_stops (id, trip_id, plan_id, sort_order, label) values
  ('a0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000000',
   'a0000000-0000-4000-8000-000000000003', 1, 'Lookout'),
  ('b0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000000',
   'b0000000-0000-4000-8000-000000000003', 1, 'Pass');

insert into public.trip_car_rentals (id, trip_id, company, pick_up_date, pick_up_place_id, drop_off_date) values
  ('a0000000-0000-4000-8000-000000000014', 'a0000000-0000-4000-8000-000000000000', 'Lakes Car Hire',
   '2027-01-24', 'a0000000-0000-4000-8000-000000000001', '2027-01-30'),
  ('b0000000-0000-4000-8000-000000000014', 'b0000000-0000-4000-8000-000000000000', 'City Cars',
   '2027-05-01', 'b0000000-0000-4000-8000-000000000001', '2027-05-03');

insert into public.trip_sections (id, trip_id, date, title, sort_order) values
  ('a0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000000', '2027-01-24', 'Arrival', 1),
  ('b0000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000000', null, 'Ideas', 1);

insert into public.itinerary_items (id, trip_id, section_id, type, title, sort_order) values
  ('a0000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000000',
   'a0000000-0000-4000-8000-000000000005', 'activity', 'Walk', 1),
  ('b0000000-0000-4000-8000-000000000006', 'b0000000-0000-4000-8000-000000000000',
   'b0000000-0000-4000-8000-000000000005', 'activity', 'Museum', 1);

insert into public.trip_section_weather_places (trip_id, section_id, place_id) values
  ('a0000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000001');

insert into public.trip_booking_items (id, trip_id, section_id, name, sort_order) values
  ('a0000000-0000-4000-8000-000000000007', 'a0000000-0000-4000-8000-000000000000',
   'a0000000-0000-4000-8000-000000000005', 'Boat', 1),
  ('b0000000-0000-4000-8000-000000000007', 'b0000000-0000-4000-8000-000000000000',
   'b0000000-0000-4000-8000-000000000005', 'Tour', 1);

insert into public.trip_todo_categories (id, trip_id, title, sort_order) values
  ('a0000000-0000-4000-8000-000000000008', 'a0000000-0000-4000-8000-000000000000', 'Documents', 1),
  ('b0000000-0000-4000-8000-000000000008', 'b0000000-0000-4000-8000-000000000000', 'Bookings', 1);

insert into public.trip_todos (id, trip_id, title, sort_order) values
  ('a0000000-0000-4000-8000-000000000009', 'a0000000-0000-4000-8000-000000000000', 'Visa', 1),
  ('b0000000-0000-4000-8000-000000000009', 'b0000000-0000-4000-8000-000000000000', 'Insurance', 1);

insert into public.trip_notes (id, trip_id, text, sort_order) values
  ('a0000000-0000-4000-8000-000000000010', 'a0000000-0000-4000-8000-000000000000', 'Pack layers', 1),
  ('b0000000-0000-4000-8000-000000000010', 'b0000000-0000-4000-8000-000000000000', 'Bring adapter', 1);

insert into public.trip_resources (id, trip_id, title, url, kind, sort_order) values
  ('a0000000-0000-4000-8000-000000000011', 'a0000000-0000-4000-8000-000000000000',
   'Drive folder', 'https://drive.google.com/drive/folders/example', 'google_drive', 1);

insert into public.trip_private_details (id, trip_id, category, fields) values
  ('a0000000-0000-4000-8000-000000000012', 'a0000000-0000-4000-8000-000000000000', 'price', '{"amount": 10}');

insert into public.trip_share_links (id, trip_id, name, access_level, enabled, password_hash) values
  ('a0000000-0000-4000-8000-000000000013', 'a0000000-0000-4000-8000-000000000000', 'Parents', 'full', true, 'hash');


-- ---------------------------------------------------------------------------
-- A record of trip A can never reference a record of trip B (29 links)
-- ---------------------------------------------------------------------------

select throws_ok($$update public.trip_accommodations set place_id = 'b0000000-0000-4000-8000-000000000001'
  where id = 'a0000000-0000-4000-8000-000000000002'$$, '23503', null, 'accommodation place stays in its trip');
select throws_ok($$update public.trip_driving_plans set origin_place_id = 'b0000000-0000-4000-8000-000000000001'
  where id = 'a0000000-0000-4000-8000-000000000003'$$, '23503', null, 'driving origin stays in its trip');
select throws_ok($$update public.trip_driving_plans set destination_place_id = 'b0000000-0000-4000-8000-000000000001'
  where id = 'a0000000-0000-4000-8000-000000000003'$$, '23503', null, 'driving destination stays in its trip');
select throws_ok($$update public.trip_driving_stops set plan_id = 'b0000000-0000-4000-8000-000000000003'
  where id = 'a0000000-0000-4000-8000-000000000004'$$, '23503', null, 'stop plan stays in its trip');
select throws_ok($$update public.trip_driving_stops set place_id = 'b0000000-0000-4000-8000-000000000001'
  where id = 'a0000000-0000-4000-8000-000000000004'$$, '23503', null, 'stop place stays in its trip');
select throws_ok($$update public.trip_sections set driving_plan_id = 'b0000000-0000-4000-8000-000000000003'
  where id = 'a0000000-0000-4000-8000-000000000005'$$, '23503', null, 'day driving plan stays in its trip');
select throws_ok($$update public.trip_sections set accommodation_id = 'b0000000-0000-4000-8000-000000000002'
  where id = 'a0000000-0000-4000-8000-000000000005'$$, '23503', null, 'day accommodation stays in its trip');
select throws_ok($$insert into public.trip_section_weather_places (trip_id, section_id, place_id) values
  ('a0000000-0000-4000-8000-000000000000', 'b0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000001')$$,
  '23503', null, 'day-weather link day stays in its trip');
select throws_ok($$insert into public.trip_section_weather_places (trip_id, section_id, place_id) values
  ('a0000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000001')$$,
  '23503', null, 'day-weather link place stays in its trip');
select throws_ok($$update public.trip_sections set parking_place_id = 'b0000000-0000-4000-8000-000000000001'
  where id = 'a0000000-0000-4000-8000-000000000005'$$, '23503', null, 'day parking place stays in its trip');
select throws_ok($$update public.itinerary_items set section_id = 'b0000000-0000-4000-8000-000000000005'
  where id = 'a0000000-0000-4000-8000-000000000006'$$, '23503', null, 'item day stays in its trip');
select throws_ok($$update public.itinerary_items set accommodation_id = 'b0000000-0000-4000-8000-000000000002'
  where id = 'a0000000-0000-4000-8000-000000000006'$$, '23503', null, 'item accommodation stays in its trip');
select throws_ok($$update public.itinerary_items set driving_plan_id = 'b0000000-0000-4000-8000-000000000003'
  where id = 'a0000000-0000-4000-8000-000000000006'$$, '23503', null, 'item driving plan stays in its trip');
select throws_ok($$insert into public.itinerary_item_places (trip_id, item_id, place_id) values
  ('a0000000-0000-4000-8000-000000000000', 'b0000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000001')$$,
  '23503', null, 'item-place link item stays in its trip');
select throws_ok($$insert into public.itinerary_item_places (trip_id, item_id, place_id) values
  ('a0000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000006', 'b0000000-0000-4000-8000-000000000001')$$,
  '23503', null, 'item-place link place stays in its trip');
select throws_ok($$update public.trip_booking_items set section_id = 'b0000000-0000-4000-8000-000000000005'
  where id = 'a0000000-0000-4000-8000-000000000007'$$, '23503', null, 'booking day stays in its trip');
select throws_ok($$update public.trip_todos set section_id = 'b0000000-0000-4000-8000-000000000005'
  where id = 'a0000000-0000-4000-8000-000000000009'$$, '23503', null, 'to-do day stays in its trip');
select throws_ok($$update public.trip_todos set category_id = 'b0000000-0000-4000-8000-000000000008'
  where id = 'a0000000-0000-4000-8000-000000000009'$$, '23503', null, 'to-do category stays in its trip');
select throws_ok($$update public.trip_notes set section_id = 'b0000000-0000-4000-8000-000000000005'
  where id = 'a0000000-0000-4000-8000-000000000010'$$, '23503', null, 'note day stays in its trip');
select throws_ok($$update public.trip_notes set section_id = 'a0000000-0000-4000-8000-000000000005',
  item_id = 'b0000000-0000-4000-8000-000000000006'
  where id = 'a0000000-0000-4000-8000-000000000010'$$, '23503', null, 'note item stays in its trip');
select throws_ok($$update public.trip_private_details set section_id = 'b0000000-0000-4000-8000-000000000005'
  where id = 'a0000000-0000-4000-8000-000000000012'$$, '23503', null, 'private detail day stays in its trip');
select throws_ok($$update public.trip_private_details set item_id = 'b0000000-0000-4000-8000-000000000006'
  where id = 'a0000000-0000-4000-8000-000000000012'$$, '23503', null, 'private detail item stays in its trip');
select throws_ok($$update public.trip_private_details set accommodation_id = 'b0000000-0000-4000-8000-000000000002'
  where id = 'a0000000-0000-4000-8000-000000000012'$$, '23503', null, 'private detail stay stays in its trip');
select throws_ok($$update public.trip_private_details set booking_item_id = 'b0000000-0000-4000-8000-000000000007'
  where id = 'a0000000-0000-4000-8000-000000000012'$$, '23503', null, 'private detail booking stays in its trip');
select throws_ok($$update public.trip_private_details set place_id = 'b0000000-0000-4000-8000-000000000001'
  where id = 'a0000000-0000-4000-8000-000000000012'$$, '23503', null, 'private detail place stays in its trip');
select throws_ok($$update public.trip_private_details set driving_plan_id = 'b0000000-0000-4000-8000-000000000003'
  where id = 'a0000000-0000-4000-8000-000000000012'$$, '23503', null, 'private detail drive stays in its trip');
select throws_ok($$update public.trip_private_details set car_rental_id = 'b0000000-0000-4000-8000-000000000014'
  where id = 'a0000000-0000-4000-8000-000000000012'$$, '23503', null, 'private detail car rental stays in its trip');
select throws_ok($$update public.trip_car_rentals set pick_up_place_id = 'b0000000-0000-4000-8000-000000000001'
  where id = 'a0000000-0000-4000-8000-000000000014'$$, '23503', null, 'rental pick-up place stays in its trip');
select throws_ok($$update public.trip_car_rentals set drop_off_place_id = 'b0000000-0000-4000-8000-000000000001'
  where id = 'a0000000-0000-4000-8000-000000000014'$$, '23503', null, 'rental drop-off place stays in its trip');


-- ---------------------------------------------------------------------------
-- Table checks
-- ---------------------------------------------------------------------------

select throws_ok($$insert into public.trip_sections (trip_id, date, title, sort_order) values
  ('a0000000-0000-4000-8000-000000000000', '2027-01-24', 'Second arrival', 2)$$,
  '23505', null, 'one dated day per trip per date');
select throws_ok($$insert into public.trips (workspace_id, slug, title, start_date, end_date) values ('0a000000-0000-4000-8000-000000000000', 'x', 'X', '2027-02-01', '2027-01-01')$$,
  '23514', null, 'end date cannot be before start date');
select throws_ok($$insert into public.trips (workspace_id, slug, title, window_year) values ('0a000000-0000-4000-8000-000000000000', 'x', 'X', 2027)$$,
  '23514', null, 'a window year needs a month');
select throws_ok($$insert into public.trips (workspace_id, slug, title, window_month, start_date, end_date) values ('0a000000-0000-4000-8000-000000000000', 'x', 'X', 1, '2027-01-01', '2027-01-02')$$,
  '23514', null, 'a trip has either a month window or dates, not both');
select throws_ok($$insert into public.trips (workspace_id, slug, title, time_zone) values ('0a000000-0000-4000-8000-000000000000', 'x', 'X', 'Mars/Olympus')$$,
  'TR422', null, 'unknown time zones are rejected');
select throws_ok($$update public.itinerary_items set end_time_zone = 'Mars/Olympus'
  where id = 'a0000000-0000-4000-8000-000000000006'$$,
  'TR422', null, 'unknown item arrival time zones are rejected');
select throws_ok($$update public.trip_todos set status = 'done' where id = 'a0000000-0000-4000-8000-000000000009'$$,
  '23514', null, 'a done to-do needs a completion time');
select throws_ok($$update public.trip_private_details set section_id = 'a0000000-0000-4000-8000-000000000005',
  place_id = 'a0000000-0000-4000-8000-000000000001' where id = 'a0000000-0000-4000-8000-000000000012'$$,
  '23514', null, 'a private detail has at most one target');
select throws_ok($$update public.trip_private_details set car_rental_id = 'a0000000-0000-4000-8000-000000000014',
  place_id = 'a0000000-0000-4000-8000-000000000001' where id = 'a0000000-0000-4000-8000-000000000012'$$,
  '23514', null, 'a private detail on a car rental has no other target');
select throws_ok($$update public.trip_car_rentals set drop_off_date = '2027-01-23'
  where id = 'a0000000-0000-4000-8000-000000000014'$$,
  '23514', null, 'a rental is dropped off on or after its pick-up date');
select throws_ok($$update public.trip_car_rentals set drop_off_date = '2027-01-24', pick_up_time = '13:50', drop_off_time = '13:50'
  where id = 'a0000000-0000-4000-8000-000000000014'$$,
  '23514', null, 'a same-day rental is dropped off after its pick-up time');
select throws_ok($$update public.itinerary_items set google_place_id = repeat('x', 301)
  where id = 'a0000000-0000-4000-8000-000000000006'$$,
  '23514', null, 'an item Google place id is at most 300 characters');
select throws_ok($$insert into public.trip_share_links (trip_id, name, access_level, enabled) values
  ('a0000000-0000-4000-8000-000000000000', 'No password', 'highlights', true)$$,
  '23514', null, 'an enabled share link needs a password');
select throws_ok($$insert into public.trip_resources (trip_id, title, url, sort_order) values
  ('a0000000-0000-4000-8000-000000000000', 'Insecure', 'http://example.com', 2)$$,
  '23514', null, 'resource links must be https');
select throws_ok($$update public.trip_places set links = '[{"url": "javascript:alert(1)"}]'
  where id = 'a0000000-0000-4000-8000-000000000001'$$,
  '23514', null, 'record links must be http(s)');
select throws_ok($$update public.trip_places set lat = 10 where id = 'a0000000-0000-4000-8000-000000000001'$$,
  '23514', null, 'coordinates come in pairs');


-- ---------------------------------------------------------------------------
-- Deleting records and trips
-- ---------------------------------------------------------------------------

update public.trip_todos set section_id = 'a0000000-0000-4000-8000-000000000005'
  where id = 'a0000000-0000-4000-8000-000000000009';
delete from public.trip_sections where id = 'a0000000-0000-4000-8000-000000000005';

select is(
  (select section_id from public.trip_todos where id = 'a0000000-0000-4000-8000-000000000009'),
  null,
  'deleting a day keeps its to-dos as trip-wide tasks'
);

select is(
  (select count(*)::integer from public.itinerary_items where trip_id = 'a0000000-0000-4000-8000-000000000000'),
  0,
  'deleting a day deletes its itinerary items'
);

select is(
  (select count(*)::integer from public.trip_section_weather_places where trip_id = 'a0000000-0000-4000-8000-000000000000'),
  0,
  'deleting a day deletes its weather-place links, not the places'
);

delete from public.trips where id = 'a0000000-0000-4000-8000-000000000000';

select is(
  (
    select (select count(*) from public.trip_places where trip_id = 'a0000000-0000-4000-8000-000000000000')
      + (select count(*) from public.trip_accommodations where trip_id = 'a0000000-0000-4000-8000-000000000000')
      + (select count(*) from public.trip_driving_plans where trip_id = 'a0000000-0000-4000-8000-000000000000')
      + (select count(*) from public.trip_driving_stops where trip_id = 'a0000000-0000-4000-8000-000000000000')
      + (select count(*) from public.trip_car_rentals where trip_id = 'a0000000-0000-4000-8000-000000000000')
      + (select count(*) from public.trip_booking_items where trip_id = 'a0000000-0000-4000-8000-000000000000')
      + (select count(*) from public.trip_todo_categories where trip_id = 'a0000000-0000-4000-8000-000000000000')
      + (select count(*) from public.trip_todos where trip_id = 'a0000000-0000-4000-8000-000000000000')
      + (select count(*) from public.trip_notes where trip_id = 'a0000000-0000-4000-8000-000000000000')
      + (select count(*) from public.trip_resources where trip_id = 'a0000000-0000-4000-8000-000000000000')
      + (select count(*) from public.trip_private_details where trip_id = 'a0000000-0000-4000-8000-000000000000')
      + (select count(*) from public.trip_share_links where trip_id = 'a0000000-0000-4000-8000-000000000000')
  )::integer,
  0,
  'deleting a trip deletes every row it owns, including share links'
);

select is(
  (select count(*)::integer from public.trip_places where trip_id = 'b0000000-0000-4000-8000-000000000000'),
  1,
  'deleting one trip leaves other trips untouched'
);

-- Countries: ISO alpha-2 codes, upper case, at most 30.
select lives_ok(
  $$update public.trips set countries = '{NZ,AU}' where id = 'b0000000-0000-4000-8000-000000000000'$$,
  'a trip keeps its countries as country codes'
);
select throws_ok(
  $$update public.trips set countries = '{nz}' where id = 'b0000000-0000-4000-8000-000000000000'$$,
  '23514', null, 'country codes are upper-case two-letter codes'
);
select throws_ok(
  $$update public.trips set countries = array_fill('NZ'::text, array[31]) where id = 'b0000000-0000-4000-8000-000000000000'$$,
  '23514', null, 'a trip lists at most 30 countries'
);

select throws_ok(
  $$update public.trips set countries = '{""}' where id = 'b0000000-0000-4000-8000-000000000000'$$,
  '23514', null, 'an empty country code is refused'
);
select throws_ok(
  $$update public.trips set countries = '{NULL,NZ}' where id = 'b0000000-0000-4000-8000-000000000000'$$,
  '23514', null, 'a missing country code is refused'
);
select throws_ok(
  $$update public.trips set countries = '{NZ,NZ}' where id = 'b0000000-0000-4000-8000-000000000000'$$,
  '23514', null, 'a country is listed once'
);

-- Car rentals: deleting a place clears only the reference; deleting a rental
-- deletes its private details.
insert into public.trip_private_details (id, trip_id, category, fields, car_rental_id) values
  ('b0000000-0000-4000-8000-000000000012', 'b0000000-0000-4000-8000-000000000000', 'booking_reference',
   '{"reference": "X"}', 'b0000000-0000-4000-8000-000000000014');
delete from public.trip_places where id = 'b0000000-0000-4000-8000-000000000001';

select is(
  (select pick_up_place_id from public.trip_car_rentals where id = 'b0000000-0000-4000-8000-000000000014'),
  null,
  'deleting a place keeps the rental and clears its place'
);

delete from public.trip_car_rentals where id = 'b0000000-0000-4000-8000-000000000014';

select is(
  (select count(*)::integer from public.trip_private_details where id = 'b0000000-0000-4000-8000-000000000012'),
  0,
  'deleting a rental deletes its private details'
);
select * from finish();

rollback;
