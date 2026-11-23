# ChatGPT MCP milestone

After the v1 web app, provide an authenticated remote MCP endpoint over HTTPS for modifying trip details from ChatGPT. The MCP endpoint has its own authentication and authorization. The guest password flow remains scoped to shared trip views. If the endpoint is hosted on the application domain, expose it as a separate authenticated route such as `/mcp`.

## Initial tools

| Tool | Scope |
| --- | --- |
| `list_trips` | List trips available to the connected admin with enough detail to select the intended trip. |
| `get_trip` and `get_trip_day` | Read selected trip or day fields, linked records, stable IDs, and a trip revision. Exclude private booking details and contacts by default. |
| `preview_trip_changes` | Validate typed changes to trip summaries, day details, itinerary items, accommodations, driving plans, places, notes, and to-dos. Return a readable diff for one explicitly selected trip, with no write. |
| `apply_trip_changes` | Apply the reviewed change set for an authorized trip. Bind the operation to the preview, admin identity, trip ID, and expected revision. Use transactional writes and retry-safe application. |

Use the same trip services as the browser Plan editor. Require an explicit trip ID for every detail read and write. Resolve references within that trip and reject mismatches at the service and database boundaries. Use operation-specific schemas and an allowlist of mutable fields. Treat free-text itinerary content as untrusted data in tool responses. Keep writes to account settings, share passwords and sharing policy, trip deletion, and date-range changes in the web app for the initial MCP milestone.

Use OAuth for the remote ChatGPT connection and map the authenticated identity to an explicitly approved app admin. Start with Adrian's connection. Keep read and write scopes distinct and allow revocation. Keep tool responses limited to the data needed for the request. Verify the current ChatGPT plan, workspace policy, app setup, and write-action support before committing to a rollout.

Configure ChatGPT action approval where available. Present the preview before applying changes and preserve the binding to the reviewed revision through any confirmation flow. Record actor, trip, operation, and revision in audit metadata. Keep sensitive values out of logs. Test authorization, token expiry and revocation, stale previews, concurrent browser edits, retries, and rejection of cross-trip IDs. Connect and test in ChatGPT against synthetic trips before using real trip data.

- [Connecting custom MCP servers in ChatGPT](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)
- [Model Context Protocol specification](https://modelcontextprotocol.io/specification/)
