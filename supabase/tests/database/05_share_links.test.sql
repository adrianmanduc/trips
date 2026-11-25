-- Share links managed by planners: workspace-scoped, created live, the hash
-- never listed, the revision bumped only when access changes, and browser
-- roles can't call any of it.
begin;

create extension if not exists pgtap with schema extensions;

select plan(19);

insert into public.workspaces (id, name) values
  ('0a000000-0000-4000-8000-000000000000', 'Workspace A'),
  ('0b000000-0000-4000-8000-000000000000', 'Workspace B');

insert into public.trips (id, workspace_id, slug, title, time_zone) values
  ('a0000000-0000-4000-8000-000000000000', '0a000000-0000-4000-8000-000000000000', 'trip-a', 'Trip A', 'UTC'),
  ('b0000000-0000-4000-8000-000000000000', '0b000000-0000-4000-8000-000000000000', 'trip-b', 'Trip B', 'UTC');

select lives_ok(
  $$ select public.share_link_create('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
       'a1000000-0000-4000-8000-000000000000', '  Parents  ', 'highlights', '$argon2id$hash-1', null) $$,
  'a planner creates a link on their trip'
);

select results_eq(
  $$ select enabled, name, revision from public.trip_share_links where id = 'a1000000-0000-4000-8000-000000000000' $$,
  $$ values (true, 'Parents'::text, 1) $$,
  'a new link works at once, with its name trimmed'
);

select throws_ok(
  $$ select public.share_link_create('0b000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
       'a2000000-0000-4000-8000-000000000000', 'Other', 'full', '$argon2id$hash', null) $$,
  'TR404', null, 'another workspace cannot add a link to the trip'
);

select throws_ok(
  $$ select public.share_link_create('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
       'a3000000-0000-4000-8000-000000000000', 'No password', 'full', null, null) $$,
  'TR422', null, 'a link needs a password'
);

select is(
  (select count(*)::int from public.share_links_list('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000')),
  1, 'the trip lists its link'
);

select ok(
  not exists (
    select 1 from pg_catalog.pg_proc p
    where p.proname = 'share_links_list' and pg_catalog.pg_get_function_result(p.oid) ilike '%password%'
  ),
  'listing never returns the password hash'
);

select throws_ok(
  $$ select * from public.share_links_list('0b000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000') $$,
  'TR404', null, 'another workspace cannot list the trip''s links'
);

-- A new name keeps open sessions; access changes end them.
select public.share_link_update('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
  'a1000000-0000-4000-8000-000000000000', p_name => 'Mum and Dad');
select is((select revision from public.trip_share_links where id = 'a1000000-0000-4000-8000-000000000000'), 1, 'renaming keeps the revision');

select public.share_link_update('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
  'a1000000-0000-4000-8000-000000000000', p_access_level => 'highlights');
select is((select revision from public.trip_share_links where id = 'a1000000-0000-4000-8000-000000000000'), 1, 'the same level keeps the revision');

select public.share_link_update('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
  'a1000000-0000-4000-8000-000000000000', p_access_level => 'full');
select is((select revision from public.trip_share_links where id = 'a1000000-0000-4000-8000-000000000000'), 2, 'a new level bumps the revision');

select public.share_link_update('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
  'a1000000-0000-4000-8000-000000000000', p_enabled => false);
select is((select revision from public.trip_share_links where id = 'a1000000-0000-4000-8000-000000000000'), 3, 'switching off bumps the revision');

select public.share_link_update('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
  'a1000000-0000-4000-8000-000000000000', p_password_hash => '$argon2id$hash-2');
select results_eq(
  $$ select revision, password_hash from public.trip_share_links where id = 'a1000000-0000-4000-8000-000000000000' $$,
  $$ values (4, '$argon2id$hash-2'::text) $$,
  'a new password replaces the hash and bumps the revision'
);

select throws_ok(
  $$ select public.share_link_update('0b000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
       'a1000000-0000-4000-8000-000000000000', p_enabled => true) $$,
  'TR404', null, 'another workspace cannot change the link'
);

select public.share_link_touch('a1000000-0000-4000-8000-000000000000');
select isnt((select last_used_at from public.trip_share_links where id = 'a1000000-0000-4000-8000-000000000000'), null, 'an unlock records when the link was last used');

select throws_ok(
  $$ select public.share_link_delete('0b000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
       'a1000000-0000-4000-8000-000000000000') $$,
  'TR404', null, 'another workspace cannot delete the link'
);

select public.share_link_delete('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
  'a1000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.trip_share_links where id = 'a1000000-0000-4000-8000-000000000000'), 0, 'a planner deletes the link');

select ok(
  not has_function_privilege('authenticated', 'public.share_link_create(uuid, uuid, uuid, text, public.share_access_level, text, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.share_links_list(uuid, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.share_link_update(uuid, uuid, uuid, text, public.share_access_level, boolean, text)', 'execute')
  and not has_function_privilege('anon', 'public.share_link_touch(uuid)', 'execute'),
  'browser roles cannot manage share links'
);

-- A trip holds at most 20 links; creating one locks the trip, so concurrent creates can't pass the count together.
select lives_ok(
  $$ select public.share_link_create('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
       ('a5000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'Link ' || n, 'highlights', '$argon2id$hash', null)
     from generate_series(1, 20) as n $$,
  'a trip takes 20 links'
);

select throws_ok(
  $$ select public.share_link_create('0a000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000',
       'a6000000-0000-4000-8000-000000000000', 'One too many', 'highlights', '$argon2id$hash', null) $$,
  'TR422', null, 'the 21st link is refused'
);

select * from finish();
rollback;
