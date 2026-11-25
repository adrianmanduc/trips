-- Trip snapshots: workspace-scoped, saved only at the trip's current revision,
-- listed without their documents, 20 manual at most, automatic ones pruned to
-- the newest 10, deleted with the trip, and out of reach of browser roles.
begin;

create extension if not exists pgtap with schema extensions;

select plan(17);

insert into public.workspaces (id, name) values
  ('0a000000-0000-4000-8000-000000000000', 'Workspace A'),
  ('0b000000-0000-4000-8000-000000000000', 'Workspace B');

insert into public.trips (id, workspace_id, slug, title, time_zone) values
  ('a0000000-0000-4000-8000-000000000000', '0a000000-0000-4000-8000-000000000000', 'trip-a', 'Trip A', 'UTC'),
  ('b0000000-0000-4000-8000-000000000000', '0b000000-0000-4000-8000-000000000000', 'trip-b', 'Trip B', 'UTC');

create temporary table rev as
  select revision from public.trips where id = 'a0000000-0000-4000-8000-000000000000';

select lives_ok(
  format(
    $$ select public.trip_snapshot_save('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
         'a1000000-0000-4000-8000-000000000000', 'manual', '  Before reshuffling  ', '{"schemaVersion": 4, "title": "Trip A"}', %s, null) $$,
    (select revision from rev)
  ),
  'a planner saves a snapshot at the current revision'
);

select results_eq(
  $$ select kind, name, schema_version, trip_revision from public.trip_snapshots where id = 'a1000000-0000-4000-8000-000000000000' $$,
  format($$ values ('manual'::text, 'Before reshuffling'::text, 4, %s::bigint) $$, (select revision from rev)),
  'the snapshot keeps its trimmed name, schema version and revision'
);

select throws_ok(
  format(
    $$ select public.trip_snapshot_save('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
         'a2000000-0000-4000-8000-000000000000', 'manual', null, '{"schemaVersion": 4}', %s, null) $$,
    (select revision + 1 from rev)
  ),
  'TR409', null, 'a snapshot at a stale revision is refused'
);

select throws_ok(
  format(
    $$ select public.trip_snapshot_save('0b000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
         'a3000000-0000-4000-8000-000000000000', 'manual', null, '{"schemaVersion": 4}', %s, null) $$,
    (select revision from rev)
  ),
  'TR404', null, 'another workspace cannot snapshot the trip'
);

select throws_ok(
  format(
    $$ select public.trip_snapshot_save('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
         'a4000000-0000-4000-8000-000000000000', 'manual', null, '{"title": "No version"}', %s, null) $$,
    (select revision from rev)
  ),
  'TR422', null, 'a document without a schema version is refused'
);

select is(
  (select count(*)::int from public.trip_snapshots_list('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000')),
  1, 'the trip lists its snapshot'
);

select ok(
  not exists (
    select 1 from pg_catalog.pg_proc p
    where p.proname = 'trip_snapshots_list' and pg_catalog.pg_get_function_result(p.oid) ilike '%document%'
  ),
  'listing never returns the documents'
);

select throws_ok(
  $$ select * from public.trip_snapshots_list('0b000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000') $$,
  'TR404', null, 'another workspace cannot list the trip''s snapshots'
);

select is(
  public.trip_snapshot_get('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000000'),
  '{"schemaVersion": 4, "title": "Trip A"}'::jsonb,
  'a planner reads the document back'
);

select throws_ok(
  $$ select public.trip_snapshot_get('0b000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
       'a1000000-0000-4000-8000-000000000000') $$,
  'TR404', null, 'another workspace cannot read the document'
);

-- Automatic snapshots: only the newest 10 stay (ids sort like their order here).
select public.trip_snapshot_save('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
  ('a5000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'before_import', null, '{"schemaVersion": 4}',
  (select revision from rev), null)
from generate_series(1, 12) as n;

select results_eq(
  $$ select count(*)::int, min(id::text) from public.trip_snapshots
     where trip_id = 'a0000000-0000-4000-8000-000000000000' and kind <> 'manual' $$,
  $$ values (10, 'a5000000-0000-4000-8000-000000000003') $$,
  'automatic snapshots are pruned to the newest 10'
);

select is(
  (select count(*)::int from public.trip_snapshots where trip_id = 'a0000000-0000-4000-8000-000000000000' and kind = 'manual'),
  1, 'pruning never touches manual snapshots'
);

-- Restoring the oldest automatic snapshot: the snapshot saved first never prunes it.
select public.trip_snapshot_save('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
  'a5000000-0000-4000-8000-000000000099', 'before_restore', null, '{"schemaVersion": 4}',
  (select revision from rev), null, 'a5000000-0000-4000-8000-000000000003');

select results_eq(
  $$ select count(*)::int,
       bool_or(id = 'a5000000-0000-4000-8000-000000000003'),
       bool_or(id = 'a5000000-0000-4000-8000-000000000004')
     from public.trip_snapshots
     where trip_id = 'a0000000-0000-4000-8000-000000000000' and kind <> 'manual' $$,
  $$ values (11, true, true) $$,
  'the snapshot being restored is kept on top of the newest ten'
);

-- Manual snapshots: 20 at most, never pruned.
select public.trip_snapshot_save('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
  ('a6000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'manual', null, '{"schemaVersion": 4}',
  (select revision from rev), null)
from generate_series(1, 19) as n;

select throws_ok(
  format(
    $$ select public.trip_snapshot_save('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
         'a7000000-0000-4000-8000-000000000000', 'manual', null, '{"schemaVersion": 4}', %s, null) $$,
    (select revision from rev)
  ),
  'TR422', null, 'the 21st manual snapshot is refused'
);

select public.trip_snapshot_delete('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
  'a1000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.trip_snapshots where id = 'a1000000-0000-4000-8000-000000000000'), 0, 'a planner deletes a snapshot');

delete from public.trips where id = 'a0000000-0000-4000-8000-000000000000';
select is(
  (select count(*)::int from public.trip_snapshots where trip_id = 'a0000000-0000-4000-8000-000000000000'),
  0, 'snapshots are deleted with their trip'
);

select ok(
  not has_table_privilege('authenticated', 'public.trip_snapshots', 'select')
  and not has_table_privilege('anon', 'public.trip_snapshots', 'select')
  and not has_function_privilege('authenticated', 'public.trip_snapshots_list(uuid, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.trip_snapshot_get(uuid, uuid, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.trip_snapshot_save(uuid, uuid, uuid, text, text, jsonb, bigint, uuid, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.trip_snapshot_delete(uuid, uuid, uuid)', 'execute'),
  'browser roles cannot reach snapshots'
);

select * from finish();
rollback;
