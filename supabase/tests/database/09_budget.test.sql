-- The budget's settings are one more kind of private detail: stored like the
-- others, trip-wide, and out of reach of browser roles and of Highlights.
begin;

create extension if not exists pgtap with schema extensions;

select plan(4);

insert into public.workspaces (id, name) values ('0a000000-0000-4000-8000-000000000000', 'Workspace A');
insert into public.trips (id, workspace_id, slug, title, time_zone) values
  ('a0000000-0000-4000-8000-000000000000', '0a000000-0000-4000-8000-000000000000', 'trip-a', 'Trip A', 'UTC');

select lives_ok(
  $$ insert into public.trip_private_details (id, trip_id, category, fields, sort_order) values
       ('a0000000-0000-4000-8000-0000000000b1', 'a0000000-0000-4000-8000-000000000000', 'budget_settings',
        '{"baseCurrency": "EUR", "rates": {"NZD": 0.51}}', 0) $$,
  'budget settings are stored as a trip-wide private detail'
);

select is(
  (select (x ->> 'category') from jsonb_array_elements(
     public.trip_snapshot('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000') -> 'private_details') x),
  'budget_settings', 'the complete trip carries them'
);

select ok(
  public.highlights_trip_snapshot('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000')::text
    not like '%baseCurrency%',
  'Highlights never does'
);

select ok(
  not has_table_privilege('authenticated', 'public.trip_private_details', 'select')
  and not has_table_privilege('anon', 'public.trip_private_details', 'select'),
  'browser roles cannot read private details'
);

select * from finish();
rollback;
