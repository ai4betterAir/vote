# SEEDLIN components

| Component | Entry point | Scope |
| --- | --- | --- |
| Workspace | [Open workspace](https://ai4betterair.github.io/vote/components/workspace/) | Local pages, search, pinning and JSON backup. [Component guide](components/workspace/README.md) |
| Voting | [Open voting](https://ai4betterair.github.io/vote/components/voting/) | Public polls and MATES elections. [Setup and SQL instructions](components/voting/README.md) |
| Calendar and tasks | [Integration requirements](components/calendar-tasks/README.md) | Calendar interoperability, scheduling and external task services |

The existing voting and SEEDLIN entry URLs forward to their components. Serve the repository root with `python3 -m http.server 8080` to open the same paths locally.
