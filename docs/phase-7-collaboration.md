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

## Restricted visibility and record attachments

- Record access page: `record-access.html`, linked from shared document/task collaboration. Existing documents remain workspace-visible unless explicitly restricted. A restricted document is visible to workspace administrators and individually granted viewers or editors. Viewer and editor grants are independent; revoke both to remove access, or remove membership. Membership removal cascades grant deletion. Tasks remain workspace-visible.
- Private bucket `kypyn-shared-attachments` stores files under workspace/record/random-UUID--filename. Current record visibility controls read access, and only workspace administrators can upload/delete. 10 MiB per file; no upsert or public URL. UI uses authenticated downloads. Previously downloaded copies and separately issued signed URLs cannot be recalled. No malware scanning, aggregate quota, independent backup or attachment retention policy is implemented. The current UI shows up to 100 objects per record.
- Migrations `20261213013749_kypyn_7_restricted_documents_attachments.sql` and `20261213013813_kypyn_7_record_returning_policy.sql` add scoped visibility, private RLS tables and storage policies. An initial INSERT RETURNING test found that a row lookup in the SELECT policy could not see the newly inserted row; corrected using row arguments. Rerun passed: restricted list and detail-RPC denial, viewer grant and upload denial, editor visibility, outsider and membership-revocation isolation, attachment metadata access. No actual objects or memberships persisted.
- Previous delegated editor/assignment/version history browser tests passed (49050767032), deployment 49050794011 succeeded. New record access/attachments browser workflow is separate. Real Storage API upload/download/delete with actual authorised and unauthorised accounts still requires verification.

## Consolidated Phase 7 review

Core collaboration is implemented as a scoped pilot: invitations, role management, records, text chat, delegated editing, task assignment, revision history, document confidentiality and attachments. This is not full production readiness. Outstanding: actual two-account onboarding/permission tests, simultaneous editing, mail delivery, chat moderation/retention, storage quota/scanning/backup, pagination, secure deletion and signed URL expiry policy. Master Admin activation remains deferred; no production workspaces exist. Do not create unsolicited membership or send invitations. Review earlier legacy sharing and local account-isolation limitations separately. No payment or provider configuration changed.
