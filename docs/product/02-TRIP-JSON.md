# Trip JSON and import

## Canonical format

Use strict, versioned Zod schemas as the authority and generate JSON Schema for editor autocomplete. Keep TypeScript types, import, export, and fixture validation aligned. Export a lossless trip document and preserve useful planning data from the original v1 draft contract.

| Field | Contract |
| --- | --- |
| `schemaVersion` | The current version (`6`). Older versions are upgraded on import; newer, missing or malformed versions are reported explicitly (see Versioning below). Legacy normalisation was dropped (DECISIONS.md). |
| `id`, `slug`, `title` | Document UUID, portable slug, and nonempty title. Slugs are metadata. The share path uses the database trip UUID. |
| `status`, `summary` | Draft, planned, or archived, plus an optional plain-text summary. |
| `travelWindow` | Optional month with optional year, or an inclusive start and end date. Use local calendar dates. |
| `countries` | ISO 3166-1 alpha-2 codes of the countries the trip visits, in visiting order (v2). |
| `rentsCar` | Whether the travellers rent a car on this trip; defaults to `false` (v4). Shareable. |
| `planningNotes` | Structured trip-wide notes with ID, kind, text, and visibility. |
| `sections` | Ordered days or undated sections with IDs, dates where known, an optional IANA `timeZone` for a day spent elsewhere than the trip's zone (v6), titles, summaries, Start, Travel, Pace, driving and accommodation references, up to 10 ordered weather places (`weatherPlaceIds`), notes, ordered timeline items, and optional structured day details. |
| `places`, `accommodations`, `drivingPlans` | Reusable trip records with stable IDs. Add these collections as optional inputs for v1 compatibility. |
| `carRentals` | Up to 20 rental cars, in display order (v4). Each has an ID, `company`, an optional `vehicle` (e.g. "Toyota RAV4 or similar"), `pickUp` and `dropOff` (each a required `date`, an optional `time`, `location` text and same-trip `placeId`), an optional booking `status` and `notes`, shareable `links`, and a private `reservationUrl` (members and Full trip only). The drop-off date is on or after the pick-up date; on the same day with both times, the drop-off time is later. Highlights shows the company, vehicle, pick-up, drop-off and links only. |
| `todos` | Trip-wide and day-linked tasks, each with an ID, title, optional details, status, order, visibility, and optional section ID. An omitted section ID means trip-wide. |
| `sensitive` | Optional prices, personal details, booking references, and private notes attached by target ID (a section, item, accommodation, booking item, place, driving plan or car rental) or scoped to the trip. A price may carry an `expenseCategory` (flights, accommodation, car_rental, experiences, food, transport, other) and `paid` (v5); the Budget page lists and totals prices. One trip-wide `budget_settings` entry (v5) holds the home currency and the planning rates for other currencies; it is never attached to a record. |

Items have stable IDs, type, title, and state (idea, tentative, or confirmed). Types include flight, drive, lodging, activity, venue, and note. Optional descriptions, location, local timestamps, and same-trip references to places, accommodations, and driving plans support the timeline and guides. An item may carry the Google Maps place ID of its location (`googlePlaceId`, at most 300 characters, v4), like a place. A day's weather can reference up to 10 places, in display order. Import legacy inline lodging, drive, and venue details into compatible linked records while preserving item data and order. Preserve existing v1 fields and default older entries safely. Local timestamps use ISO dates, 24-hour time, and IANA time zones. Compare complete timestamps by instant and report ambiguous or nonexistent local times for correction. Allow lodging to span dates and flights to cross zones.

Normalized notes have a stable ID, text, and private or shareable visibility. If an earlier draft JSON marks a note with booking status, import a corresponding to-do with the same scope, status, and visibility while preserving the source note. Keep planning note kinds such as preference, open question, or idea. Normalize legacy day note text and note items to standalone private notes. Preserve their text and item placement, and remap any references to the resulting note. Where legacy note items contain additional fields, retain the original item and associate its note rather than dropping fields. Legacy resource fields and links are accepted for import compatibility. Preview that the resource list and item resource references will be omitted in v1, and require the admin to confirm the preview before that import.

## Import and export

- Accept canonical Trip JSON from the signed-in trip list. Validate shape, IDs, references, section and item ordering, real dates, date ranges, time zones, currencies, and configured size limits before showing a preview.
- Show the trip title and dates, counts, and path-specific errors or compatibility notices. Cap input size before parsing and avoid echoing private values in diagnostics.
- Confirming an import creates a new trip with its own identity and sharing disabled. Remap trip and child IDs as needed and preserve all references, including linked day to-dos and shared places or stays. Commit the full trip atomically and make confirmation retry-safe. Leave existing trips intact.
- Support full browser export for either admin. A full export contains normalized trip content, including sensitive categories. Keep account, share, and session data out of both export formats.
- Keep guest snapshots in a separate envelope, such as `format: trip-share`. Generate the download in the browser from the same redacted projection used by the guest page. The importer identifies a guest snapshot and asks for canonical Trip JSON.

## Private New Zealand draft

Use the supplied trip brief to prepare a private New Zealand draft for January with no year. Record Bucharest departure, a possible one- or two-night Singapore stop, and onward travel as tentative, undated ideas. Capture a relaxed self-drive trip, comfortable lodging, scenic landscapes, short beginner-friendly hikes, and the preferences to avoid a campervan, hostels, and strenuous or technical hikes. Leave dates, routes, accommodation, bookings, and prices open. Use synthetic data in committed fixtures.

## Versioning (implementation)

`schemaVersion` is an integer that changes whenever the format changes in a way older code would read
wrongly. The rules live in `src/features/trips/domain/trip-document-versions.ts`:

- **Older files are upgraded on import.** Each released change adds one step to
  `TRIP_DOCUMENT_UPGRADES` that turns version *n* into *n + 1*. A file runs through every step from
  its own version to the current one, then through the full schema and validation. Import tells the
  person when a file was upgraded; the file itself never changes.
- **Newer files are refused** (`newer_version`): a file from a newer TRIPS may hold fields this
  build would silently drop. The message asks the person to reload the app.
- **Malformed versions are refused** (`unsupported_version`), and so is a version whose upgrade
  chain has a gap (a bug in the build, caught by tests).
- **Exports always write the current version.**
- **Released steps are never edited or removed**: old files still need them. Each format change
  keeps a fixture of the previous version with a test that it imports, and regenerates
  `schemas/trip.v<n>.schema.json` (`pnpm schema:generate`).

### Version history

| Version | Change | Upgrade from the previous version |
| --- | --- | --- |
| 1 | First release. | — |
| 2 | `countries`: ISO 3166-1 alpha-2 codes of the countries the trip visits, in visiting order (at most 30, no repeats). | Adds `countries: []`. |
| 3 | `sections[].weatherPlaceIds`: up to 10 ordered weather places per day (no repeats), replacing `weatherPlaceId`. | `weatherPlaceId: x` becomes `weatherPlaceIds: [x]`; a day without one gets `[]`. |
| 4 | `rentsCar` (whether the trip rents a car), `carRentals` (up to 20 rental cars with pick-up and drop-off), a `carRental` private-detail target, and `sections[].items[].googlePlaceId`. | Sets `rentsCar` to whether the trip has any driving plans and `carRentals: []`; stray values of either are replaced. |
| 5 | Budget: optional `expenseCategory` and `paid` on a price private detail, and the `budget_settings` private-detail category (home currency and planning rates, at most one per trip, trip-wide only). | Only the version changes: a v4 file is already a valid v5 one. |
| 6 | `sections[].timeZone`: a day's own IANA time zone; "today", Now / Next and the day's times are read on it, the trip's zone otherwise. Shareable. | Only the version changes: a v5 file is already a valid v6 one. |

