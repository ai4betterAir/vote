# Kypyn Phase 7 — workspace collaboration

## Implemented
- Collaboration centre: `collaboration.html`, linked from Dashboard and Cloud Workspace. Verified users receive in-app invitations addressed to their exact verified email. Invitations expire after seven days; acceptance grants ordinary membership only. Administrators can revoke pending invitations and remove ordinary members; the platform master administrator retains control of workspace-admin roles.
- `team-cloud.html?view=document` and `?view=task` extend the existing membership-scoped record editor. Documents are plain text summaries (5,000-character limit); tasks use title, description, date and status. Only workspace administrators create or update; assigned members read. No concurrent text editing, per-document ACLs, file sharing or granular task assignment yet.
- Scoped activity history covers new shared-record inserts/updates and invitation operations through this collaboration API. It excludes record and chat contents, and does not replace the platform audit log.
- Migration `20261213011724_kypyn_7_collaboration_invites_history.sql`: private RLS tables with no direct browser privileges, authenticated verified-session RPCs, exact recipient matching, duplicate/replay prevention, revocation and admin-only overview. No automated email delivery or new workspace creation by ordinary users.
- Rollback-only database tests passed for invitations, recipient isolation, duplicate and replay denial, member access, admin-only management, revocation and history. No real workspace or membership was created.
- Phase 6 baseline: all browser regression steps passed (run 49047352808); deployment 49047383471 succeeded.

## Release gates
- Verify new browser CI and deployment, then test two real verified accounts after Master Admin activation and workspace creation.
- Per-item viewer/editor sharing integration, true document collaboration/version history, member task assignment, attachment sharing, moderation, notifications and mail delivery remain outstanding. Existing legacy local data and shared copies are not automatically migrated.
- Invitation email addresses/history are retained in the database pending an approved retention policy. Revocation prevents new server reads but cannot recall previously downloaded content.
- Current interface limits results to 100 recent entries; pagination and retention controls remain pending. No production invitations were sent.

## Delegated record collaboration

- All workspace members retain viewer access to shared documents/tasks. Administrators may grant/revoke individual ordinary members' document editor permission, or assign/unassign one member per task. Document editors can change title and text only; task assignees can change status only. Administrators still manage all record fields. This is not item-level confidential viewing or simultaneous editing.
- Each text change preserves the prior document revision (latest 50 text versions). Current editors and administrators can copy an earlier version into the editor and save as a new revision; revision comparison prevents silent overwrites. Old versions may contain removed text, so do not use editing as a privacy erasure mechanism.
- Migration 20261213012121_kypyn_7_record_editors_assignments_versions.sql creates private RLS tables, membership-linked grants/assignments, and verified-session RPC. Membership removal cascades grant/assignment deletion. Rollback-only tests passed viewer denial, editor changes, stale revisions, history, task assignment, outsider denial, escalation denial and revocation cleanup. No real content or permissions changed.
- The previous invitation/member management CI and deployment passed. New browser test and production deployment must be checked separately. Shared file attachments, granular viewing restrictions, live editing, real-account collaboration tests, email delivery and retention policy remain outstanding.
