-- ----------------------------------------------------------------------------
-- A day's own time zone (Trip JSON v6).
--
-- A trip has one time zone, but a trip that starts in Bucharest and spends
-- days in Sydney before New Zealand lives on three clocks. A day may now name
-- its own zone; "today", Now / Next and the times on that day are read on it,
-- and the trip's zone is the fallback. It is shareable (Highlights viewers'
-- Travel opens on today too), so the Highlights snapshot returns it.
--
-- `trip_snapshot` (to_jsonb) and the create / replace functions (driven by
-- `trip_mutable_columns`) pick the column up without other changes.
-- ----------------------------------------------------------------------------

alter table public.trip_sections
  add column time_zone text check (length(time_zone) <= 64);

create trigger trip_sections_validate_time_zone
before insert or update of time_zone on public.trip_sections
for each row execute function public.handle_validate_time_zone();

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
      'accommodation_id', 'parking_place_id', 'details', 'time_zone'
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
        'parking_place_id', x.parking_place_id, 'details', x.details, 'time_zone', x.time_zone)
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
