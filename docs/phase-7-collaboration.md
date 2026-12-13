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
