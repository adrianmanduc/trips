-- ----------------------------------------------------------------------------
-- Trip snapshots: saved versions of a trip that its planners can restore.
-- Taken by hand from Settings, or automatically before changes that rewrite a
-- lot at once (importing a file over the trip, changing its dates, restoring,
-- and later an MCP edit). A snapshot holds the trip's Trip JSON document, the
-- same thing Export writes, so older snapshots restore through the document
-- upgrade steps and never need migrating. Documents hold private details:
-- server only, like every trip table, and deleted with the trip.
-- ----------------------------------------------------------------------------

create table public.trip_snapshots (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  -- `manual`: saved by a planner and kept until deleted (at most 20 per trip).
  -- The others are automatic and only the newest 10 of them are kept.
  kind text not null check (kind in ('manual', 'before_import', 'before_dates', 'before_restore', 'before_mcp')),
  name text check (name is null or length(btrim(name)) between 1 and 80),
  document jsonb not null check (jsonb_typeof(document) = 'object'),
  schema_version integer not null check (schema_version >= 1),
  -- The trip revision the document was read at.
  trip_revision bigint not null,
  created_by uuid
    references auth.users(id)
    on delete set null,
  created_at timestamptz not null default now()
);

create index trip_snapshots_trip_idx on public.trip_snapshots (trip_id, created_at desc);
create index trip_snapshots_created_by_idx on public.trip_snapshots (created_by);

alter table public.trip_snapshots enable row level security;
revoke all on table public.trip_snapshots from public, anon, authenticated;
grant all on table public.trip_snapshots to service_role;

-- The trip's snapshots, newest first. Never the documents.
create or replace function public.trip_snapshots_list(p_workspace_id uuid, p_trip_id uuid)
returns table (
  id uuid,
  kind text,
  name text,
  created_by uuid,
  created_at timestamptz,
  trip_revision bigint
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
    select s.id, s.kind, s.name, s.created_by, s.created_at, s.trip_revision
    from public.trip_snapshots s
    where s.trip_id = p_trip_id
    order by s.created_at desc, s.id desc;
end;
$$;

-- One snapshot's document, for a restore and its preview.
create or replace function public.trip_snapshot_get(p_workspace_id uuid, p_trip_id uuid, p_snapshot_id uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_document jsonb;
begin
  select s.document into v_document
  from public.trip_snapshots s
  join public.trips t on t.id = s.trip_id
  where s.id = p_snapshot_id and s.trip_id = p_trip_id and t.workspace_id = p_workspace_id;

  if not found then
    raise exception 'Snapshot not found' using errcode = 'TR404';
  end if;

  return v_document;
end;
$$;

-- Saves a snapshot of the trip as it is at the expected revision (TR409 if it
-- moved on, so a snapshot never claims a version it doesn't hold). A 21st
-- manual snapshot is refused; automatic ones beyond the newest 10 are pruned.
create or replace function public.trip_snapshot_save(
  p_workspace_id uuid,
  p_trip_id uuid,
  p_snapshot_id uuid,
  p_kind text,
  p_name text,
  p_document jsonb,
  p_expected_revision bigint,
  p_actor uuid
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_revision bigint;
begin
  v_revision := public.trip_lock(p_workspace_id, p_trip_id);

  if p_expected_revision is null or p_expected_revision <> v_revision then
    raise exception 'The trip changed since the snapshot was requested'
      using errcode = 'TR409', detail = format('expected %s, current %s', p_expected_revision, v_revision);
  end if;

  -- A trip document is well under this; the cap keeps one save from filling the database.
  if octet_length(p_document::text) > 5242880 then
    raise exception 'The snapshot is too large' using errcode = 'TR422', detail = 'snapshot_too_large';
  end if;

  if jsonb_typeof(p_document -> 'schemaVersion') is distinct from 'number' then
    raise exception 'The snapshot has no schema version' using errcode = 'TR422', detail = 'schemaVersion';
  end if;

  if p_kind = 'manual'
    and (select count(*) from public.trip_snapshots s where s.trip_id = p_trip_id and s.kind = 'manual') >= 20 then
    raise exception 'Too many snapshots' using errcode = 'TR422', detail = 'too_many_snapshots';
  end if;

  insert into public.trip_snapshots (id, trip_id, kind, name, document, schema_version, trip_revision, created_by)
  values (
    p_snapshot_id, p_trip_id, p_kind, nullif(btrim(p_name), ''), p_document,
    (p_document ->> 'schemaVersion')::integer, v_revision, p_actor
  );

  delete from public.trip_snapshots s
  where s.trip_id = p_trip_id
    and s.kind <> 'manual'
    and s.id not in (
      select k.id
      from public.trip_snapshots k
      where k.trip_id = p_trip_id and k.kind <> 'manual'
      order by k.created_at desc, k.id desc
      limit 10
    );
end;
$$;

create or replace function public.trip_snapshot_delete(p_workspace_id uuid, p_trip_id uuid, p_snapshot_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  delete from public.trip_snapshots s
  using public.trips t
  where s.id = p_snapshot_id and s.trip_id = p_trip_id and t.id = s.trip_id and t.workspace_id = p_workspace_id;

  if not found then
    raise exception 'Snapshot not found' using errcode = 'TR404';
  end if;
end;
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
      and p.proname in ('trip_snapshots_list', 'trip_snapshot_get', 'trip_snapshot_save', 'trip_snapshot_delete')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', v_function);
    execute format('grant execute on function %s to service_role', v_function);
  end loop;
end;
$$;
