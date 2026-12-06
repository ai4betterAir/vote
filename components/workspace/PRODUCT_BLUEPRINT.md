# SEEDLIN Product Blueprint

## Purpose and clean-room boundary

SEEDLIN will provide a broad local-first collaborative workspace capability set. This document records product concepts and observable behavior at an implementation-neutral level. It is not a transcription of another project's source code, documentation, interface text, visual design, icons, or assets.

The reference review answers **what the product should enable**, not **how its source code should be reproduced**. SEEDLIN will use its own names, information architecture, interface, schemas, APIs, tests, and implementation.

## Product principles

1. Local work remains useful without an account or network connection.
2. A page is a flexible container for structured content or data views.
3. The same underlying data can be presented in multiple useful forms.
4. Organization scales from personal notes to collaborative workspaces.
5. Search, history, backups, and export keep information portable.
6. Online services add sync and collaboration without being required for basic editing.

## Core domain model

```text
User
└── Workspaces
    ├── Members, roles, invitations, settings and usage
    ├── Spaces / sections
    │   └── Pages arranged as a tree
    │       ├── Document content (ordered blocks)
    │       ├── Data collection
    │       │   ├── Fields
    │       │   ├── Records
    │       │   └── Views (table, board, calendar)
    │       ├── Child pages and linked references
    │       ├── Icon, cover and appearance settings
    │       └── Access, sharing and publication state
    ├── Favorites, recent items, notifications and trash
    └── Search index, files and synchronization state
```

Main entities are user, workspace, space, page, document, block, data collection, field, record, saved view, reminder, file, share grant, and versioned sync operation.

## Capability inventory

### Accounts and identity

- Guest/local mode without mandatory registration.
- Email/password, magic-link, passcode, and optional external identity adapters.
- Sign out, password recovery, and migration of guest data into an account.
- Profile name/avatar and synchronized preferences.

### Workspaces and membership

- Create, rename, switch, leave, and delete workspaces.
- Workspace icons, member invitations, removal, and explicit roles.
- Usage/storage limits separated from the core domain and billing provider.
- Optional self-hosted synchronization endpoint configuration.

### Navigation and organization

- Spaces/sections and an arbitrarily deep page tree.
- Create, rename, duplicate, move, reorder, and delete pages.
- Expand/collapse branches; assign original icons and covers.
- Favorites, recents, trash/restore, and permanent deletion.
- Multiple open tabs plus command/search navigation.

### Block document editing

- Paragraphs; headings; bulleted, numbered, task, and toggle lists.
- Quotes, callouts, dividers, and language-aware code blocks.
- Bold, italic, underline, strike-through, inline code, color, and links.
- Alignment and left-to-right/right-to-left text direction.
- Images, galleries, files, link previews, equations, and simple tables.
- Outline/table of contents and date/reminder content.
- Inline child pages, page references, and embedded data views.
- Keyboard shortcuts, insertion commands, mentions, and mobile controls.
- Multi-block selection, copy/paste, duplicate, move, and delete.
- In-document search and page typography/width/icon/cover settings.
- Stable page and block identifiers for deep links.

### Structured data

- Collections with fields, records, and record detail pages.
- Text, number, checkbox, select, multi-select, date/time, URL, reference, file/media, and calculation-ready fields.
- Record create/edit/duplicate/reorder/delete and cover presentation.
- Multiple saved views over the same records.
- Per-view field visibility, order, width, filters, sorting, grouping, and calculations.

### Data presentations

- **Table:** rows, columns, inline cells, field settings, and aggregates.
- **Board:** grouped cards; create, rename, reorder, hide, and delete groups; move cards across groups.
- **Calendar:** date-based records; create, move, duplicate, delete, and show unscheduled records.
- View configuration never duplicates the underlying records.

### Search and retrieval

- Search titles, document content, records, and relevant field values.
- Filter by workspace, space, or content type.
- Recent queries/pages, useful previews, and direct navigation.
- Local full-text index with optional semantic search as a separate layer.

### Collaboration and access

- Multi-device synchronization for page trees, documents, and collections.
- Concurrent-edit merging through an operation-based or CRDT model.
- Presence and collaborator selections where supported.
- Permission-aware sharing at workspace, space, page, and collection scope.
- Page locking, read-only access, revocable public links, and publishing.
- Stable links to pages and individual blocks.

### Notifications and reminders

- Reminders attached to document content and records.
- In-app and supported operating-system notifications.
- Read/unread state, unread filtering, and notification preferences.

### Import, export and portability

- Independently implemented adapters for common document formats.
- Export individual pages and whole workspaces in open formats.
- Markdown-oriented export where content permits it.
- Referenced media included in portable exports.
- Versioned native backup format with explicit migrations.

### Optional AI subsystem

- Assistant chat at workspace or page scope.
- Draft, rewrite, summarize, explain, and transform selected content.
- User-selected pages/sources as context.
- Replaceable hosted or local model providers.
- Explicit confirmation before generated edits replace content.
- Ordinary workspace functions remain usable with AI disabled.

### Settings and platforms

- Theme, text scale, editor preferences, language, date/time, and text direction.
- Shortcut reference, file storage, notifications, and sync settings.
- Desktop lifecycle, window, update, and deep-link handling.
- Responsive/mobile navigation and editing interactions.

## Behavioral rules

- Normal deletion moves a page to trash; permanent deletion is separately confirmed.
- Moving a parent includes descendants and must never create a cycle.
- Favorites and recents reference pages rather than copying them.
- Data views share one collection and never clone its records implicitly.
- Field deletion has an explicit policy for stored values and view settings.
- Offline edits enter a durable queue and synchronize later.
- Permissions are enforced by services, not merely hidden in the interface.
- Publishing exposes only selected content and permitted referenced assets.
- Imports never silently overwrite existing content.
- Stored schemas and exports carry versions for migration.

## Independent architecture direction

The static prototype is only a disposable proof of concept. The full product needs:

- An original responsive presentation client.
- Application commands/use cases for each capability.
- Framework-independent domain entities and permission rules.
- Transactional local persistence and managed file storage.
- Local full-text search with a replaceable semantic index.
- A sync engine with versioned operations, retries, and conflict handling.
- Collaboration services for membership, presence, and realtime transport.
- Isolated import/export adapters.
- An optional provider-neutral AI boundary.

No SEEDLIN module may import or depend on the reference repository.

## Delivery roadmap

1. **Foundation:** versioned local database; workspaces, spaces, nested pages; block documents; search, favorites, recents, trash, and backups.
2. **Structured work:** collections, fields, records, table/board/calendar views, filters, sorting, calculations, files, and reminders.
3. **Connected work:** accounts, membership, permissions, sharing, publishing, offline sync, concurrent editing, and notifications.
4. **Extensions:** optional AI providers, desktop/mobile packaging, import ecosystem, and self-hosting administration.

## Acceptance strategy

- Write original behavior-focused tests from this specification.
- Test domain rules separately from presentation.
- Cover offline operation, migrations, synchronization, and permissions.
- Verify import/export round trips with original fixtures.
- Maintain an attribution manifest for every third-party dependency and asset introduced into SEEDLIN.
