-- Rental cars (Trip JSON v4). A trip says whether the travellers rent a car
-- (`rentsCar`) and lists its rentals (`carRentals`), each picked up and
-- dropped off on a date, optionally at a time and a place. A rental's
-- reservation link is private, like a hotel's; private details may target a
-- rental. Itinerary items gain an optional Google place id, like places.

-- ----------------------------------------------------------------------------
-- Trip flag
-- ----------------------------------------------------------------------------

alter table public.trips
  add column rents_car boolean not null default false;

-- Trips planned with driving plans are taken to rent a car, as the v3 → v4
-- document upgrade does for imported files.
update public.trips t
set rents_car = true
where exists (select 1 from public.trip_driving_plans p where p.trip_id = t.id);

-- ----------------------------------------------------------------------------
-- Item Google place id
-- ----------------------------------------------------------------------------

alter table public.itinerary_items
  add column google_place_id text check (length(google_place_id) <= 300);

-- ----------------------------------------------------------------------------
-- Car rentals
-- ----------------------------------------------------------------------------

create table public.trip_car_rentals (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  company text not null check (length(btrim(company)) between 1 and 200),
  vehicle text check (length(vehicle) <= 100),
  pick_up_date date not null,
  pick_up_time time,
  pick_up_location text check (length(pick_up_location) <= 500),
  pick_up_place_id uuid,
  drop_off_date date not null,
  drop_off_time time,
  drop_off_location text check (length(drop_off_location) <= 500),
  drop_off_place_id uuid,
  status public.booking_status,
  notes text check (length(notes) <= 4000),
  -- Shareable links (depot directions, pin).
  links jsonb not null default '[]' check (public.is_link_list(links)),
  -- Admin and Full trip only.
  reservation_url text check (reservation_url ~ '^https?://' and length(reservation_url) <= 2048),

  sort_order integer not null default 0,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (trip_id, id),
  constraint trip_car_rentals_dates check (drop_off_date >= pick_up_date),
  -- A same-day rental with both times ends after it starts.
  constraint trip_car_rentals_times check (
    drop_off_date > pick_up_date
    or pick_up_time is null
    or drop_off_time is null
    or drop_off_time > pick_up_time
  )
);

-- Same-trip places; deleting a place clears only the reference.
alter table public.trip_car_rentals
  add constraint trip_car_rentals_pick_up_place_fk foreign key (trip_id, pick_up_place_id)
    references public.trip_places (trip_id, id) on delete set null (pick_up_place_id),
  add constraint trip_car_rentals_drop_off_place_fk foreign key (trip_id, drop_off_place_id)
    references public.trip_places (trip_id, id) on delete set null (drop_off_place_id);

create index trip_car_rentals_trip_idx on public.trip_car_rentals (trip_id, sort_order);
create index trip_car_rentals_pick_up_place_idx on public.trip_car_rentals (trip_id, pick_up_place_id);
create index trip_car_rentals_drop_off_place_idx on public.trip_car_rentals (trip_id, drop_off_place_id);

create trigger trip_car_rentals_updated_at
before update on public.trip_car_rentals
for each row execute function public.handle_updated_at();

-- Nothing for browser roles, like every other trip table.
alter table public.trip_car_rentals enable row level security;
revoke all on table public.trip_car_rentals from public, anon, authenticated;
grant all on table public.trip_car_rentals to service_role;

-- ----------------------------------------------------------------------------
-- Private details may target a rental
-- ----------------------------------------------------------------------------

alter table public.trip_private_details
  add column car_rental_id uuid;

alter table public.trip_private_details
  add constraint trip_private_details_car_rental_fk foreign key (trip_id, car_rental_id)
    references public.trip_car_rentals (trip_id, id) on delete cascade,
  drop constraint trip_private_details_one_target,
  add constraint trip_private_details_one_target check (
    num_nonnulls(
      section_id, item_id, accommodation_id, booking_item_id, place_id, driving_plan_id, car_rental_id
    ) <= 1
  );

create index trip_private_details_car_rental_idx on public.trip_private_details (trip_id, car_rental_id);


-- ----------------------------------------------------------------------------
-- Functions: the latest definition of each, with rentals added
-- ----------------------------------------------------------------------------

create or replace function public.trip_mutable_columns(p_table text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case p_table
    when 'trips' then array[
      'slug', 'title', 'summary', 'status', 'window_month', 'window_year', 'start_date', 'end_date',
      'time_zone', 'countries', 'rents_car'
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
    when 'trip_car_rentals' then array[
      'company', 'vehicle', 'pick_up_date', 'pick_up_time', 'pick_up_location', 'pick_up_place_id',
      'drop_off_date', 'drop_off_time', 'drop_off_location', 'drop_off_place_id', 'status', 'notes',
      'links', 'reservation_url', 'sort_order'
    ]
    when 'trip_sections' then array[
      'date', 'title', 'summary', 'sort_order', 'start_text', 'travel_text', 'pace', 'rhythm_note',
      'theme_tag', 'overnight_kind', 'overnight_label', 'booking_note', 'driving_plan_id',
      'accommodation_id', 'parking_place_id', 'details'
    ]
    when 'itinerary_items' then array[
      'section_id', 'type', 'title', 'description', 'state', 'priority', 'time_label', 'start_date',
      'start_time', 'start_time_zone', 'end_date', 'end_time', 'end_time_zone', 'location', 'links',
      'accommodation_id', 'driving_plan_id', 'google_place_id', 'sort_order'
    ]
    when 'itinerary_item_places' then array['item_id', 'place_id', 'sort_order']
    when 'trip_section_weather_places' then array['section_id', 'place_id', 'sort_order']
    when 'trip_booking_items' then array['section_id', 'name', 'status', 'detail', 'link', 'sort_order']
    when 'trip_todo_categories' then array['title', 'subtitle', 'is_urgent', 'sort_order']
    when 'trip_todos' then array[
      'section_id', 'category_id', 'title', 'details', 'due_date', 'sort_order', 'visibility'
    ]
    when 'trip_notes' then array['section_id', 'item_id', 'kind', 'text', 'sort_order', 'visibility']
    when 'trip_resources' then array['title', 'url', 'kind', 'description', 'sort_order', 'visibility']
    when 'trip_private_details' then array[
      'category', 'fields', 'section_id', 'item_id', 'accommodation_id', 'booking_item_id',
      'place_id', 'driving_plan_id', 'car_rental_id', 'sort_order'
    ]
  end;
$$;

-- Child tables in dependency order, with the snapshot key that holds them
-- and defaults for every NOT NULL column a snapshot row may omit. Rentals
-- come after places (they reference them) and before private details.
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
    ('trip_car_rentals', 'car_rentals', '{"links": [], "sort_order": 0}'::jsonb),
    ('trip_sections', 'sections', '{"details": {}}'::jsonb),
    ('itinerary_items', 'items', '{"state": "tentative", "links": []}'::jsonb),
    ('itinerary_item_places', 'item_places', '{"sort_order": 0}'::jsonb),
    ('trip_section_weather_places', 'section_weather_places', '{"sort_order": 0}'::jsonb),
    ('trip_booking_items', 'booking_items', '{"status": "pending"}'::jsonb),
    ('trip_todo_categories', 'todo_categories', '{"is_urgent": false}'::jsonb),
    ('trip_todos', 'todos', '{"status": "open", "visibility": "private"}'::jsonb),
    ('trip_notes', 'notes', '{"kind": "note", "visibility": "private"}'::jsonb),
    ('trip_resources', 'resources', '{"kind": "link", "visibility": "private"}'::jsonb),
    ('trip_private_details', 'private_details', '{"sort_order": 0}'::jsonb);
$$;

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
    'car_rentals', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.sort_order, x.pick_up_date, x.id)
      from public.trip_car_rentals x where x.trip_id = t.id), '[]'::jsonb),
    'sections', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.sort_order)
      from public.trip_sections x where x.trip_id = t.id), '[]'::jsonb),
    'items', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.section_id, x.sort_order)
      from public.itinerary_items x where x.trip_id = t.id), '[]'::jsonb),
    'item_places', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.item_id, x.sort_order, x.place_id)
      from public.itinerary_item_places x where x.trip_id = t.id), '[]'::jsonb),
    'section_weather_places', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.section_id, x.sort_order, x.place_id)
      from public.trip_section_weather_places x where x.trip_id = t.id), '[]'::jsonb),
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

-- Creates a whole trip in a workspace from a snapshot (create, import,
-- duplicate). Child tables, rentals included, are inserted generically from
-- trip_child_tables; the trip row now carries rents_car.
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
    end_date, time_zone, countries, rents_car, created_by
  )
  select
    v_trip_id, p_workspace_id, r.slug, r.title, r.summary, r.status, r.window_month,
    r.window_year, r.start_date, r.end_date, r.time_zone, coalesce(r.countries, '{}'),
    coalesce(r.rents_car, false), p_actor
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

    -- Link tables have no id of their own.
    if v_child.table_name not in ('itinerary_item_places', 'trip_section_weather_places') then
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

-- trip_apply_changes needs no change: trip_car_rentals has an id and a
-- version, so it goes through the generic insert/update/delete path, limited
-- to the columns trip_mutable_columns allows.

-- Highlights viewers see whether the trip rents a car, its rentals without
-- their status, notes or reservation link, and an item's Google place id.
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
      'end_date', t.end_date, 'time_zone', t.time_zone, 'countries', t.countries,
      'rents_car', t.rents_car),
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
    -- Shareable rental columns only: no status, notes or reservation_url.
    'car_rentals', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'company', x.company, 'vehicle', x.vehicle,
        'pick_up_date', x.pick_up_date, 'pick_up_time', x.pick_up_time,
        'pick_up_location', x.pick_up_location, 'pick_up_place_id', x.pick_up_place_id,
        'drop_off_date', x.drop_off_date, 'drop_off_time', x.drop_off_time,
        'drop_off_location', x.drop_off_location, 'drop_off_place_id', x.drop_off_place_id,
        'links', x.links, 'sort_order', x.sort_order)
        order by x.sort_order, x.pick_up_date, x.id)
      from public.trip_car_rentals x where x.trip_id = t.id), '[]'::jsonb),
    'sections', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'date', x.date, 'title', x.title, 'summary', x.summary,
        'sort_order', x.sort_order, 'start_text', x.start_text, 'travel_text', x.travel_text,
        'pace', x.pace, 'rhythm_note', x.rhythm_note, 'theme_tag', x.theme_tag,
        'overnight_kind', x.overnight_kind, 'overnight_label', x.overnight_label,
        'driving_plan_id', x.driving_plan_id, 'accommodation_id', x.accommodation_id,
        'parking_place_id', x.parking_place_id, 'details', x.details)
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
        'driving_plan_id', x.driving_plan_id, 'google_place_id', x.google_place_id,
        'sort_order', x.sort_order)
        order by x.section_id, x.sort_order)
      from public.itinerary_items x where x.trip_id = t.id), '[]'::jsonb),
    'item_places', coalesce((
      select jsonb_agg(jsonb_build_object(
        'item_id', x.item_id, 'place_id', x.place_id, 'sort_order', x.sort_order)
        order by x.item_id, x.sort_order, x.place_id)
      from public.itinerary_item_places x where x.trip_id = t.id), '[]'::jsonb),
    -- Weather places are shareable trip information, like the places themselves.
    'section_weather_places', coalesce((
      select jsonb_agg(jsonb_build_object(
        'section_id', x.section_id, 'place_id', x.place_id, 'sort_order', x.sort_order)
        order by x.section_id, x.sort_order, x.place_id)
      from public.trip_section_weather_places x where x.trip_id = t.id), '[]'::jsonb),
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
