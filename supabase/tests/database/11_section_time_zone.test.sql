-- A day's own time zone (Trip JSON v6): a real IANA zone or none, editable
-- through a change set, and part of what Highlights viewers receive.
begin;

create extension if not exists pgtap with schema extensions;

select plan(5);

insert into public.workspaces (id, name) values ('0a000000-0000-4000-8000-000000000000', 'Workspace A');
insert into public.trips (id, workspace_id, slug, title, time_zone) values
  ('a0000000-0000-4000-8000-000000000000', '0a000000-0000-4000-8000-000000000000', 'trip-a', 'Trip A', 'Pacific/Auckland');
insert into public.trip_sections (id, trip_id, date, title, sort_order, time_zone) values
  ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', '2027-01-20', 'Sydney', 0, 'Australia/Sydney'),
  ('a0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', '2027-01-21', 'Queenstown', 1, null);

select is(
  (select time_zone from public.trip_sections where id = 'a0000000-0000-4000-8000-000000000001'),
  'Australia/Sydney', 'a day keeps its own zone'
);

select throws_ok(
  $$ update public.trip_sections set time_zone = 'Mars/Olympus' where id = 'a0000000-0000-4000-8000-000000000002' $$,
  'TR422', 'Unknown time zone', 'an unknown zone is refused'
);

select ok(
  'time_zone' = any (public.trip_mutable_columns('trip_sections')),
  'a change set may set a day''s zone'
);

select is(
  (select s ->> 'time_zone'
   from jsonb_array_elements(public.trip_snapshot('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000') -> 'sections') s
   where s ->> 'id' = 'a0000000-0000-4000-8000-000000000001'),
  'Australia/Sydney', 'the trip snapshot carries it'
);

select is(
  (select s ->> 'time_zone'
   from jsonb_array_elements(public.highlights_trip_snapshot('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000') -> 'sections') s
   where s ->> 'id' = 'a0000000-0000-4000-8000-000000000001'),
  'Australia/Sydney', 'Highlights viewers get it too'
);

select * from finish();
rollback;
