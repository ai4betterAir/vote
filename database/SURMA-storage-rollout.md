# Kypyn private cloud storage rollout — Phase 6 foundation

Status: database installed and tested with rollback-only synthetic accounts; cloud editor enabled in source. Browser regression and production deployment are tracked separately.

## Implemented

- Additive migration `20261212182423_kypyn_6_private_cloud_records.sql` installs the account-owned `surma_private_items` table in the existing shared project.
- All CRUD policies require the actual verified account and an active Auth session. No Master Admin override is provided for these personal records. Ownership and source keys cannot be reassigned by clients. Server-managed revision and timestamp are updated by trigger.
- Cloud Workspace at `cloud.html` supports notes, tasks, text documents and meeting schedules, pagination, manual refresh across devices, and explicit reviewed local import. A stale revision does not overwrite a newer revision through the editor; unsaved text remains available for manual copying. Stable source keys prevent duplicate imports.
- Account changes and sign-out clear cloud lists, edit forms and pending import previews. Demo mode remains separate.

## Verified database acceptance

Two synthetic verified accounts independently accessed their own records. Cross-account reads, updates, deletes, forged ownership, owner reassignment, stale-revision updates, invalid sessions and duplicate source keys were rejected or returned no rows as appropriate. Test fixtures rolled back. Real account/real browser cross-device verification is still required.

## Limits / remaining Phase 6 work

- This is a separate cloud text editor, not automatic synchronization of the original tools. Local browser data and connected folders remain shared on a browser profile. No automatic migration, merge, deletion or account reassignment of local records.
- Whiteboards, attachments, binary files, team/event/chat records, calendar/dashboard integration, offline editing and conflict-resolution workflows remain separate work. Never upload meeting passcodes or tokens; review imported free text.
- Existing browser records may belong to another person. Import only with explicit permission. Do not use a shared browser for confidential legacy records.
- Actual provider backup and restore-drill verification remain outstanding. Migration was additive and did not alter existing data or legacy voting policies; do not drop the table for rollback.
- The current UI is designed for manual refresh, not realtime or offline synchronization. No full-site account isolation claim is made.

## Rollback

Set `ENABLED=false` in `assets/surma-cloud-config.js` and redeploy; keep cloud data intact. Confirm the user's ownership before any later import or recovery operation.
