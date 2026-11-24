-- ----------------------------------------------------------------------------
-- Replacing a trip's content always names the revision it replaces: a null
-- revision is refused instead of skipping the check (20261124100000 let it
-- through). Same signature, so callers and generated types don't change.
-- ----------------------------------------------------------------------------

create or replace function public.trip_replace_from_snapshot(
  p_workspace_id uuid,
  p_trip_id uuid,
  p_expected_revision bigint,
  p_snapshot jsonb,
  -- Unused for now, like trip_apply_changes's: the trip write functions share one calling
  -- convention so an audit trail can record the actor later without changing callers.
  p_actor uuid
)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_revision bigint;
  v_child record;
  v_rows jsonb;
  v_columns text[];
  v_column_list text;
  v_known_users uuid[];
begin
  -- Replacing everything is never done blind: the caller says which version it replaces.
  if p_expected_revision is null then
    raise exception 'Replacing a trip needs the revision it was confirmed at'
      using errcode = 'TR422', detail = 'expected_revision';
  end if;

  v_revision := public.trip_lock(p_workspace_id, p_trip_id);

  if p_expected_revision <> v_revision then
    raise exception 'The trip changed since the import was confirmed'
      using errcode = 'TR409', detail = format('expected %s, current %s', p_expected_revision, v_revision);
  end if;

  -- `jsonb_typeof` of a missing key is null, which `<>` would let through.
  if coalesce(jsonb_typeof(p_snapshot -> 'trip'), '') <> 'object' then
    raise exception 'The snapshot has no trip' using errcode = 'TR422', detail = 'trip';
  end if;

  -- Empty the trip: records that point at others go first.
  for v_child in
    select t.table_name
    from public.trip_child_tables() with ordinality as t (table_name, snapshot_key, defaults, ord)
    order by t.ord desc
  loop
    execute format('delete from public.%I where trip_id = $1', v_child.table_name) using p_trip_id;
  end loop;

  -- The trip's own fields come from the file; its identity and history stay.
  update public.trips t
  set (slug, title, summary, status, window_month, window_year, start_date, end_date, time_zone, countries, rents_car) = (
    select
      r.slug, r.title, r.summary, r.status, r.window_month, r.window_year, r.start_date, r.end_date, r.time_zone,
      coalesce(r.countries, '{}'), coalesce(r.rents_car, false)
    from jsonb_populate_record(
      jsonb_populate_record(null::public.trips, '{"status": "draft", "time_zone": "UTC"}'::jsonb),
      p_snapshot -> 'trip'
    ) as r
  )
  where t.id = p_trip_id;

  -- The file's records, as an import inserts them.
  for v_child in select * from public.trip_child_tables() loop
    v_rows := p_snapshot -> v_child.snapshot_key;

    if v_rows is null or v_rows = 'null'::jsonb then
      continue;
    end if;

    if jsonb_typeof(v_rows) <> 'array' then
      raise exception 'Snapshot key % must be an array', v_child.snapshot_key
        using errcode = 'TR422', detail = v_child.snapshot_key;
    end if;

    v_columns := public.trip_mutable_columns(v_child.table_name);

    -- Link tables have no id of their own.
    if v_child.table_name not in ('itinerary_item_places', 'trip_section_weather_places') then
      v_columns := array['id'] || v_columns;
    end if;

    -- Task completion comes with the file; attribution only for users who still exist.
    if v_child.table_name = 'trip_todos' then
      v_columns := v_columns || array['status', 'completed_at'];
    end if;

    select string_agg(format('%I', c), ', ') into v_column_list from unnest(v_columns) as c;

    execute format(
      'insert into public.%1$I (trip_id, %2$s) '
      'select $1, %3$s from jsonb_populate_recordset(jsonb_populate_record(null::public.%1$I, $3), $2) as r',
      v_child.table_name,
      v_column_list,
      (select string_agg(format('r.%I', c), ', ') from unnest(v_columns) as c)
    )
    using p_trip_id, v_rows, v_child.defaults;

    if v_child.table_name = 'trip_todos' then
      v_known_users := public.existing_user_ids(array(
        select (row_data ->> 'completed_by')::uuid
        from jsonb_array_elements(v_rows) as row_data
        where row_data ->> 'completed_by' is not null
      ));

      update public.trip_todos d
      set completed_by = src.completed_by
      from jsonb_to_recordset(v_rows) as src(id uuid, completed_by uuid)
      where d.trip_id = p_trip_id
        and d.id = src.id
        and d.status = 'done'
        and src.completed_by = any (v_known_users);
    end if;
  end loop;

  perform public.trip_validate(p_trip_id);

  update public.trips
  set revision = revision + 1
  where id = p_trip_id
  returning revision into v_revision;

  return v_revision;
end;
$$;

-- Unchanged: the app's server calls it, browsers never do.
revoke execute on function public.trip_replace_from_snapshot(uuid, uuid, bigint, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.trip_replace_from_snapshot(uuid, uuid, bigint, jsonb, uuid) to service_role;
