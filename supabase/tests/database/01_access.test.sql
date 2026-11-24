-- Browser roles (anon, and authenticated even for a workspace owner) cannot
-- read, write or execute anything directly. Only the service role can, and
-- the trip functions work with exactly its privileges.
begin;

create extension if not exists pgtap with schema extensions;

select plan(20);

insert into auth.users (id, email) values ('11111111-1111-4111-8111-111111111111', 'owner@example.test');
insert into public.workspaces (id, name) values ('0a000000-0000-4000-8000-000000000000', 'Workspace A');
insert into public.workspace_members (workspace_id, user_id, role)
values ('0a000000-0000-4000-8000-000000000000', '11111111-1111-4111-8111-111111111111', 'owner');
insert into public.trips (id, workspace_id, slug, title)
values ('a0000000-0000-4000-8000-000000000000', '0a000000-0000-4000-8000-000000000000', 'trip-a', 'Trip A');

-- Every table in public, so a new one cannot be forgotten.
select ok(
  (
    select bool_and(c.relrowsecurity)
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
  ),
  'row level security is enabled on every public table'
);

select is(
  (
    select count(*)::integer
    from information_schema.role_table_grants
    where table_schema = 'public'
      and grantee in ('anon', 'authenticated', 'PUBLIC')
      and table_name <> 'user_preferences'
  ),
  0,
  'browser roles hold no privilege on any public table (user_preferences keeps its own-row read)'
);

-- Every function in public except the session helper is closed to browsers.
select is(
  (
    select count(*)::integer
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    cross join (values ('anon'), ('authenticated')) as r(role_name)
    where n.nspname = 'public'
      and p.prokind = 'f'
      and p.proname <> 'my_workspaces'
      and has_function_privilege(r.role_name, p.oid, 'execute')
  ),
  0,
  'browser roles cannot execute any public function except my_workspaces'
);

select ok(
  not has_function_privilege('anon', 'public.my_workspaces()', 'execute'),
  'signed-out visitors cannot ask for workspaces'
);

select ok(
  has_table_privilege('service_role', 'public.trip_car_rentals', 'select, insert, update, delete'),
  'the service role can use car rentals'
);

select ok(
  has_function_privilege('service_role', 'public.trip_apply_changes(uuid, uuid, bigint, jsonb, uuid)', 'execute'),
  'the service role can execute trip functions'
);

-- Signed-out visitor.
set local role anon;

select throws_ok('select * from public.trips', '42501', null, 'anon cannot read trips');
select throws_ok('select * from public.workspace_members', '42501', null, 'anon cannot read memberships');
select throws_ok('select * from public.trip_car_rentals', '42501', null, 'anon cannot read car rentals');

reset role;

-- A workspace owner, from a browser session.
set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-4111-8111-111111111111", "role": "authenticated"}';

select is(
  (select workspace_id from public.my_workspaces()),
  '0a000000-0000-4000-8000-000000000000'::uuid,
  'a member sees their own workspace'
);
select throws_ok('select * from public.trips', '42501', null, 'a member session cannot read trips directly');
select throws_ok(
  $$insert into public.trips (workspace_id, slug, title) values ('0a000000-0000-4000-8000-000000000000', 'x', 'X')$$,
  '42501', null, 'a member session cannot write trips directly'
);
select throws_ok('select * from public.trip_car_rentals', '42501', null, 'a member session cannot read car rentals directly');
select throws_ok(
  $$insert into public.trip_car_rentals (trip_id, company, pick_up_date, drop_off_date)
    values ('a0000000-0000-4000-8000-000000000000', 'X', '2030-03-01', '2030-03-02')$$,
  '42501', null, 'a member session cannot write car rentals directly'
);
select throws_ok(
  $$select public.trip_snapshot('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000')$$,
  '42501', null, 'a member session cannot call trip functions'
);

reset role;

-- Another signed-in account sees no workspace at all.
insert into auth.users (id, email) values ('22222222-2222-4222-8222-222222222222', 'stranger@example.test');
set local role authenticated;
set local request.jwt.claims = '{"sub": "22222222-2222-4222-8222-222222222222", "role": "authenticated"}';

select is((select count(*)::integer from public.my_workspaces()), 0, 'a non-member has no workspace');

reset role;

-- The app calls every trip function as the service role.
set local role service_role;

select lives_ok(
  $sql$select public.trip_create_from_snapshot('0a000000-0000-4000-8000-000000000000',
    '{"trip": {"id": "c0000000-0000-4000-8000-000000000000", "slug": "svc", "title": "Service role"},
      "todos": [{"id": "c0000000-0000-4000-8000-000000000009", "title": "Done", "sort_order": 1, "status": "done",
                 "completed_at": "2030-01-01T00:00:00Z", "completed_by": "11111111-1111-4111-8111-111111111111"}]}'::jsonb,
    'e0000000-0000-4000-8000-000000000001', 'import', '11111111-1111-4111-8111-111111111111')$sql$,
  'the service role can create a trip from a snapshot, with attribution'
);

select lives_ok(
  $sql$select public.trip_apply_changes('0a000000-0000-4000-8000-000000000000', 'c0000000-0000-4000-8000-000000000000', 1,
    '[{"op": "insert", "table": "trip_places", "row": {"id": "c0000000-0000-4000-8000-000000000001", "name": "Square"}}]'::jsonb,
    '11111111-1111-4111-8111-111111111111')$sql$,
  'the service role can apply a change set'
);

select lives_ok(
  $sql$select public.trip_set_todo_status('0a000000-0000-4000-8000-000000000000', 'c0000000-0000-4000-8000-000000000000',
    'c0000000-0000-4000-8000-000000000009', 'open', null),
    public.highlights_trip_snapshot('0a000000-0000-4000-8000-000000000000', 'c0000000-0000-4000-8000-000000000000'),
    public.trip_snapshot('0a000000-0000-4000-8000-000000000000', 'c0000000-0000-4000-8000-000000000000')$sql$,
  'the service role can tick and read'
);

select lives_ok(
  $sql$select public.trip_delete('0a000000-0000-4000-8000-000000000000', 'c0000000-0000-4000-8000-000000000000', null)$sql$,
  'the service role can delete a trip'
);

reset role;

select * from finish();

rollback;
