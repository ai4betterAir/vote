# Kypyn disaster recovery runbook
Status: development-stage; actual backup inventory and restore drills not yet verified.

## Recovery targets (proposed, not guaranteed)
- Database recovery point objective (RPO): 24 hours, subject to backup frequency and tested coverage.
- Recovery time objective (RTO): 4 hours, subject to restoration drill and provider availability.
- Code/configuration: restore a known-good Git commit and re-deploy; source history is not a database backup.
- Local browser data: recover only from user-controlled exports. No server recovery is promised.

## Inventory and backup procedure
| Asset | Backup method | Proposed frequency | Verification |
|---|---|---|---|
| Database, including Auth and shared application schemas | Provider backups or secure logical exports appropriate to plan | Daily | Confirm timestamp, availability, scope and restore feasibility |
| Storage object bytes | Separate private encrypted copy, including object inventory | Daily or after significant uploads | Compare counts, checksums and sample retrieval |
| GitHub source, migrations and workflows | Git history and separate restricted repository copy | Every change | Check known-good commit and deployment |
| Secrets / OAuth and service credentials | Restricted secret manager, never repository, browser or report | After changes | Check recovery access without revealing credentials |
| Browser-local tasks, files and notes | User-controlled supported export | After significant changes | Test import in separate browser profile |

Check [Supabase backup guidance](https://supabase.com/docs/guides/platform/backups). Daily backups and PITR depend on plan and configuration; provider backup inventory must be checked directly in the provider console. Database backups do not include Storage object bytes. A shared authentication/database project also serves legacy functionality, so production restoration has a wider impact than Kypyn alone. Do not store sensitive dumps in GitHub or expose them in Master Admin. Use encrypted off-site copies and least-privilege access.

## Recovery procedure
1. Record incident, stop affected writes where feasible, preserve current evidence, identify scope and responsible operator. Do not delete or overwrite the only copy.
2. Identify a known-good commit and timestamp before the incident. Verify backup availability, integrity, scope and anticipated data loss. Notify all affected project owners and obtain explicit approval for any production restoration.
3. Restore into an isolated, access-restricted test environment first. Do not use production credentials or send real user notifications from the test environment. Use sanitized data where feasible.
4. Verify schema/migration compatibility, Auth and role boundaries, RLS and grants, workspace membership counts, audit records, sharing, storage object integrity and sign-in/sign-out. Confirm legacy voting and meeting functionality where affected.
5. For code-only issues, revert/redeploy a known-good commit without altering data. For database issues, assess the supported provider recovery method, preserve current state and coordinate maintenance downtime before production changes. No browser-based production restore is permitted.
6. After approved recovery, verify deployment, access controls, data integrity, and relevant workflows. Reconcile deleted/opted-out data so restoration does not silently reintroduce erased records. Rotate compromised secrets and revoke affected sessions if necessary.
7. Document actual recovery point, recovery duration, exceptions and follow-up. Record a passed/failed attestation in Master Admin only after the check was performed. Resolve the incident after validation.

## Retention
- Optional activity: rolling 90 Sydney calendar days; old rows are purged on subsequent opted-in activity or by the restricted expired-activity maintenance control. Independent scheduled purge is not configured. Opt-out removes recorded activity for that account.
- Backups: proposed daily copies retained 30 days subject to plan, legal obligations, privacy review and secure storage capacity. Do not treat this as an implemented schedule or guaranteed provider retention.
- Account, workspace, incident and audit data: retention and deletion criteria require separate approval; do not automatically delete those records.
- Backup copies can contain previously deleted data; isolate them, apply expiry controls and reconcile deletions when restoring.

## Restore drill acceptance criteria
At least quarterly (proposed): restore an approved backup in isolation; verify required schema/data, object checksums, role denial tests, key workflows and actual RPO/RTO; document results and securely dispose of temporary copies. Never mark a drill as passed simply because a backup exists.

## Outstanding items
Confirm subscription/backup settings, actual last usable backup, independent encrypted backup destination, storage coverage, scheduled retention cleanup, isolated restore environment and successful restoration test. Master Admin account activation is also pending. The recovery register is manual metadata, not a backup engine.
