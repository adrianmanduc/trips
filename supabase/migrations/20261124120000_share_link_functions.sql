-- ----------------------------------------------------------------------------
-- Share links managed by the trip's planners (WP10). Every function names the
-- workspace, like the trip functions, so a planner only ever reaches links of
-- their own workspace's trips. Password hashes go in but never come out.
-- A link's revision is bumped whenever its access changes (level, on/off,
-- password): viewer sessions carry the revision, so open sessions end.
-- ----------------------------------------------------------------------------

-- The trip's links for its settings, oldest first. Never the password hash.
create or replace function public.share_links_list(p_workspace_id uuid, p_trip_id uuid)
returns table (
  id uuid,
  name text,
  access_level public.share_access_level,
  enabled boolean,
  last_used_at timestamptz,
  created_at timestamptz
)
language plpgsql
stable
set search_path = ''
as $$
begin
  if not exists (select 1 from public.trips t where t.id = p_trip_id and t.workspace_id = p_workspace_id) then
    raise exception 'Trip not found' using errcode = 'TR404';
  end if;

  return query
    select l.id, l.name, l.access_level, l.enabled, l.last_used_at, l.created_at
    from public.trip_share_links l
    where l.trip_id = p_trip_id
    order by l.created_at, l.id;
end;
$$;

-- Creates a link that works at once: it needs its password hash up front.
-- A trip holds at most 20 links.
create or replace function public.share_link_create(
  p_workspace_id uuid,
  p_trip_id uuid,
  p_link_id uuid,
  p_name text,
  p_access_level public.share_access_level,
  p_password_hash text,
  p_actor uuid
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.trips t where t.id = p_trip_id and t.workspace_id = p_workspace_id) then
    raise exception 'Trip not found' using errcode = 'TR404';
  end if;

  if p_password_hash is null then
    raise exception 'A share link needs a password' using errcode = 'TR422', detail = 'password';
  end if;

  if (select count(*) from public.trip_share_links l where l.trip_id = p_trip_id) >= 20 then
    raise exception 'Too many share links' using errcode = 'TR422', detail = 'too_many_links';
  end if;

  insert into public.trip_share_links (id, trip_id, name, access_level, enabled, password_hash, created_by)
  values (p_link_id, p_trip_id, btrim(p_name), p_access_level, true, p_password_hash, p_actor);
end;
$$;

-- Changes a link: null leaves a field as it is. A new level, on/off state or
-- password bumps the revision (ending open sessions); a new name does not.
create or replace function public.share_link_update(
  p_workspace_id uuid,
  p_trip_id uuid,
  p_link_id uuid,
  p_name text default null,
  p_access_level public.share_access_level default null,
  p_enabled boolean default null,
  p_password_hash text default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_link public.trip_share_links%rowtype;
  v_access_changed boolean;
begin
  select l.* into v_link
  from public.trip_share_links l
  join public.trips t on t.id = l.trip_id
  where l.id = p_link_id and l.trip_id = p_trip_id and t.workspace_id = p_workspace_id
  for update of l;

  if not found then
    raise exception 'Share link not found' using errcode = 'TR404';
  end if;

  v_access_changed :=
    (p_access_level is not null and p_access_level <> v_link.access_level)
    or (p_enabled is not null and p_enabled <> v_link.enabled)
    or p_password_hash is not null;

  update public.trip_share_links l
  set
    name = coalesce(btrim(p_name), l.name),
    access_level = coalesce(p_access_level, l.access_level),
    enabled = coalesce(p_enabled, l.enabled),
    password_hash = coalesce(p_password_hash, l.password_hash),
    revision = l.revision + case when v_access_changed then 1 else 0 end
  where l.id = p_link_id;
end;
$$;

-- Deletes a link; anyone holding it sees the same "unavailable" page as for any unknown link.
create or replace function public.share_link_delete(p_workspace_id uuid, p_trip_id uuid, p_link_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  delete from public.trip_share_links l
  using public.trips t
  where l.id = p_link_id and l.trip_id = p_trip_id and t.id = l.trip_id and t.workspace_id = p_workspace_id;

  if not found then
    raise exception 'Share link not found' using errcode = 'TR404';
  end if;
end;
$$;

-- Records a successful unlock, shown to planners as "last opened".
create or replace function public.share_link_touch(p_link_id uuid)
returns void
language sql
set search_path = ''
as $$
  update public.trip_share_links set last_used_at = now() where id = p_link_id;
$$;

do $$
declare
  v_function regprocedure;
begin
  for v_function in
    select p.oid::regprocedure
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('share_links_list', 'share_link_create', 'share_link_update', 'share_link_delete', 'share_link_touch')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', v_function);
    execute format('grant execute on function %s to service_role', v_function);
  end loop;
end;
$$;
