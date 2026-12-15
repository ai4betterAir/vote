# Pinboard improvement package — 16 December 2026
Scope: existing local, demo and opt-in private cloud Pinboard; approved visual design retained. This is a component development branch, not a launch.

- Add Save drafts with an outstanding count, keyboard save within a note, note duplication and a browser leave warning for meaningful unsaved edits.
- Preserve dirty text during cross-tab refresh; compare the exact last-read local record before modifying, removing or converting it. A mismatch does not write storage. Duplicate is an unsaved copy; it does not inherit pin or archive status. Existing cloud optimistic revision validation remains unchanged and the global cloud status is authoritative.
- Direct local-mode users to the existing private cloud Pinboard. Correct misleading cloud footer to state the distinction and confirm cloud synchronization before leaving. No automatic migration or account isolation claim for the legacy local store.
- Preserve colours, tags, filters, archive, explicit per-card Save and grid/list views. Cloud and demo continue using their existing separate storage; no schema, real accounts or personal data changes.
- When converting a note to a task, do not navigate away if other drafts remain unsaved.
- Add Chromium/WebKit regression coverage for local draft protection, stale edit/delete/conversion, duplicate, save drafts, demo persistence and local isolation. Existing mocked two-account cloud regression remains in the component workflow.
- Manual/real account and physical-device tests remain outstanding. Browser leave warnings are best-effort, not durable recovery or automatic saving. Local storage is still not account-isolated, and cross-tab comparison is best-effort (not transactional locking). Cloud data is not necessarily synced just because a card says it is in the working copy. Image attachments, durable draft recovery, full real-account parity, shared-board permissions and real cross-device sync testing are separate future work.

No production deployment or data changes requested by this package.
