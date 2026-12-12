# Kypyn private cloud storage rollout — Phase 6 foundation

Status: database installed and tested with rollback-only synthetic accounts; cloud editor enabled in source. Browser regression and production deployment are tracked separately.

## Implemented

- Additive migration `20261212182423_kypyn_6_private_cloud_records.sql` installs the account-owned `surma_private_items` table in the existing shared project.
- All CRUD policies require the actual verified account and an active Auth session. No Master Admin override is provided for these personal records. Ownership and source keys cannot be reassigned by clients. Server-managed revision and timestamp are updated by trigger.
- Cloud Workspace at `cloud.html` supports notes, tasks, text documents and meeting schedules, pagination, manual refresh and automatic 30-second list refresh when idle across devices, and explicit reviewed local import. A stale revision is rejected by the server-side compare-and-swap update/delete API; direct browser updates and deletes are revoked. unsaved text remains available for manual copying. Stable source keys prevent duplicate imports.
- Account changes and sign-out clear cloud lists, edit forms and pending import previews. Demo mode remains separate.

## Verified database acceptance

Two synthetic verified accounts independently accessed their own records. Cross-account reads, updates, deletes, forged ownership, owner reassignment, stale-revision updates, invalid sessions and duplicate source keys were rejected or returned no rows as appropriate. Test fixtures rolled back. Real account/real browser cross-device verification is still required.

## Limits / remaining Phase 6 work

- This is a separate cloud text editor, not automatic synchronization of the original tools. Local browser data and connected folders remain shared on a browser profile. No automatic migration, merge, deletion or account reassignment of local records.
- Native whiteboard sync, team/event/chat records, calendar/dashboard integration, offline editing and conflict-resolution workflows remain separate work. Never upload meeting passcodes or tokens; review imported free text.
- Existing browser records may belong to another person. Import only with explicit permission. Do not use a shared browser for confidential legacy records.
- Actual provider backup and restore-drill verification remain outstanding. Migration was additive and did not alter existing data or legacy voting policies; do not drop the table for rollback.
- The current UI refreshes record lists periodically when idle, not realtime or offline synchronization. No full-site account isolation claim is made.

## Rollback

Set `ENABLED=false` in `assets/surma-cloud-config.js` and redeploy; keep cloud data intact. Confirm the user's ownership before any later import or recovery operation.

## Phase 6 continuation

- Migration `20261212183120_kypyn_6_private_files_revision_api.sql` creates private Storage bucket `kypyn-private-files`, with per-user UUID prefixes, verified active session checks, a 10 MiB object limit and no public download or browser overwrite policy. User-controlled upload, download and confirmed delete are available in Cloud Workspace. File names are normalized to a safe subset. Original files are not automatically uploaded or deleted.
- Storage metadata policy tests passed for owner read, cross-account read/insert denial and invalid session denial. SQL deletion is intentionally blocked by the provider; actual object byte upload/download/delete and two-account Storage API tests still require real authenticated test accounts. No actual user files were accessed. No malware scanning or account-total quota has been implemented.
- Native Pinboard, My To-Do and Documents now link to their respective filtered cloud views; My Files and WeavlyBoard link to private file storage. These are separate cloud views, not native synchronization. All legacy local data and connected folders remain unchanged and are not fully account-isolated.
- No background sync of unsaved editor text, offline queue or automatic merge is implemented. Realtime, native component adapters, local migration decisions, full account isolation, backup verification and end-to-end live testing remain release gates.

## Native notes and tasks pilot

- `components/personal/cloud.html` and `components/my-to-do/cloud.html` reuse the native component scripts and layout in an opt-in private mode. They share one separate server-owned dataset for notes, tasks and project labels. This does not merge the separate Cloud Workspace text records or legacy local data. Generated pilot HTML templates must be kept in step with the original designs until a shared template system is introduced.
- Migration `20261212222651_kypyn_6_native_notes_tasks.sql` stores the bounded JSON snapshot in a private RLS table. The expected owner and revision are required on the server; malformed payloads, cross-account calls, invalid sessions and stale revisions are rejected. No anonymous or direct browser table access.
- Committed native edits queue a save after a short delay. The status panel indicates acknowledgement, errors and conflicts. The browser does not store the native content in localStorage; pending data remains in memory and can be exported after confirmation. A user can reload the cloud version after resolving/exporting a conflict. Pending edits may be lost on sign-out, closing a tab, or browser failure. This is not offline persistence, realtime merging, automatic cross-device refresh, or guaranteed recovery of unsaved form text. Note-to-task conversion flushes the snapshot before navigation.
- Folder and legacy sharing controls are intentionally not loaded in these pilot pages. Existing local and demo modes remain unchanged; no migration or automatic upload. Never use the legacy browser mode for confidential records on a shared browser.
- Synthetic database isolation and revision tests passed. The browser workflow and real two-account/two-device checks are independent release gates. Full native migration, secure explicit import, document/whiteboard/meeting/calendar integration, offline recovery, and conflict merge remain outstanding.

## Native Documents and cloud agenda

- Native Documents pilot: components/workspace/cloud.html. Existing layout and text editor are reused with a separate, account-owned document snapshot, folders, pinned documents, templates, JSON/text export and queued saves. The original local editor stays available; import into this cloud pilot is intentionally disabled pending reviewed migration.
- Migration 20261212223640_kypyn_6_native_documents.sql validates snapshot shape and size (2 MiB database maximum; conservative 2 MB client check), enforces expected owner/session and revision, and blocks direct browser table access. Rollback-only two-account tests passed. No user data migrated.
- Calendar and Dashboard include a separate private cloud agenda showing incomplete native cloud tasks and up to 100 cloud meeting schedules for a selected date. No local entries, recurrence expansion, or external meeting providers are included. This is read-only and does not replace the existing calendar.
- Pending document edits remain in tab memory; export a pending copy before resolving conflicts. Account changes lock/clear the private view. Browser closure or sign-out can lose pending changes. No offline persistence or automatic merging.
- Browser regression workflow includes document save/reload/conflict/account switch and agenda date/account isolation tests. Actual live cross-device verification remains a release gate.
