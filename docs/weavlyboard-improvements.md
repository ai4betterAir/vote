# WeavlyBoard development — pre-launch

## 3.1 Core drawing reliability, safe persistence and recovery (development)

Baseline: Kypyn main branch at 37f118be4fd37d00e2c9b91ada95b6b2b9b36330. Preserve existing design, styles, drawing tools, local attachments and private board pilot. Separate development branch; no main merge, production deployment or Supabase migration.

### Findings and changes

- Desktop Undo/Redo, Save and Clear were hidden in compatibility controls, with keyboard shortcuts and mobile proxies only. Expose actual compact controls and visible live save status, keep existing toolbar/canvas and avoid duplicate mobile shortcuts. Add whole-collection JSON export and explicit reload-saved action (private cloud has separate reload/sync controls). Clarify whiteboard copy rather than imply existing simultaneous collaboration.
- Previous undo popped the last stroke regardless of object movement; clear discarded history. Record add, move and clear actions; undo/redo restores the actual action. Bound history to 60 completed operations per current board editing session. History resets on board switch/reload, not durable version history. Pointer cancellation rolls back an incomplete movement. Shape drawing tracks the active gesture kind, and pending image decoding cannot place a result into a different board after switching.
- Use the existing v2 collection key as the single canonical saved record. Legacy per-board stroke arrays are read only for migration if no collection exists; never overwrite the legacy source. No startup write for already saved collections. Compare the exact last-read canonical record before device writes; stale tabs retain their working copy and show conflict rather than replace a newer collection. This is a conservative whole-collection check, not transactional localStorage concurrency or automatic merge. User can export the open collection and reload. Invalid saved input is protected (no silently filtered records or empty replacement); original raw data downloadable. Save failures leave open working copy available for JSON recovery.
- Existing folder backup adapter now exports/restores the full collection rather than the legacy current-board array; accept validated legacy arrays as explicit one-board imports, require an explicit download of the prior browser copy and a separate confirmed restore before replacing it, prohibit restoring while drawing or with unsaved working copy. IndexedDB binary attachments remain separate and are **not** included in board JSON. Existing browser-folder connections must be reconciled with the new collection format via explicit load/save; no automatic merge of divergent copies.
- Private cloud: account-scoped sessionStorage pending copy of each completed change, restore on reload, block conflicting cloud revisions, retry bounded transient failures and on reconnect, clear checkpoint only after confirmed save. No browser-local private board content; session recovery can fail under quota and is not guaranteed after closing the tab. Account switch clears board memory/DOM before reload. Existing server RPCs and authorization unchanged; cloud images/attachments and true shared canvas collaboration still not enabled.
- Existing stored valid local compressed raster image references are accepted; invalid stroke/collection structure fails closed, originals are retained. Next stage should improve image/file size, type and decode limits, and mobile drawing controls.

### Planned remaining component stages

| Stage | Scope |
|---|---|
| 3.2 | Pen styles, colours, widths, shapes, text/sticky notes, selection and gesture behaviour |
| 3.3 | Image/file attachments, import/export and backup reliability |
| 3.4 | Saved-board organisation, recovery and lifecycle controls |
| 3.5 | Team sharing/permissions and collaboration design with isolated staging database |
| 3.6 | Mobile, keyboard navigation and accessibility |
| 3.7 | Large canvas performance, stress tests and release-readiness review |

### Verification and gates

Chromium/WebKit Playwright suite: legacy migration, strokes and move/clear undo/redo, board switching, whole-collection export, stale tab protection, quota failure, corrupt state preservation, demo isolation, mock cloud session recovery/conflict/account isolation, legacy storage backup import/export. Mocked accounts, no production RPCs. Real staging account and physical iOS/Android input, accessibility, attachment backup and low-memory performance remain release gates.

## 3.2 Drawing tools and single-object editing (development)
- Expose existing pencil, marker, brush, highlighter, eraser, line, triangle and sticky tools instead of hiding them. Visible colour swatches and picker, width, opacity, text size, sticky background, optional shape fill. Existing toolbar and visual hierarchy retained.
- Single-object selection outline, geometric hit-testing for paths/ellipses; apply style, edit text or note, duplicate, delete and deselect. Changes participate in existing undo/redo. Text edits use a labelled dialog, cancelled edits do not persist. Sticky text wraps/clips visually with an ellipsis while full original text is editable.
- Shift constrains straight lines/arrows to 45-degree increments and rectangles/ellipses/triangles to equal dimensions. Eraser uses destination-out so the dotted background is visible underneath; undo restores ink. Selection outline is excluded from raster exports.
- Same device and private-cloud UI; no new schema or production rollout. Single-object selection only; resizing, rotation, groups and touch/physical device validation are future improvements. Private cloud image limits remain unchanged.
- Automated browser coverage extends 3.1 with visible controls, styling, shape constraint, selection, delete/duplicate history, note editing, eraser and reload.
