-- ----------------------------------------------------------------------------
-- Restoring an automatic snapshot saves the trip as it was first, and that
-- save prunes automatic snapshots beyond the newest 10. It could prune the very
-- snapshot being restored. `p_keep_snapshot_id` names a snapshot pruning
-- leaves alone; everything else is as in 20261125200000.
-- ----------------------------------------------------------------------------

drop function public.trip_snapshot_save(uuid, uuid, uuid, text, text, jsonb, bigint, uuid);

create function public.trip_snapshot_save(
  p_workspace_id uuid,
  p_trip_id uuid,
  p_snapshot_id uuid,
  p_kind text,
  p_name text,
  p_document jsonb,
  p_expected_revision bigint,
  p_actor uuid,
  p_keep_snapshot_id uuid default null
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
    and s.id is distinct from p_keep_snapshot_id
    and s.id not in (
      select k.id
      from public.trip_snapshots k
      where k.trip_id = p_trip_id and k.kind <> 'manual'
      order by k.created_at desc, k.id desc
      limit 10
    );
end;
$$;

revoke execute on function public.trip_snapshot_save(uuid, uuid, uuid, text, text, jsonb, bigint, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.trip_snapshot_save(uuid, uuid, uuid, text, text, jsonb, bigint, uuid, uuid)
  to service_role;
