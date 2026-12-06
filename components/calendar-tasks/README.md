# Calendar and task integration requirements

The SEEDLIN workspace currently saves pages to browser localStorage and supports JSON backups. Its prototype has no calendar database, workspace sync service or provider connections. The supplied comparison describes another baseline. The following requirements apply to SEEDLIN and are pending implementation.

| Capability | Acceptance criteria |
| --- | --- |
| Google Calendar | Connect an account, select calendars, and read and write events with the user's consent. |
| Outlook and Exchange | Connect supported Microsoft accounts through Graph, document supported Exchange deployments, and round-trip event edits. |
| Apple Calendar and generic CalDAV | Discover calendar collections, authenticate, and create, edit and delete events against iCloud and a second CalDAV server. |
| iCalendar files and subscriptions | Import and export .ics files preserving stable UIDs and time zones. Refresh subscribed feeds without duplicate entries. |
| Two-way sync | Track provider identifiers, changes and deletions. Resume after interruption without replaying writes. |
| Recurring tasks and events | Handle RRULE patterns, exceptions, individual occurrences and series edits. |
| Multiple calendars and colours | Preserve calendar identity and provider colours and allow local colour overrides. |
| Conflicts and time zones | Detect concurrent edits, preserve both versions for resolution and test all-day and timed events across daylight-saving transitions. |
| External tasks | Add separate Todoist, Microsoft To Do and Google Tasks adapters. Verify create, edit, complete and delete with each service. |

Provider credentials and refresh tokens require protected storage outside the static GitHub Pages deployment. Verify adapters with dedicated test accounts before marking them available.
