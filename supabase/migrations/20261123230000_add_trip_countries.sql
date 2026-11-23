-- Countries a trip visits, as ISO 3166-1 alpha-2 codes in the order the
-- planner chose (e.g. {NZ,AU}). Shareable trip information: the Highlights
-- read includes it. Trip JSON v2 carries it as `countries`.

alter table public.trips
  add column countries text[] not null default '{}'
    constraint trips_countries_check check (
      cardinality(countries) <= 30
      and array_to_string(countries, ',') ~ '^([A-Z]{2}(,[A-Z]{2})*)?$'
    );

-- Change sets may set countries like any other trip field.

create or replace function public.trip_mutable_columns(p_table text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case p_table
    when 'trips' then array[
      'slug', 'title', 'summary', 'status', 'window_month', 'window_year', 'start_date', 'end_date',
      'time_zone', 'countries'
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

-- New, imported and duplicated trips keep their countries.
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
    end_date, time_zone, countries, created_by
  )
  select
    v_trip_id, p_workspace_id, r.slug, r.title, r.summary, r.status, r.window_month,
    r.window_year, r.start_date, r.end_date, r.time_zone, coalesce(r.countries, '{}'), p_actor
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

-- Highlights viewers see the countries too.
create or replace function public.highlights_trip_snapshot(p_workspace_id uuid, p_trip_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'trip', jsonb_build_object(
      'id', t.id, 'slug', t.slug, 'title', t.title, 'summary', t.summary, 'status', t.status,
      'window_month', t.window_month, 'window_year', t.window_year, 'start_date', t.start_date,
      'end_date', t.end_date, 'time_zone', t.time_zone, 'countries', t.countries),
    'places', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'name', x.name, 'kind', x.kind, 'locality', x.locality, 'address', x.address,
        'meal_types', x.meal_types, 'notes', x.notes, 'links', x.links, 'lat', x.lat, 'lng', x.lng,
        'coordinate_source', x.coordinate_source, 'google_place_id', x.google_place_id,
        'maps_url', x.maps_url, 'sort_order', x.sort_order)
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
        'visibility', x.visibility, 'sort_order', x.sort_order)
        order by x.sort_order, x.id)
      from public.trip_todos x
      where x.trip_id = t.id and x.visibility = 'shareable'), '[]'::jsonb),
    'notes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'section_id', x.section_id, 'item_id', x.item_id, 'kind', x.kind,
        'text', x.text, 'visibility', x.visibility, 'sort_order', x.sort_order)
        order by x.section_id nulls first, x.sort_order, x.id)
      from public.trip_notes x
      where x.trip_id = t.id and x.visibility = 'shareable'), '[]'::jsonb)
  )
  from public.trips t
  where t.id = p_trip_id
    and t.workspace_id = p_workspace_id;
$$;
