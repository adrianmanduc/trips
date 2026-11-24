# Product and UX

## Admin journeys

| Surface | V1 behavior |
| --- | --- |
| Sign-in | Require sign-in to reach the trip list or any admin trip. Both provisioned admins have equal access. |
| Trip list | List all trips for either admin, with title, dates or planning window, and draft, planned, or archived status. Create a blank trip or import Trip JSON. Open a trip to plan or travel. |
| Plan mode | Create, edit, reorder, move, and delete trip content. Manage sharing, edit trip settings, and edit and complete to-dos here. |
| Travel mode | Read-only view optimized for a phone. Surface the current day when it falls within the trip and make the other days and guides easy to reach. Admins retain access to private trip details. |
| Guest view | Password gate followed by a redacted Travel view. Include a redacted JSON download and a way to lock the view in this browser. |
| Full export | Both admins can download the canonical JSON for an authorized trip in either mode. |
| Duplicate trip | From the trip list or a trip in Plan mode, duplicate the trip, review or change the proposed title, and open the new copy in Plan mode. |
| Delete trip | From Plan mode, require a second confirmation naming the trip and explaining that its data and share will be removed. |
| Change trip date range | From Plan mode, require a second confirmation showing the old and new windows and what happens to days outside the new window. Title and ordinary content edits use the normal save flow. |

Plan and Travel are explicit routes or views. Place editing controls and mutation entry points in Plan mode, and require admin authorization on every write. Creating or importing from the list opens the new trip in Plan mode. Mode is per viewer and independent of trip status. Opening Travel while another admin is planning leaves both workflows usable.

For a changed date range, keep itinerary dates that still fit. Preview out-of-range days and preserve their content as undated sections after confirmation. Keep their notes and to-dos, including task status and links to the preserved section. Create empty days as needed without duplicating existing days. Confirm against the trip revision used to build the preview.

## Duplicate trip

Copy the trip content and relationships into a new trip, including accommodations, driving plans, places, days, timeline entries, notes, to-dos, and private trip details. Keep travel dates and task completion state by default. Use a fresh trip identity, a draft status, and disabled guest sharing. Show the proposed name with a “copy” suffix and let the admin change it before saving.

If several days reference one accommodation, the corresponding copied days still share one accommodation record inside the duplicate. Editing that record affects those copied days only. The original and duplicate have independent settings, content, and sharing.

## Trip views

| View | Content |
| --- | --- |
| Summary | Trip overview, planning window or dates, and entry points to the day-by-day itinerary and guides. |
| Itinerary | Ordered days and undated sections with flights, drives, stays, activities, and notes. Show tentative alternatives and untimed entries clearly. |
| Accommodations | Chronological accommodation records with stay dates, including stays that span multiple days. A day can link to the shared stay record. |
| Driving guide | Drive plans ordered by day and leg, with origin, destination, and optional duration, distance, and driving notes. The day links directly to its relevant driving plan. |
| Restaurants and cafés | Venue entries with an optional locality and notes. A venue can sit on a day or in an undated section. |
| Trip To-dos | One page for trip-wide tasks such as applying for a visa and tasks assigned to individual days. Show the scope of each task and link day tasks directly to the day’s To-dos section. In Plan mode, add, edit, complete, reopen, and delete either type on this page. Day tasks can also be managed from the day in Plan mode. Both surfaces read and write the same task. |

## Day detail

| Area | Content |
| --- | --- |
| Overview | Title, summary, Start, Travel, and Pace. Start can be a time or starting location. Travel and Pace are short planning fields. |
| Logistics | Direct links to the day's driving plan and accommodation. Show parking details where recorded, such as location and instructions. |
| Timeline | Ordered itinerary with optional times. Entries can link to restaurant, café, or attraction records. |
| To-dos | Optional day-specific list. Show and edit the same tasks on the day and on Trip To-dos in Plan mode. |
| Notes & tips | Optional section for day advice and reminders. |
| Optional ideas | Optional list of alternatives or extras to consider. |
| Plan B | Optional fallback plan. |
| Walking and trails | Optional trail names, distance, duration, difficulty, and practical notes. |
| Weather forecast | Up to 10 optional places linked to the day, in order, and a manually entered forecast with an optional forecast date. V1 uses manual forecast entry only. |

Guide pages and the day view reuse linked records. Notes and to-dos have independent content and visibility. New notes and to-dos default to private. Guests see only shareable entries after redaction. Hide empty optional day sections in read-only views and keep them available to edit in Plan mode.

The listed day sections define the initial scope. Compare the day view with the current HTML when that reference is available. Capture further differences before finalizing the implementation. A later maps phase can start with day pins and routes, with Wanderlog as a reference for the longer-term planning experience. Keep location references stable so future map features can build on the same records.

Use accessible forms, keyboard navigation, visible focus, and mobile-friendly layouts. Show draft, empty, loading, and retry states. Day maps and trip resources are outside v1. The ChatGPT MCP has its own follow-on milestone.
