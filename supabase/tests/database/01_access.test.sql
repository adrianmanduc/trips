-- Browser roles (anon, and authenticated even for an app admin) cannot read,
-- write or execute anything trip-related directly. Only the service role can.
begin;

create extension if not exists pgtap with schema extensions;

select plan(12);

-- An app admin with a browser session.
insert into auth.users (id, email) values ('11111111-1111-4111-8111-111111111111', 'admin@example.test');
insert into public.app_admins (user_id) values ('11111111-1111-4111-8111-111111111111');
insert into public.trips (id, slug, title) values ('a0000000-0000-4000-8000-000000000000', 'trip-a', 'Trip A');

select ok(
  (
    select bool_and(c.relrowsecurity)
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in (
        'trips', 'trip_places', 'trip_accommodations', 'trip_driving_plans', 'trip_driving_stops',
        'trip_sections', 'itinerary_items', 'itinerary_item_places', 'trip_booking_items',
        'trip_todo_categories', 'trip_todos', 'trip_notes', 'trip_resources',
        'trip_private_details', 'trip_share_links', 'share_attempts', 'trip_operations'
      )
  ),
  'row level security is enabled on every trip table'
);

select is(
  (
    select count(*)::integer
    from information_schema.role_table_grants
    where table_schema = 'public'
      and grantee in ('anon', 'authenticated', 'PUBLIC')
      and table_name in (
        'trips', 'trip_places', 'trip_accommodations', 'trip_driving_plans', 'trip_driving_stops',
        'trip_sections', 'itinerary_items', 'itinerary_item_places', 'trip_booking_items',
        'trip_todo_categories', 'trip_todos', 'trip_notes', 'trip_resources',
        'trip_private_details', 'trip_share_links', 'share_attempts', 'trip_operations'
      )
  ),
  0,
  'browser roles hold no privilege on any trip table'
);

select is(
  (
    select count(*)::integer
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    cross join (values ('anon'), ('authenticated')) as r(role_name)
    where n.nspname = 'public'
      and p.proname in (
        'trip_mutable_columns', 'trip_child_tables', 'trip_validate', 'trip_snapshot',
        'highlights_trip_snapshot', 'share_link_lookup', 'share_attempt_hit',
        'trip_create_from_snapshot', 'trip_apply_changes', 'trip_set_todo_status', 'trip_delete',
        'is_valid_time_zone', 'is_link_list'
      )
      and has_function_privilege(r.role_name, p.oid, 'execute')
  ),
  0,
  'browser roles cannot execute any trip function'
);

select ok(
  has_function_privilege('service_role', 'public.trip_apply_changes(uuid, bigint, jsonb, uuid)', 'execute'),
  'the service role can execute trip functions'
);

-- Signed-out visitor.
set local role anon;

select throws_ok('select * from public.trips', '42501', null, 'anon cannot read trips');
select throws_ok('select * from public.trip_share_links', '42501', null, 'anon cannot read share links');
select throws_ok(
  $$select public.highlights_trip_snapshot('a0000000-0000-4000-8000-000000000000')$$,
  '42501', null, 'anon cannot call the Highlights snapshot'
);

reset role;

-- Signed-in app admin, from a browser session.
set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-4111-8111-111111111111", "role": "authenticated"}';

select ok(public.is_app_admin(), 'the session is an app admin');
select throws_ok('select * from public.trips', '42501', null, 'an admin session cannot read trips directly');
select throws_ok(
  $$insert into public.trips (slug, title) values ('x', 'X')$$,
  '42501', null, 'an admin session cannot write trips directly'
);
select throws_ok(
  $$select public.trip_snapshot('a0000000-0000-4000-8000-000000000000')$$,
  '42501', null, 'an admin session cannot call trip functions'
);
select throws_ok(
  $$select public.trip_delete('a0000000-0000-4000-8000-000000000000', null)$$,
  '42501', null, 'an admin session cannot delete a trip directly'
);

reset role;

select * from finish();

rollback;
