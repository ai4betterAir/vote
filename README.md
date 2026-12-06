# SEEDLIN

## [Open the live SEEDLIN website →](https://ai4betterair.github.io/vote/index.html)

### Components

| Component | Entry point | Scope |
| --- | --- | --- |
| Team management | [Open team management](https://ai4betterair.github.io/vote/components/team-management/) | Connect a GitHub repository for project conversations, assigned tasks and shared project links. |
| Workspace | [Open workspace](https://ai4betterair.github.io/vote/components/workspace/) | Local pages, search, pinning and JSON backup. [Component guide](components/workspace/README.md) |
| Event management | [Open EventMate](https://ai4betterair.github.io/vote/components/event-management/) | Group setup, invite-code lookup, session RSVP demo and cost calculator. [Original project](https://github.com/ai4betterAir/EventMate/tree/e5e829c621ea52903f336546921c1198536125b4) | 
| Voting | [Open voting](https://ai4betterair.github.io/vote/components/voting/) | Public polls and MATES elections. [Setup and SQL instructions](components/voting/README.md) |
| Calendar and tasks | [Integration requirements](components/calendar-tasks/README.md) | Calendar interoperability, scheduling and external task services |

The site root opens the component menu. Existing voting links with query parameters or fragments forward to voting, and the MATES and legacy workspace entry points remain available. Serve the repository root with `python3 -m http.server 8080` to open the same paths locally.
