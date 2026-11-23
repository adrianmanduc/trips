-- ============================================================================
-- Trip schema
-- ============================================================================
--
-- Every trip belongs to one workspace (the tenant). Every trip-owned row
-- carries a required trip_id, and every relationship between trip-owned rows
-- is a composite foreign key (trip_id, x_id) -> x(trip_id, id). A row can
-- therefore only reference records of its own trip, and through it its own
-- workspace: a cross-trip id fails here regardless of what the app sends.
--
-- Browser roles (anon, authenticated) get no access at all. Trusted server
-- code uses the service role through the functions in the next migration.
-- See docs/implementation-plan.md (Database, Access model).

-- ----------------------------------------------------------------------------
-- Types
-- ----------------------------------------------------------------------------

create type public.trip_status as enum ('draft', 'planned', 'archived');
create type public.section_pace as enum ('relaxed', 'moderate', 'busy', 'travel_day', 'flexible');
create type public.overnight_kind as enum ('place', 'in_transit', 'none');
create type public.item_type as enum ('flight', 'drive', 'lodging', 'activity', 'venue', 'meal', 'note');
create type public.item_state as enum ('idea', 'tentative', 'confirmed');
create type public.item_priority as enum ('must', 'flexible', 'optional', 'booked');
create type public.place_kind as enum (
  'restaurant', 'cafe', 'attraction', 'parking', 'weather', 'lodging', 'airport', 'stop', 'other'
);
create type public.coordinate_source as enum ('manual', 'maps_url', 'import', 'google_places');
create type public.booking_status as enum (
  'booked_paid', 'booked', 'required', 'optional', 'no_booking', 'pending'
);
create type public.todo_status as enum ('open', 'done');
create type public.content_visibility as enum ('shareable', 'private');
create type public.note_kind as enum (
  'note', 'tip', 'warning', 'decision', 'preference', 'open_question', 'idea'
);
create type public.resource_kind as enum ('google_drive', 'link');
create type public.private_detail_category as enum (
  'price', 'personal', 'booking_reference', 'private_note'
);
create type public.share_access_level as enum ('full', 'highlights');


-- ----------------------------------------------------------------------------
-- Helpers
-- ----------------------------------------------------------------------------

create or replace function public.handle_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- IANA zone names known to this Postgres build.
create or replace function public.is_valid_time_zone(p_zone text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_zone is not null
    and exists (select 1 from pg_catalog.pg_timezone_names where name = p_zone);
$$;

-- Validates whichever of time_zone / start_time_zone / end_time_zone the
-- row has.
create or replace function public.handle_validate_time_zone()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_row jsonb := to_jsonb(new);
  v_column text;
begin
  foreach v_column in array array['time_zone', 'start_time_zone', 'end_time_zone'] loop
    if v_row ->> v_column is not null and not public.is_valid_time_zone(v_row ->> v_column) then
      raise exception 'Unknown time zone'
        using errcode = 'TR422', detail = v_column;
    end if;
  end loop;

  return new;
end;
$$;

-- Ordered {label, url} link lists stored as jsonb arrays.
create or replace function public.is_link_list(p_value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_value) = 'array'
    and jsonb_array_length(p_value) <= 20
    and not exists (
      select 1
      from jsonb_array_elements(p_value) as link
      where jsonb_typeof(link) <> 'object'
        or jsonb_typeof(link -> 'url') <> 'string'
        or (link ->> 'url') !~ '^https?://'
        or length(link ->> 'url') > 2048
    );
$$;


-- ----------------------------------------------------------------------------
-- Trips
-- ----------------------------------------------------------------------------

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  -- Tenant boundary. Every function that reads or writes a trip checks it.
  workspace_id uuid not null
    references public.workspaces(id)
    on delete cascade,
  slug text not null
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  title text not null
    check (length(btrim(title)) between 1 and 200),
  summary text
    check (length(summary) <= 4000),
  status public.trip_status not null default 'draft',

  -- Planning window: a month with an optional year, or exact dates.
  window_month smallint
    check (window_month between 1 and 12),
  window_year smallint
    check (window_year between 1900 and 2200),
  start_date date,
  end_date date,
  time_zone text not null default 'UTC',

  revision bigint not null default 1
    check (revision >= 1),
  created_by uuid
    references auth.users(id)
    on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint trips_window_check check (
    (start_date is null and end_date is null)
    or (
      start_date is not null
      and end_date is not null
      and end_date >= start_date
      and end_date - start_date <= 366
      and window_month is null
      and window_year is null
    )
  ),
  constraint trips_window_year_needs_month check (window_year is null or window_month is not null)
);

comment on table public.trips is
  'A trip. All trip-owned rows reference it and are deleted with it.';
comment on column public.trips.revision is
  'Bumped on every structural write; writes that could conflict present the revision they were built from.';


-- ----------------------------------------------------------------------------
-- Trip-owned tables (foreign keys between them are added further below)
-- ----------------------------------------------------------------------------

create table public.trip_places (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 200),
  kind public.place_kind not null default 'other',
  locality text check (length(locality) <= 200),
  address text check (length(address) <= 500),
  meal_types text[] not null default '{}'
    check (cardinality(meal_types) <= 10),
  notes text check (length(notes) <= 4000),
  links jsonb not null default '[]' check (public.is_link_list(links)),

  -- Map fields (Milestone 3), optional in v1.
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  google_place_id text check (length(google_place_id) <= 300),
  maps_url text check (maps_url ~ '^https://' and length(maps_url) <= 2048),
  coordinate_source public.coordinate_source,

  sort_order integer not null default 0,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (trip_id, id),
  constraint trip_places_coordinates_pair check ((lat is null) = (lng is null)),
  constraint trip_places_coordinate_source check (lat is null or coordinate_source is not null)
);

create table public.trip_accommodations (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 200),
  area text check (length(area) <= 200),
  address text check (length(address) <= 500),
  place_id uuid,
  check_in_date date,
  check_out_date date,
  status public.booking_status,
  status_note text check (length(status_note) <= 500),
  check_in_window text check (length(check_in_window) <= 100),
  check_out_window text check (length(check_out_window) <= 100),
  breakfast text check (length(breakfast) <= 300),
  kitchen text check (length(kitchen) <= 300),
  parking text check (length(parking) <= 500),
  facilities text check (length(facilities) <= 1000),
  free_cancellation_until date,
  -- Shareable links (directions, pin).
  links jsonb not null default '[]' check (public.is_link_list(links)),
  -- Admin and Full trip only.
  reservation_url text check (reservation_url ~ '^https?://' and length(reservation_url) <= 2048),
  note text check (length(note) <= 4000),

  sort_order integer not null default 0,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (trip_id, id),
  constraint trip_accommodations_dates check (
    check_in_date is null or check_out_date is null or check_out_date > check_in_date
  )
);

create table public.trip_driving_plans (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 200),
  origin_text text check (length(origin_text) <= 300),
  destination_text text check (length(destination_text) <= 300),
  origin_place_id uuid,
  destination_place_id uuid,
  estimated_travel text check (length(estimated_travel) <= 100),
  distance text check (length(distance) <= 100),
  notes text check (length(notes) <= 4000),
  links jsonb not null default '[]' check (public.is_link_list(links)),
  route_polyline text check (length(route_polyline) <= 200000),

  sort_order integer not null default 0,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (trip_id, id)
);

create table public.trip_driving_stops (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  plan_id uuid not null,
  sort_order integer not null,
  label text not null check (length(btrim(label)) between 1 and 300),
  is_optional boolean not null default false,
  parking_tip text check (length(parking_tip) <= 1000),
  place_id uuid,

  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (trip_id, id),
  constraint trip_driving_stops_order unique (plan_id, sort_order) deferrable initially deferred
);

create table public.trip_sections (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  date date,
  title text not null check (length(btrim(title)) between 1 and 200),
  summary text check (length(summary) <= 4000),
  sort_order integer not null,
  start_text text check (length(start_text) <= 200),
  travel_text text check (length(travel_text) <= 200),
  pace public.section_pace,
  rhythm_note text check (length(rhythm_note) <= 500),
  theme_tag text check (length(theme_tag) <= 60),
  overnight_kind public.overnight_kind,
  overnight_label text check (length(overnight_label) <= 200),
  -- Admin and Full trip only.
  booking_note text check (length(booking_note) <= 4000),
  driving_plan_id uuid,
  accommodation_id uuid,
  weather_place_id uuid,
  parking_place_id uuid,
  -- Structured day details (ideas, Plan B, walks, weather text, parking text).
  -- Validated by the application schema; it never holds record ids.
  details jsonb not null default '{}'
    check (jsonb_typeof(details) = 'object' and pg_column_size(details) <= 65536),

  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (trip_id, id),
  constraint trip_sections_order unique (trip_id, sort_order) deferrable initially deferred
);

-- One dated section (day) per trip per date.
create unique index trip_sections_one_per_date
on public.trip_sections (trip_id, date)
where date is not null;

create table public.itinerary_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  section_id uuid not null,
  type public.item_type not null,
  title text not null check (length(btrim(title)) between 1 and 300),
  description text check (length(description) <= 4000),
  state public.item_state not null default 'tentative',
  priority public.item_priority,
  time_label text check (length(time_label) <= 100),
  -- Local times; start and end zones differ for flights across zones.
  start_date date,
  start_time time,
  start_time_zone text,
  end_date date,
  end_time time,
  end_time_zone text,
  location text check (length(location) <= 500),
  links jsonb not null default '[]' check (public.is_link_list(links)),
  accommodation_id uuid,
  driving_plan_id uuid,
  sort_order integer not null,

  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (trip_id, id),
  constraint itinerary_items_order unique (section_id, sort_order) deferrable initially deferred,
  constraint itinerary_items_end_needs_start check (end_date is null or start_date is not null)
);

create table public.itinerary_item_places (
  trip_id uuid not null references public.trips(id) on delete cascade,
  item_id uuid not null,
  place_id uuid not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),

  primary key (item_id, place_id)
);

create table public.trip_booking_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  section_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 300),
  status public.booking_status not null default 'pending',
  -- Admin and Full trip only.
  detail text check (length(detail) <= 2000),
  link text check (link ~ '^https?://' and length(link) <= 2048),
  sort_order integer not null,

  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (trip_id, id),
  constraint trip_booking_items_order unique (section_id, sort_order) deferrable initially deferred
);

create table public.trip_todo_categories (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 200),
  subtitle text check (length(subtitle) <= 300),
  is_urgent boolean not null default false,
  sort_order integer not null,

  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (trip_id, id),
  constraint trip_todo_categories_order unique (trip_id, sort_order) deferrable initially deferred
);

create table public.trip_todos (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  -- Null = trip-wide task.
  section_id uuid,
  category_id uuid,
  title text not null check (length(btrim(title)) between 1 and 500),
  details text check (length(details) <= 4000),
  status public.todo_status not null default 'open',
  due_date date,
  sort_order integer not null,
  visibility public.content_visibility not null default 'private',
  completed_at timestamptz,
  completed_by uuid
    references auth.users(id)
    on delete set null,

  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (trip_id, id),
  constraint trip_todos_completion check (
    (status = 'done' and completed_at is not null)
    or (status = 'open' and completed_at is null and completed_by is null)
  )
);

create table public.trip_notes (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  -- Null = trip-wide note.
  section_id uuid,
  item_id uuid,
  kind public.note_kind not null default 'note',
  text text not null check (length(btrim(text)) between 1 and 8000),
  sort_order integer not null,
  visibility public.content_visibility not null default 'private',

  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (trip_id, id),
  constraint trip_notes_item_needs_section check (item_id is null or section_id is not null)
);

create table public.trip_resources (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 200),
  url text not null check (url ~ '^https://' and length(url) <= 2048),
  kind public.resource_kind not null default 'link',
  description text check (length(description) <= 1000),
  sort_order integer not null,
  visibility public.content_visibility not null default 'private',

  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (trip_id, id),
  constraint trip_resources_order unique (trip_id, sort_order) deferrable initially deferred
);

create table public.trip_private_details (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  category public.private_detail_category not null,
  -- Category-specific fields, validated by the application schema.
  fields jsonb not null
    check (jsonb_typeof(fields) = 'object' and pg_column_size(fields) <= 16384),

  -- At most one target; none = scoped to the trip.
  section_id uuid,
  item_id uuid,
  accommodation_id uuid,
  booking_item_id uuid,
  place_id uuid,
  driving_plan_id uuid,

  sort_order integer not null default 0,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (trip_id, id),
  constraint trip_private_details_one_target check (
    num_nonnulls(section_id, item_id, accommodation_id, booking_item_id, place_id, driving_plan_id) <= 1
  )
);


-- ----------------------------------------------------------------------------
-- Same-trip foreign keys
-- ----------------------------------------------------------------------------
-- Optional references use ON DELETE SET NULL (column): only the reference is
-- cleared, never trip_id.

alter table public.trip_accommodations
  add constraint trip_accommodations_place_fk foreign key (trip_id, place_id)
    references public.trip_places (trip_id, id) on delete set null (place_id);

alter table public.trip_driving_plans
  add constraint trip_driving_plans_origin_fk foreign key (trip_id, origin_place_id)
    references public.trip_places (trip_id, id) on delete set null (origin_place_id),
  add constraint trip_driving_plans_destination_fk foreign key (trip_id, destination_place_id)
    references public.trip_places (trip_id, id) on delete set null (destination_place_id);

alter table public.trip_driving_stops
  add constraint trip_driving_stops_plan_fk foreign key (trip_id, plan_id)
    references public.trip_driving_plans (trip_id, id) on delete cascade,
  add constraint trip_driving_stops_place_fk foreign key (trip_id, place_id)
    references public.trip_places (trip_id, id) on delete set null (place_id);

alter table public.trip_sections
  add constraint trip_sections_driving_plan_fk foreign key (trip_id, driving_plan_id)
    references public.trip_driving_plans (trip_id, id) on delete set null (driving_plan_id),
  add constraint trip_sections_accommodation_fk foreign key (trip_id, accommodation_id)
    references public.trip_accommodations (trip_id, id) on delete set null (accommodation_id),
  add constraint trip_sections_weather_place_fk foreign key (trip_id, weather_place_id)
    references public.trip_places (trip_id, id) on delete set null (weather_place_id),
  add constraint trip_sections_parking_place_fk foreign key (trip_id, parking_place_id)
    references public.trip_places (trip_id, id) on delete set null (parking_place_id);

alter table public.itinerary_items
  add constraint itinerary_items_section_fk foreign key (trip_id, section_id)
    references public.trip_sections (trip_id, id) on delete cascade,
  add constraint itinerary_items_accommodation_fk foreign key (trip_id, accommodation_id)
    references public.trip_accommodations (trip_id, id) on delete set null (accommodation_id),
  add constraint itinerary_items_driving_plan_fk foreign key (trip_id, driving_plan_id)
    references public.trip_driving_plans (trip_id, id) on delete set null (driving_plan_id);

alter table public.itinerary_item_places
  add constraint itinerary_item_places_item_fk foreign key (trip_id, item_id)
    references public.itinerary_items (trip_id, id) on delete cascade,
  add constraint itinerary_item_places_place_fk foreign key (trip_id, place_id)
    references public.trip_places (trip_id, id) on delete cascade;

alter table public.trip_booking_items
  add constraint trip_booking_items_section_fk foreign key (trip_id, section_id)
    references public.trip_sections (trip_id, id) on delete cascade;

-- Deleting a day keeps its tasks as trip-wide tasks.
alter table public.trip_todos
  add constraint trip_todos_section_fk foreign key (trip_id, section_id)
    references public.trip_sections (trip_id, id) on delete set null (section_id),
  add constraint trip_todos_category_fk foreign key (trip_id, category_id)
    references public.trip_todo_categories (trip_id, id) on delete set null (category_id);

alter table public.trip_notes
  add constraint trip_notes_section_fk foreign key (trip_id, section_id)
    references public.trip_sections (trip_id, id) on delete cascade,
  add constraint trip_notes_item_fk foreign key (trip_id, item_id)
    references public.itinerary_items (trip_id, id) on delete cascade;

alter table public.trip_private_details
  add constraint trip_private_details_section_fk foreign key (trip_id, section_id)
    references public.trip_sections (trip_id, id) on delete cascade,
  add constraint trip_private_details_item_fk foreign key (trip_id, item_id)
    references public.itinerary_items (trip_id, id) on delete cascade,
  add constraint trip_private_details_accommodation_fk foreign key (trip_id, accommodation_id)
    references public.trip_accommodations (trip_id, id) on delete cascade,
  add constraint trip_private_details_booking_item_fk foreign key (trip_id, booking_item_id)
    references public.trip_booking_items (trip_id, id) on delete cascade,
  add constraint trip_private_details_place_fk foreign key (trip_id, place_id)
    references public.trip_places (trip_id, id) on delete cascade,
  add constraint trip_private_details_driving_plan_fk foreign key (trip_id, driving_plan_id)
    references public.trip_driving_plans (trip_id, id) on delete cascade;


-- ----------------------------------------------------------------------------
-- Sharing and operations
-- ----------------------------------------------------------------------------

create table public.trip_share_links (
  -- Opaque id used in the share URL.
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  -- Admin-facing label, e.g. "Parents". Never shown to viewers.
  name text not null check (length(btrim(name)) between 1 and 100),
  access_level public.share_access_level not null,
  enabled boolean not null default false,
  -- Argon2id hash (PHC string). Never leaves the server.
  password_hash text check (length(password_hash) <= 512),
  -- Bumped on rotate, disable or access-level change; sessions carry it.
  revision integer not null default 1 check (revision >= 1),
  expires_at timestamptz,
  created_by uuid
    references auth.users(id)
    on delete set null,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint trip_share_links_enabled_needs_password check (not enabled or password_hash is not null)
);

-- Throttle buckets for share-link unlock attempts. Keys are opaque strings
-- built by the server (the source address is HMAC-hashed before it gets here).
create table public.share_attempts (
  bucket text not null check (length(bucket) <= 200),
  window_start timestamptz not null,
  attempts integer not null default 0 check (attempts >= 0),

  primary key (bucket, window_start)
);

-- Retry-safe import, duplicate and create: one row per operation key and
-- workspace. A key only ever answers within its own workspace, and only for
-- the same kind of operation. Rows older than 30 days are pruned.
create table public.trip_operations (
  workspace_id uuid not null
    references public.workspaces(id)
    on delete cascade,
  op_key uuid not null,
  kind text not null check (kind in ('create', 'import', 'duplicate')),
  actor uuid
    references auth.users(id)
    on delete set null,
  trip_id uuid
    references public.trips(id)
    on delete set null,
  created_at timestamptz not null default now(),

  primary key (workspace_id, op_key)
);


-- ----------------------------------------------------------------------------
-- Indexes for foreign keys and common reads
-- ----------------------------------------------------------------------------

create index trip_places_trip_idx on public.trip_places (trip_id, sort_order);
create index trip_accommodations_trip_idx on public.trip_accommodations (trip_id, sort_order);
create index trip_accommodations_place_idx on public.trip_accommodations (trip_id, place_id);
create index trip_driving_plans_trip_idx on public.trip_driving_plans (trip_id, sort_order);
create index trip_driving_plans_origin_idx on public.trip_driving_plans (trip_id, origin_place_id);
create index trip_driving_plans_destination_idx on public.trip_driving_plans (trip_id, destination_place_id);
create index trip_driving_stops_plan_idx on public.trip_driving_stops (trip_id, plan_id);
create index trip_driving_stops_place_idx on public.trip_driving_stops (trip_id, place_id);
create index trip_sections_driving_plan_idx on public.trip_sections (trip_id, driving_plan_id);
create index trip_sections_accommodation_idx on public.trip_sections (trip_id, accommodation_id);
create index trip_sections_weather_place_idx on public.trip_sections (trip_id, weather_place_id);
create index trip_sections_parking_place_idx on public.trip_sections (trip_id, parking_place_id);
create index itinerary_items_section_idx on public.itinerary_items (trip_id, section_id);
create index itinerary_items_accommodation_idx on public.itinerary_items (trip_id, accommodation_id);
create index itinerary_items_driving_plan_idx on public.itinerary_items (trip_id, driving_plan_id);
create index itinerary_item_places_item_idx on public.itinerary_item_places (trip_id, item_id);
create index itinerary_item_places_place_idx on public.itinerary_item_places (trip_id, place_id);
create index trip_booking_items_section_idx on public.trip_booking_items (trip_id, section_id);
create index trip_todos_trip_idx on public.trip_todos (trip_id, section_id, sort_order);
create index trip_todos_category_idx on public.trip_todos (trip_id, category_id);
create index trip_notes_section_idx on public.trip_notes (trip_id, section_id, sort_order);
create index trip_notes_item_idx on public.trip_notes (trip_id, item_id);
create index trip_private_details_trip_idx on public.trip_private_details (trip_id);
create index trip_private_details_section_idx on public.trip_private_details (trip_id, section_id);
create index trip_private_details_item_idx on public.trip_private_details (trip_id, item_id);
create index trip_private_details_accommodation_idx on public.trip_private_details (trip_id, accommodation_id);
create index trip_private_details_booking_item_idx on public.trip_private_details (trip_id, booking_item_id);
create index trip_private_details_place_idx on public.trip_private_details (trip_id, place_id);
create index trip_private_details_driving_plan_idx on public.trip_private_details (trip_id, driving_plan_id);
create index trip_share_links_trip_idx on public.trip_share_links (trip_id);
create index share_attempts_window_idx on public.share_attempts (window_start);
create index trip_operations_trip_idx on public.trip_operations (trip_id);
create index trip_operations_created_idx on public.trip_operations (created_at);
create index trips_workspace_idx on public.trips (workspace_id, start_date, updated_at desc);
create index trips_created_by_idx on public.trips (created_by);
create index trip_todos_completed_by_idx on public.trip_todos (completed_by);
create index trip_share_links_created_by_idx on public.trip_share_links (created_by);
create index trip_operations_actor_idx on public.trip_operations (actor);


-- ----------------------------------------------------------------------------
-- Triggers
-- ----------------------------------------------------------------------------

create trigger trips_validate_time_zone
before insert or update of time_zone on public.trips
for each row execute function public.handle_validate_time_zone();

create trigger itinerary_items_validate_time_zone
before insert or update of start_time_zone, end_time_zone on public.itinerary_items
for each row execute function public.handle_validate_time_zone();

do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'workspaces', 'trips', 'trip_places', 'trip_accommodations', 'trip_driving_plans',
    'trip_driving_stops', 'trip_sections', 'itinerary_items', 'trip_booking_items',
    'trip_todo_categories', 'trip_todos', 'trip_notes', 'trip_resources', 'trip_private_details',
    'trip_share_links'
  ]
  loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.handle_updated_at()',
      v_table || '_updated_at',
      v_table
    );
  end loop;
end;
$$;


-- ----------------------------------------------------------------------------
-- Access: nothing for browser roles
-- ----------------------------------------------------------------------------
-- RLS is enabled with no policies, and anon/authenticated lose every table
-- grant, so even a signed-in admin's browser session cannot read or write
-- these tables directly. The server uses the service role.

do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'trips', 'trip_places', 'trip_accommodations', 'trip_driving_plans', 'trip_driving_stops',
    'trip_sections', 'itinerary_items', 'itinerary_item_places', 'trip_booking_items',
    'trip_todo_categories', 'trip_todos', 'trip_notes', 'trip_resources', 'trip_private_details',
    'trip_share_links', 'share_attempts', 'trip_operations'
  ]
  loop
    execute format('alter table public.%I enable row level security', v_table);
    execute format('revoke all on table public.%I from public, anon, authenticated', v_table);
    execute format('grant all on table public.%I to service_role', v_table);
  end loop;
end;
$$;

revoke execute on function public.handle_updated_at() from public, anon, authenticated;
revoke execute on function public.handle_validate_time_zone() from public, anon, authenticated;
revoke execute on function public.is_valid_time_zone(text) from public, anon, authenticated;
revoke execute on function public.is_link_list(jsonb) from public, anon, authenticated;
grant execute on function public.is_valid_time_zone(text) to service_role;
grant execute on function public.is_link_list(jsonb) to service_role;
