-- ============================================================================
-- Trip functions
-- ============================================================================
--
-- Every multi-row write runs inside one of these functions, so it commits or
-- rolls back as a whole. They are callable by the service role only and run
-- as the caller (security invoker).
--
-- Tenancy: every function that reads or writes a trip for a workspace member
-- takes p_workspace_id and only touches a trip of that workspace. A trip of
-- another workspace behaves exactly like one that does not exist.
--
-- Errors use custom SQLSTATEs the server maps to HTTP responses:
--   TR404  not found: unknown, in another trip, or in another workspace
--   TR409  conflict: stale trip revision or record version, an id that is
--          already used, or an operation key reused for another kind
--   TR422  invalid input (unknown table or column, broken trip invariant)
-- Foreign-key (23503), unique (23505) and check (23514) violations surface
-- as themselves.

-- ----------------------------------------------------------------------------
-- Registry: which tables and columns change sets may touch
-- ----------------------------------------------------------------------------
-- Keep in sync with the change-set column map on the server
-- (src/features/trips/server/persistence/change-columns.ts); an integration
-- test compares the two. id, trip_id, version and timestamps are never
-- writable; to-do status and completion change only through
-- trip_set_todo_status. The trip's dates are written only by the date-range
-- flow.

create or replace function public.trip_mutable_columns(p_table text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case p_table
    when 'trips' then array[
      'slug', 'title', 'summary', 'status', 'window_month', 'window_year', 'start_date', 'end_date',
      'time_zone'
    ]
    when 'trip_places' then array[
      'name', 'kind', 'locality', 'address', 'meal_types', 'notes', 'links', 'lat', 'lng',
      'google_place_id', 'maps_url', 'coordinate_source', 'sort_order'
    ]
    when 'trip_accommodations' then array[
      'name', 'area', 'address', 'place_id', 'check_in_date', 'check_out_date', 'status',
      'status_note', 'check_in_window', 'check_out_window', 'breakfast', 'kitchen', 'parking',
      'facilities', 'free_cancellation_until', 'links', 'reservation_url', 'note', 'sort_order'
    ]
    when 'trip_driving_plans' then array[
      'title', 'origin_text', 'destination_text', 'origin_place_id', 'destination_place_id',
      'estimated_travel', 'distance', 'notes', 'links', 'route_polyline', 'sort_order'
    ]
    when 'trip_driving_stops' then array[
      'plan_id', 'sort_order', 'label', 'is_optional', 'parking_tip', 'place_id'
    ]
    when 'trip_sections' then array[
      'date', 'title', 'summary', 'sort_order', 'start_text', 'travel_text', 'pace', 'rhythm_note',
      'theme_tag', 'overnight_kind', 'overnight_label', 'booking_note', 'driving_plan_id',
      'accommodation_id', 'weather_place_id', 'parking_place_id', 'details'
    ]
    when 'itinerary_items' then array[
      'section_id', 'type', 'title', 'description', 'state', 'priority', 'time_label', 'start_date',
      'start_time', 'start_time_zone', 'end_date', 'end_time', 'end_time_zone', 'location', 'links',
      'accommodation_id', 'driving_plan_id', 'sort_order'
    ]
    when 'itinerary_item_places' then array['item_id', 'place_id', 'sort_order']
    when 'trip_booking_items' then array['section_id', 'name', 'status', 'detail', 'link', 'sort_order']
    when 'trip_todo_categories' then array['title', 'subtitle', 'is_urgent', 'sort_order']
    when 'trip_todos' then array[
      'section_id', 'category_id', 'title', 'details', 'due_date', 'sort_order', 'visibility'
    ]
    when 'trip_notes' then array['section_id', 'item_id', 'kind', 'text', 'sort_order', 'visibility']
    when 'trip_resources' then array['title', 'url', 'kind', 'description', 'sort_order', 'visibility']
    when 'trip_private_details' then array[
      'category', 'fields', 'section_id', 'item_id', 'accommodation_id', 'booking_item_id',
      'place_id', 'driving_plan_id', 'sort_order'
    ]
  end;
$$;

-- Child tables in dependency order, with the snapshot key that holds them
-- and defaults for every NOT NULL column a snapshot row may omit.
create or replace function public.trip_child_tables()
returns table (table_name text, snapshot_key text, defaults jsonb)
language sql
immutable
set search_path = ''
as $$
  values
    ('trip_places', 'places', '{"kind": "other", "meal_types": [], "links": [], "sort_order": 0}'::jsonb),
    ('trip_accommodations', 'accommodations', '{"links": [], "sort_order": 0}'::jsonb),
    ('trip_driving_plans', 'driving_plans', '{"links": [], "sort_order": 0}'::jsonb),
    ('trip_driving_stops', 'driving_stops', '{"is_optional": false}'::jsonb),
    ('trip_sections', 'sections', '{"details": {}}'::jsonb),
    ('itinerary_items', 'items', '{"state": "tentative", "links": []}'::jsonb),
    ('itinerary_item_places', 'item_places', '{"sort_order": 0}'::jsonb),
    ('trip_booking_items', 'booking_items', '{"status": "pending"}'::jsonb),
    ('trip_todo_categories', 'todo_categories', '{"is_urgent": false}'::jsonb),
    ('trip_todos', 'todos', '{"status": "open", "visibility": "private"}'::jsonb),
    ('trip_notes', 'notes', '{"kind": "note", "visibility": "private"}'::jsonb),
    ('trip_resources', 'resources', '{"kind": "link", "visibility": "private"}'::jsonb),
    ('trip_private_details', 'private_details', '{"sort_order": 0}'::jsonb);
$$;


-- ----------------------------------------------------------------------------
-- Invariants checked at the end of every trip write
-- ----------------------------------------------------------------------------
-- The server also validates the resulting trip document before writing
-- (dates in order, real local times, currencies), so an exported trip always
-- re-imports; these are the rules the database enforces on its own.

create or replace function public.trip_validate(p_trip_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_start date;
  v_end date;
begin
  select start_date, end_date into v_start, v_end
  from public.trips
  where id = p_trip_id;

  -- Dated days need trip dates and must fall inside them.
  if exists (
    select 1
    from public.trip_sections
    where trip_id = p_trip_id
      and date is not null
      and (v_start is null or date < v_start or date > v_end)
  ) then
    raise exception 'A dated day falls outside the trip dates'
      using errcode = 'TR422', detail = 'trip_sections.date';
  end if;

  -- A note attached to an itinerary item sits in that item's day.
  if exists (
    select 1
    from public.trip_notes n
    join public.itinerary_items i on i.id = n.item_id
    where n.trip_id = p_trip_id
      and n.section_id is distinct from i.section_id
  ) then
    raise exception 'A note is attached to an item in another day'
      using errcode = 'TR422', detail = 'trip_notes.item_id';
  end if;

  -- Deferred uniqueness (sort orders) is checked now, inside the function.
  set constraints all immediate;
end;
$$;


-- ----------------------------------------------------------------------------
-- Reads
-- ----------------------------------------------------------------------------

-- The whole trip (no share links) in one statement, so it is one consistent
-- snapshot. Null when the trip does not exist in this workspace.
create or replace function public.trip_snapshot(p_workspace_id uuid, p_trip_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'trip', to_jsonb(t),
    'places', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.sort_order, x.created_at, x.id)
      from public.trip_places x where x.trip_id = t.id), '[]'::jsonb),
    'accommodations', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.sort_order, x.check_in_date nulls last, x.id)
      from public.trip_accommodations x where x.trip_id = t.id), '[]'::jsonb),
    'driving_plans', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.sort_order, x.id)
      from public.trip_driving_plans x where x.trip_id = t.id), '[]'::jsonb),
    'driving_stops', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.plan_id, x.sort_order)
      from public.trip_driving_stops x where x.trip_id = t.id), '[]'::jsonb),
    'sections', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.sort_order)
      from public.trip_sections x where x.trip_id = t.id), '[]'::jsonb),
    'items', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.section_id, x.sort_order)
      from public.itinerary_items x where x.trip_id = t.id), '[]'::jsonb),
    'item_places', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.item_id, x.sort_order, x.place_id)
      from public.itinerary_item_places x where x.trip_id = t.id), '[]'::jsonb),
    'booking_items', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.section_id, x.sort_order)
      from public.trip_booking_items x where x.trip_id = t.id), '[]'::jsonb),
    'todo_categories', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.sort_order)
      from public.trip_todo_categories x where x.trip_id = t.id), '[]'::jsonb),
    'todos', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.sort_order, x.id)
      from public.trip_todos x where x.trip_id = t.id), '[]'::jsonb),
    'notes', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.section_id nulls first, x.sort_order, x.id)
      from public.trip_notes x where x.trip_id = t.id), '[]'::jsonb),
    'resources', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.sort_order)
      from public.trip_resources x where x.trip_id = t.id), '[]'::jsonb),
    'private_details', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.sort_order, x.created_at, x.id)
      from public.trip_private_details x where x.trip_id = t.id), '[]'::jsonb)
  )
  from public.trips t
  where t.id = p_trip_id
    and t.workspace_id = p_workspace_id;
$$;

-- The Highlights access level's only read path, called after a share link
-- has been verified for this trip. Explicit column allowlists, shareable rows
-- only, and none of: private details, booking detail lines, reservation
-- links, admin booking notes, completion attribution, resources (never part
-- of Highlights in v1) or share links.
create or replace function public.highlights_trip_snapshot(p_trip_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'trip', jsonb_build_object(
      'id', t.id, 'slug', t.slug, 'title', t.title, 'summary', t.summary, 'status', t.status,
      'window_month', t.window_month, 'window_year', t.window_year, 'start_date', t.start_date,
      'end_date', t.end_date, 'time_zone', t.time_zone),
    'places', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'name', x.name, 'kind', x.kind, 'locality', x.locality, 'address', x.address,
        'meal_types', x.meal_types, 'notes', x.notes, 'links', x.links, 'lat', x.lat, 'lng', x.lng,
        'google_place_id', x.google_place_id, 'maps_url', x.maps_url, 'sort_order', x.sort_order)
        order by x.sort_order, x.created_at, x.id)
      from public.trip_places x where x.trip_id = t.id), '[]'::jsonb),
    'accommodations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'name', x.name, 'area', x.area, 'address', x.address, 'place_id', x.place_id,
        'check_in_date', x.check_in_date, 'check_out_date', x.check_out_date,
        'check_in_window', x.check_in_window, 'check_out_window', x.check_out_window,
        'links', x.links, 'sort_order', x.sort_order)
        order by x.sort_order, x.check_in_date nulls last, x.id)
      from public.trip_accommodations x where x.trip_id = t.id), '[]'::jsonb),
    'driving_plans', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'title', x.title, 'origin_text', x.origin_text,
        'destination_text', x.destination_text, 'origin_place_id', x.origin_place_id,
        'destination_place_id', x.destination_place_id, 'estimated_travel', x.estimated_travel,
        'distance', x.distance, 'notes', x.notes, 'links', x.links,
        'route_polyline', x.route_polyline, 'sort_order', x.sort_order)
        order by x.sort_order, x.id)
      from public.trip_driving_plans x where x.trip_id = t.id), '[]'::jsonb),
    'driving_stops', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'plan_id', x.plan_id, 'sort_order', x.sort_order, 'label', x.label,
        'is_optional', x.is_optional, 'parking_tip', x.parking_tip, 'place_id', x.place_id)
        order by x.plan_id, x.sort_order)
      from public.trip_driving_stops x where x.trip_id = t.id), '[]'::jsonb),
    'sections', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'date', x.date, 'title', x.title, 'summary', x.summary,
        'sort_order', x.sort_order, 'start_text', x.start_text, 'travel_text', x.travel_text,
        'pace', x.pace, 'rhythm_note', x.rhythm_note, 'theme_tag', x.theme_tag,
        'overnight_kind', x.overnight_kind, 'overnight_label', x.overnight_label,
        'driving_plan_id', x.driving_plan_id, 'accommodation_id', x.accommodation_id,
        'weather_place_id', x.weather_place_id, 'parking_place_id', x.parking_place_id,
        'details', x.details)
        order by x.sort_order)
      from public.trip_sections x where x.trip_id = t.id), '[]'::jsonb),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'section_id', x.section_id, 'type', x.type, 'title', x.title,
        'description', x.description, 'state', x.state, 'priority', x.priority,
        'time_label', x.time_label, 'start_date', x.start_date, 'start_time', x.start_time,
        'start_time_zone', x.start_time_zone, 'end_date', x.end_date, 'end_time', x.end_time,
        'end_time_zone', x.end_time_zone,
        'location', x.location, 'links', x.links, 'accommodation_id', x.accommodation_id,
        'driving_plan_id', x.driving_plan_id, 'sort_order', x.sort_order)
        order by x.section_id, x.sort_order)
      from public.itinerary_items x where x.trip_id = t.id), '[]'::jsonb),
    'item_places', coalesce((
      select jsonb_agg(jsonb_build_object(
        'item_id', x.item_id, 'place_id', x.place_id, 'sort_order', x.sort_order)
        order by x.item_id, x.sort_order, x.place_id)
      from public.itinerary_item_places x where x.trip_id = t.id), '[]'::jsonb),
    'booking_items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'section_id', x.section_id, 'name', x.name, 'status', x.status,
        'sort_order', x.sort_order)
        order by x.section_id, x.sort_order)
      from public.trip_booking_items x where x.trip_id = t.id), '[]'::jsonb),
    -- Only categories that hold at least one shareable task, so no empty
    -- headings hint at hidden ones.
    'todo_categories', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'title', x.title, 'subtitle', x.subtitle, 'is_urgent', x.is_urgent,
        'sort_order', x.sort_order)
        order by x.sort_order)
      from public.trip_todo_categories x
      where x.trip_id = t.id
        and exists (
          select 1 from public.trip_todos d
          where d.trip_id = t.id and d.category_id = x.id and d.visibility = 'shareable'
        )), '[]'::jsonb),
    'todos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'section_id', x.section_id, 'category_id', x.category_id, 'title', x.title,
        'details', x.details, 'status', x.status, 'due_date', x.due_date,
        'sort_order', x.sort_order)
        order by x.sort_order, x.id)
      from public.trip_todos x
      where x.trip_id = t.id and x.visibility = 'shareable'), '[]'::jsonb),
    'notes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'section_id', x.section_id, 'item_id', x.item_id, 'kind', x.kind,
        'text', x.text, 'sort_order', x.sort_order)
        order by x.section_id nulls first, x.sort_order, x.id)
      from public.trip_notes x
      where x.trip_id = t.id and x.visibility = 'shareable'), '[]'::jsonb)
  )
  from public.trips t
  where t.id = p_trip_id;
$$;

-- Share-link verification data for the server. Never exposed to browsers.
create or replace function public.share_link_lookup(p_link_id uuid)
returns table (
  link_id uuid,
  trip_id uuid,
  workspace_id uuid,
  access_level public.share_access_level,
  enabled boolean,
  revision integer,
  password_hash text,
  expires_at timestamptz
)
language sql
stable
set search_path = ''
as $$
  select l.id, l.trip_id, t.workspace_id, l.access_level, l.enabled, l.revision, l.password_hash,
    l.expires_at
  from public.trip_share_links l
  join public.trips t on t.id = l.trip_id
  where l.id = p_link_id;
$$;

-- Counts one unlock attempt in a fixed time window and reports whether the
-- bucket is still within its limit. Old windows are pruned as it goes.
create or replace function public.share_attempt_hit(
  p_bucket text,
  p_window_seconds integer,
  p_limit integer
)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_window timestamptz;
  v_attempts integer;
begin
  if p_window_seconds is null or p_window_seconds < 1 or p_limit is null or p_limit < 1 then
    raise exception 'Invalid throttle settings' using errcode = 'TR422';
  end if;

  v_window := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);

  insert into public.share_attempts (bucket, window_start, attempts)
  values (p_bucket, v_window, 1)
  on conflict (bucket, window_start)
  do update set attempts = public.share_attempts.attempts + 1
  returning attempts into v_attempts;

  if v_attempts = 1 then
    delete from public.share_attempts where window_start < now() - interval '2 days';
  end if;

  return v_attempts <= p_limit;
end;
$$;

-- Which of these ids are existing users. The service role cannot read
-- auth.users, so this runs with its owner's rights and answers nothing else.
create or replace function public.existing_user_ids(p_ids uuid[])
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(u.id), '{}')
  from auth.users u
  where u.id = any (p_ids);
$$;


-- ----------------------------------------------------------------------------
-- Writes
-- ----------------------------------------------------------------------------

-- Locks a trip of this workspace and returns its revision; TR404 otherwise.
create or replace function public.trip_lock(p_workspace_id uuid, p_trip_id uuid)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_revision bigint;
begin
  select revision into v_revision
  from public.trips
  where id = p_trip_id and workspace_id = p_workspace_id
  for update;

  if not found then
    raise exception 'Trip not found' using errcode = 'TR404';
  end if;

  return v_revision;
end;
$$;

-- Creates a whole trip in a workspace from a snapshot (create, import,
-- duplicate). The caller has already remapped every id. A repeated operation
-- key returns the trip the first call created; reusing a key for another kind
-- of operation is a conflict.
create or replace function public.trip_create_from_snapshot(
  p_workspace_id uuid,
  p_snapshot jsonb,
  p_op_key uuid,
  p_kind text,
  p_actor uuid
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_existing record;
  v_trip_id uuid;
  v_child record;
  v_rows jsonb;
  v_columns text[];
  v_column_list text;
  v_known_users uuid[];
begin
  if p_op_key is null or p_workspace_id is null then
    raise exception 'A workspace and an operation key are required' using errcode = 'TR422';
  end if;

  insert into public.trip_operations (workspace_id, op_key, kind, actor)
  values (p_workspace_id, p_op_key, p_kind, p_actor)
  on conflict (workspace_id, op_key) do nothing;

  if not found then
    select trip_id, kind into v_existing
    from public.trip_operations
    where workspace_id = p_workspace_id and op_key = p_op_key;

    if v_existing.kind <> p_kind then
      raise exception 'This operation key was used for another operation'
        using errcode = 'TR409', detail = 'op_key';
    end if;

    if v_existing.trip_id is null then
      raise exception 'The trip created by this operation no longer exists'
        using errcode = 'TR404';
    end if;

    return v_existing.trip_id;
  end if;

  delete from public.trip_operations where created_at < now() - interval '30 days';

  if jsonb_typeof(p_snapshot -> 'trip') <> 'object' then
    raise exception 'The snapshot has no trip' using errcode = 'TR422', detail = 'trip';
  end if;

  v_trip_id := coalesce((p_snapshot -> 'trip' ->> 'id')::uuid, gen_random_uuid());

  insert into public.trips (
    id, workspace_id, slug, title, summary, status, window_month, window_year, start_date,
    end_date, time_zone, created_by
  )
  select
    v_trip_id, p_workspace_id, r.slug, r.title, r.summary, r.status, r.window_month,
    r.window_year, r.start_date, r.end_date, r.time_zone, p_actor
  from jsonb_populate_record(
    jsonb_populate_record(null::public.trips, '{"status": "draft", "time_zone": "UTC"}'::jsonb),
    p_snapshot -> 'trip'
  ) as r;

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

    if v_child.table_name <> 'itinerary_item_places' then
      v_columns := array['id'] || v_columns;
    end if;

    -- Imports and copies keep task completion; attribution is kept only
    -- when that user still exists here.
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
    using v_trip_id, v_rows, v_child.defaults;

    if v_child.table_name = 'trip_todos' then
      v_known_users := public.existing_user_ids(array(
        select (row_data ->> 'completed_by')::uuid
        from jsonb_array_elements(v_rows) as row_data
        where row_data ->> 'completed_by' is not null
      ));

      update public.trip_todos d
      set completed_by = src.completed_by
      from jsonb_to_recordset(v_rows) as src(id uuid, completed_by uuid)
      where d.trip_id = v_trip_id
        and d.id = src.id
        and d.status = 'done'
        and src.completed_by = any (v_known_users);
    end if;
  end loop;

  perform public.trip_validate(v_trip_id);

  update public.trip_operations
  set trip_id = v_trip_id
  where workspace_id = p_workspace_id and op_key = p_op_key;

  return v_trip_id;
end;
$$;

-- Applies one change set to one trip of a workspace atomically and returns
-- the new revision.
--
-- p_changes is a JSON array of operations:
--   {"op": "insert", "table": "<table>", "row": {"id": "<new uuid>", ...}}
--   {"op": "update", "table": "<table>", "row": {"id": "<uuid>", ...}, "expectedVersion": n}
--   {"op": "delete", "table": "<table>", "id": "<uuid>", "expectedVersion": n}
-- The trip itself is updated with {"op": "update", "table": "trips", "row": {...}}.
-- itinerary_item_places has no id: insert links (or re-orders) and delete
-- unlinks by row.item_id and row.place_id.
--
-- insert fails on an id that is already used (TR409), so a create never
-- overwrites; update and delete fail on a record that is not in this trip
-- (TR404), so a stale edit never brings a deleted record back. Moving an item
-- to another day moves its notes with it.
create or replace function public.trip_apply_changes(
  p_workspace_id uuid,
  p_trip_id uuid,
  p_expected_revision bigint,
  p_changes jsonb,
  p_actor uuid
)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_revision bigint;
  v_change jsonb;
  v_op text;
  v_table text;
  v_row jsonb;
  v_allowed text[];
  v_unknown text[];
  v_columns text[];
  v_id uuid;
  v_owner uuid;
  v_version integer;
  v_expected integer;
  v_count integer;
begin
  v_revision := public.trip_lock(p_workspace_id, p_trip_id);

  if p_expected_revision is not null and p_expected_revision <> v_revision then
    raise exception 'The trip changed since this edit was prepared'
      using errcode = 'TR409', detail = format('expected %s, current %s', p_expected_revision, v_revision);
  end if;

  if jsonb_typeof(p_changes) <> 'array' or jsonb_array_length(p_changes) > 2000 then
    raise exception 'Changes must be an array of at most 2000 operations' using errcode = 'TR422';
  end if;

  for v_change in select * from jsonb_array_elements(p_changes) loop
    v_op := v_change ->> 'op';
    v_table := v_change ->> 'table';
    v_allowed := public.trip_mutable_columns(v_table);
    v_expected := (v_change ->> 'expectedVersion')::integer;
    v_row := v_change -> 'row';

    if v_allowed is null then
      raise exception 'Table % cannot be changed', coalesce(v_table, '(none)')
        using errcode = 'TR422', detail = 'table';
    end if;

    if v_op is null or v_op not in ('insert', 'update', 'delete') then
      raise exception 'Unknown operation %', coalesce(v_op, '(none)') using errcode = 'TR422';
    end if;

    -- Links between items and places.
    if v_table = 'itinerary_item_places' then
      if v_op = 'insert' then
        insert into public.itinerary_item_places (trip_id, item_id, place_id, sort_order)
        values (
          p_trip_id,
          (v_row ->> 'item_id')::uuid,
          (v_row ->> 'place_id')::uuid,
          coalesce((v_row ->> 'sort_order')::integer, 0)
        )
        on conflict (item_id, place_id) do update
          set sort_order = excluded.sort_order
          where public.itinerary_item_places.trip_id = p_trip_id;
      elsif v_op = 'delete' then
        delete from public.itinerary_item_places
        where trip_id = p_trip_id
          and item_id = (v_row ->> 'item_id')::uuid
          and place_id = (v_row ->> 'place_id')::uuid;
      else
        raise exception 'Item-place links are inserted or deleted' using errcode = 'TR422';
      end if;

      get diagnostics v_count = row_count;

      if v_count = 0 then
        raise exception 'Record not found' using errcode = 'TR404', detail = v_table;
      end if;

      continue;
    end if;

    if v_op in ('insert', 'update') then
      if jsonb_typeof(v_row) <> 'object' then
        raise exception 'This operation needs a row' using errcode = 'TR422';
      end if;

      select array_agg(k) into v_unknown
      from jsonb_object_keys(v_row) as k
      where k <> 'id' and not (k = any (v_allowed));

      if v_unknown is not null then
        raise exception 'Column(s) % of % cannot be changed', array_to_string(v_unknown, ', '), v_table
          using errcode = 'TR422', detail = v_table || '.' || v_unknown[1];
      end if;

      select array_agg(k) into v_columns
      from jsonb_object_keys(v_row) as k
      where k <> 'id';
    end if;

    -- The trip row itself.
    if v_table = 'trips' then
      if v_op <> 'update' then
        raise exception 'The trip itself is only updated here' using errcode = 'TR422';
      end if;

      if v_row ? 'id' and (v_row ->> 'id')::uuid <> p_trip_id then
        raise exception 'Trip not found' using errcode = 'TR404';
      end if;

      if v_columns is not null then
        execute format(
          'update public.trips t set (%1$s) = (select %2$s from jsonb_populate_record(null::public.trips, $1) as r) where t.id = $2',
          (select string_agg(format('%I', c), ', ') from unnest(v_columns) as c),
          (select string_agg(format('r.%I', c), ', ') from unnest(v_columns) as c)
        )
        using v_row, p_trip_id;
      end if;

      continue;
    end if;

    v_id := coalesce((v_row ->> 'id')::uuid, (v_change ->> 'id')::uuid);

    if v_id is null then
      raise exception 'The operation needs an id' using errcode = 'TR422', detail = v_table || '.id';
    end if;

    execute format('select trip_id, version from public.%I where id = $1 for update', v_table)
    into v_owner, v_version
    using v_id;

    if v_op = 'insert' then
      if v_owner is not null then
        raise exception 'This id is already used' using errcode = 'TR409', detail = v_table || '.id';
      end if;

      v_columns := array['id'] || coalesce(v_columns, '{}');

      execute format(
        'insert into public.%1$I (trip_id, %2$s) select $2, %3$s from jsonb_populate_record(null::public.%1$I, $1) as r',
        v_table,
        (select string_agg(format('%I', c), ', ') from unnest(v_columns) as c),
        (select string_agg(format('r.%I', c), ', ') from unnest(v_columns) as c)
      )
      using v_row, p_trip_id;

      continue;
    end if;

    if v_owner is distinct from p_trip_id then
      raise exception 'Record not found' using errcode = 'TR404', detail = v_table;
    end if;

    if v_expected is not null and v_expected <> v_version then
      raise exception 'The record changed since this edit was prepared'
        using errcode = 'TR409', detail = v_table;
    end if;

    if v_op = 'delete' then
      execute format('delete from public.%I where id = $1', v_table) using v_id;
      continue;
    end if;

    if v_columns is not null then
      execute format(
        'update public.%1$I t set (%2$s) = (select %3$s from jsonb_populate_record(null::public.%1$I, $1) as r), '
        'version = t.version + 1 where t.id = $2',
        v_table,
        (select string_agg(format('%I', c), ', ') from unnest(v_columns) as c),
        (select string_agg(format('r.%I', c), ', ') from unnest(v_columns) as c)
      )
      using v_row, v_id;

      -- An item's notes follow it to its new day.
      if v_table = 'itinerary_items' and 'section_id' = any (v_columns) then
        update public.trip_notes
        set section_id = (v_row ->> 'section_id')::uuid
        where trip_id = p_trip_id and item_id = v_id;
      end if;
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

-- Marks one to-do done or open. Last write wins and only the to-do's version
-- changes, never the trip revision, so ticking during the trip never makes an
-- open date-range or MCP preview stale. Marking an already-done task done
-- again keeps its original completion time and author.
create or replace function public.trip_set_todo_status(
  p_workspace_id uuid,
  p_trip_id uuid,
  p_todo_id uuid,
  p_status public.todo_status,
  p_actor uuid
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  update public.trip_todos d
  set
    completed_at = case
      when p_status = 'done' then case when d.status = 'done' then d.completed_at else now() end
    end,
    completed_by = case
      when p_status = 'done' then case when d.status = 'done' then d.completed_by else p_actor end
    end,
    status = p_status,
    version = d.version + 1
  from public.trips t
  where d.id = p_todo_id
    and d.trip_id = p_trip_id
    and t.id = d.trip_id
    and t.workspace_id = p_workspace_id
  returning jsonb_build_object(
    'id', d.id, 'status', d.status, 'completed_at', d.completed_at,
    'completed_by', d.completed_by, 'version', d.version
  )
  into v_result;

  if v_result is null then
    raise exception 'To-do not found' using errcode = 'TR404';
  end if;

  return v_result;
end;
$$;

-- Deletes a trip of a workspace with all of its rows and share links (cascade).
create or replace function public.trip_delete(
  p_workspace_id uuid,
  p_trip_id uuid,
  p_expected_revision bigint
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_revision bigint;
begin
  v_revision := public.trip_lock(p_workspace_id, p_trip_id);

  if p_expected_revision is not null and p_expected_revision <> v_revision then
    raise exception 'The trip changed since deletion was confirmed'
      using errcode = 'TR409', detail = format('expected %s, current %s', p_expected_revision, v_revision);
  end if;

  delete from public.trips where id = p_trip_id;
end;
$$;


-- ----------------------------------------------------------------------------
-- Grants: service role only
-- ----------------------------------------------------------------------------

do $$
declare
  v_function regprocedure;
begin
  for v_function in
    select p.oid::regprocedure
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'trip_mutable_columns', 'trip_child_tables', 'trip_validate', 'trip_snapshot',
        'highlights_trip_snapshot', 'share_link_lookup', 'share_attempt_hit', 'existing_user_ids',
        'trip_lock', 'trip_create_from_snapshot', 'trip_apply_changes', 'trip_set_todo_status',
        'trip_delete'
      )
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', v_function);
    execute format('grant execute on function %s to service_role', v_function);
  end loop;
end;
$$;
