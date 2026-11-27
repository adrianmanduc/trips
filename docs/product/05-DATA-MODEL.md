# Supabase data model

Use Postgres as the source of truth. Use Supabase Auth for the two admin identities. Keep import and export as versioned file interfaces over the database.

| Entity | Fields and relationships |
| --- | --- |
| `auth.users` | Supabase Auth identities. Provision the two accounts out of band. |
| `app_admins` | Allowlisted Auth user IDs with equal access across all trips. Provision and remove entries out of band. |
| `trips` | UUID, slug, title, summary, status, optional month/year or start/end dates, countries, `rents_car` (whether the travellers rent a car, default false; shareable), revision, creator, and timestamps. |
| `trip_sections` | Trip ID, stable section ID, optional date, optional IANA `time_zone` (validated like the trip's; the trip's zone when null), title, summary, sort order, Start, Travel, Pace, optional driving plan and accommodation references, and optional structured day details for ideas, Plan B, walking and trails, weather, and parking. Supports dated and undated sections. |
| `itinerary_items` | Trip and section IDs, stable item ID, type, display details, state, sort order, location, local timestamps, and an optional `google_place_id` (at most 300 characters, like a place's). Optional same-trip references connect entries to places, accommodations, or driving plans. |
| `trip_places` | Reusable trip-scoped places such as restaurants, cafés, attractions, parking locations, and weather locations. Store a stable ID, name, kind, and optional locality and location details, including coordinates, where they came from and a Google place ID. |
| `trip_place_fetches` | When a place's coordinates were last fetched from Google. A daily job clears fetched coordinates older than 30 days (the place ID stays, so they can be fetched again); coordinates placed by hand are never cleared. Not part of Trip JSON. |
| `usage_counters` | Counts of map loads and place lookups per day and month, per workspace, share link and project. `usage_claim` adds to a counter only while it is under its limit, in one statement, and the app refuses the map or lookup otherwise. |
| `trip_accommodations` | Trip ID, stable ID, name, location, optional check-in and check-out dates, and display details. Multiple days can link to the same stay. |
| `trip_driving_plans` | Trip ID, stable ID, title, and ordered validated legs with origin, destination, optional duration and distance, and driving notes. |
| `trip_car_rentals` | Trip ID, stable ID, company, optional vehicle, pick-up and drop-off (each a required date, optional time, location text and same-trip place reference that is cleared when the place is deleted), optional booking status and notes, shareable links, a private `reservation_url`, sort order and version. The drop-off date is on or after the pick-up date, and a same-day rental with both times ends after it starts. Highlights reads only the company, vehicle, pick-up, drop-off and links. |
| `trip_todos` | Trip ID, stable task ID, optional section ID, title, optional details, status, sort order, and visibility. A null section ID identifies a trip-wide task. One record serves both editing surfaces. |
| `trip_notes` | Trip ID, optional section ID, optional associated item ID, stable note ID, kind, text, sort order, and visibility. A null section identifies a trip-wide note. |
| `trip_private_details` | Trip ID, stable detail ID, optional target within that trip (at most one of a section, item, accommodation, booking item, place, driving plan, or car rental via `car_rental_id`), category, and validated category-specific fields for prices (with an optional expense category and paid flag), personal details, booking references, private notes, and the trip-wide budget settings (home currency and planning rates). |
| `trip_shares` | One record per trip, with enabled state, password hash, share revision, and timestamps. Guest sessions are signed and check the current revision. |

Accommodations, Driving guide, Restaurants and cafés, and Trip To-dos read from the source entities. Trip To-dos fetches both trip-wide and section-linked tasks. The day view fetches tasks for its section. Apply task visibility before projection, and keep checklist state on the task record. Weather references up to 10 ordered places and can hold manually entered text and a forecast date. Validate the day-detail structure and keep places reusable for later maps.

Enforce valid dates, one dated section per trip per date, and stable ordering with appropriate constraints and indexes. Every trip-owned row carries a required trip ID. Use composite foreign keys such as (trip_id, accommodation_id) to enforce same-trip references on both required and optional relationships. Apply the same rule to private-detail targets and references inside structured fields. Admin identities are app-wide. Delete dependent data and sharing in the same transaction as deleting a trip. Use optimistic trip revision checks for writes that could conflict between the two admins. Run import, duplication, range updates, reordering, deletion, and other multi-row changes transactionally. An import confirm retry returns the already-created trip for that attempt.

## Trip duplication

Read a consistent snapshot of the source trip inside the duplication transaction. Allocate a new trip UUID and new IDs for all copied entities. Use old-to-new ID maps to remap every intra-trip reference, including repeated references, task and note targets, weather places, and private-detail targets. Treat any unresolved expected reference as a transaction failure. Share the internal reference-remapping routines with import where practical. Initialize the new trip independently with sharing disabled. Preserve source content and its revision. Use an operation key so retries return the same copy.

## Authorization

Keep private fields and share password hashes outside the guest read path. Apply explicit grants and RLS to exposed tables, and restrict app data to authorized admins. Supabase guests use the app's server-side guest service after password verification. Give that service a narrowly scoped read path for the guest projection and share verification. Keep privileged access credentials server-only. Version schema and policy changes using SQL migrations and test anonymous, non-admin, and admin database behavior in a disposable environment.

- [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
