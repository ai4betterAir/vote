# Phase 12 — Security, privacy and launch readiness

## 12.1 Baseline, 13 December 2026

Read-only production metadata audit: 33 Kypyn-scoped tables (26 private-schema, 7 public-schema including surma_private_items) have RLS; zero anonymous table grants; zero direct authenticated CRUD grants on private tables. Three Kypyn storage buckets are private and have 10 MiB object-size limits. No public kypyn_* function is callable by anon and no exposed public kypyn_* SECURITY DEFINER function is callable by authenticated. tests/security-release-check.sql is repeatable and passed on production. These metadata assertions do not prove all row policies or private RPC logic are correct. Existing synthetic role/isolation tests supplement them.

Provider security advisor categories: RLS enabled without policies (intentional deny-all private tables), anonymous/authenticated callable SECURITY DEFINER functions in legacy voting/poll APIs, and leaked-password protection disabled. Ten legacy public functions are callable by anon and/or authenticated; compatibility and access checks must be audited separately before public election use. No legacy grants or data changed. Password protection, admin MFA, shared Auth product membership scope and actual admin activation remain unresolved. Supabase changelog markdown inaccessible. No penetration test or full security certification claimed.

## 12.2 Publication security

scripts/stage-public-site.py and deploy.yml now stage tracked public assets plus generated local SDK/responsive hero candidates, exclude internal dirs and common credential/backup/source extensions, and reject selected high-confidence secret patterns without logging values. Build must pass before deployment. Check public URLs and static assets, especially previously referenced operational documents. This is a limited heuristic scanner, not full secret scanning, does not remove secrets from Git history, and does not protect the public source repository. Rotate any previously disclosed credentials in their provider consoles; do not paste them in chat or commit them. GitHub secret scanning, dependency scanning, CSP/security headers and deployment artifact review remain pending. No credential rotations or provider auth settings changed.

## 12.3 Legal and privacy

Privacy and Terms updated to describe complimentary preview labels, usage reporting, and disabled payment collection/renewal/quota enforcement. Operator identity, private support channel, applicable privacy obligations, overseas processing, retention/deletion processes and professional legal review remain unresolved. No compliance certification claimed.

## 12.4 Operational gates

| Gate | Status |
|---|---|
| Kypyn metadata exposure checks | Passed |
| Private file bucket settings | Passed |
| Public-only deployment staging | Committed; verify new build |
| Legacy voting function authorization | Review required |
| Shared authentication scope | Review required |
| Leaked-password protection | Disabled per advisor |
| Master Admin registration/activation | Deferred |
| Admin MFA and recovery | Unverified |
| Real multi-account/device access tests | Pending |
| Backup inventory and storage object backup | Unverified |
| Isolated restore exercise | Not performed |
| Incident response and monitoring | Runbook exists; live operations not verified |
| Operator identity/private support/privacy review | Pending |
| Full accessibility/physical device testing | Pending |
| Payment activation | Disabled |

Backup documentation: https://supabase.com/docs/guides/platform/backups ; database backups exclude actual Storage objects, which require separate backups. Existing docs/disaster-recovery.md specifies proposed RPO/RTO and isolated restore process. No backups downloaded, restored or deleted. Provider plan, actual backup availability and retention must be verified by owner or authorized management API.

Previous usage preview regression passed in 49082561067 and deployment 49082603101 succeeded. The overall test suite still fails the Phase 10 iPhone SE/WebKit record-collaboration native select overflow check; latest logs identify memberPick intrinsic width. Do not declare full launch readiness.

Next package: MFA/session and product-scope review, legacy authorization review without disrupting elections, backup inventory/isolated restore planning, vulnerability and dependency checks, operational incident procedures and correction of unresolved regression. No payments or new account restrictions enabled.

## Package 12.2 — Session protection and account-security readiness

Applied 20261213082417_kypyn_12_admin_session_security_readiness.sql: Master Admin predicate now requires a verified live session, not merely a matching role row and confirmed email. The account-security RPC returns only the caller's role, verified MFA-factor count and current-session assurance readiness; no secrets, factor identifiers or recovery data. MFA readiness requires both AAL2 token claim and session AAL2 plus at least one verified factor; not an enforcement policy. Synthetic rollback tests passed current admin session, forged metadata/assurance claim denial, revoked/nonexistent session denial and owner isolation. No real administrator activation, MFA enrollment, authentication setting change or mandatory MFA enforcement. Account-security page linked from Dashboard; no actual browser MFA enrollment/recovery verified.

Supabase project status ACTIVE_HEALTHY, primary database region ap-southeast-2 (Sydney). This is not confirmation of all providers' processing locations. Available tools do not expose backup inventory/retention; no restore performed. Owner must check provider console and approve isolated recovery exercise. Leaked-password protection and legacy voting advisories remain unresolved. Changelog markdown unavailable; official JWT claims guidance consulted (https://supabase.com/docs/guides/auth/jwt-fields).

Restricted website deployment 49085057057 succeeded. Prior full regression 49085057107 failed the iPhone WebKit member selector overflow. Changed option display to shortened UUID while keeping exact UUID as option value and separate visible full identifier for permission confirmation. No permissions changed. Repeat mobile regression 49086945287, deployment 49086945264 pending when recorded. Further dependency scanning and operational monitoring remain pending.

## Package 12.3 — Dependency monitoring and release review

- Added .github/workflows/security-check.yml: daily scheduled and manually dispatchable checks, plus dependency audit on relevant pushes. Resolves the pinned production SDK and build package dependency tree without lifecycle scripts, saves observed lock and npm advisory report, fails for high/critical findings or invalid audit response; checks pinned Pillow against OSV and records findings. This is an observed dependency resolution, not a committed reproducible lockfile or comprehensive supply-chain audit. Live availability probes run only on schedule/manual dispatch and check four public pages plus three internal paths that must be unavailable. No external notification recipient configured; failures appear in Actions. First dependency audit pending; scheduled availability checks not yet observed. Review advisories before changing dependencies.
- Expanded public staging checks to cover test/live Stripe secrets, webhook secrets and privileged legacy JWTs, without printing matched values. Existing publishable and anon tokens are not treated as secrets. Heuristic scanning is not full history scanning; provider credential rotation and repository secret-scanning configuration remain necessary. Deployment 49086945264 succeeded before this scanner enhancement; new deployment 49087737432 pending.
- Read-only legacy authorization review inspected ten publicly exposed privileged function definitions. Some provide intentional legacy public roster/participation/result functions; others use legacy tokens or poll role checks. Existing result-release guards are present. Legacy identity verification and administrator authorization need stronger account-bound checks; poll eligibility should use current verified account/session state; public participation/roster visibility requires privacy review and explicit access rules. Keep this separate from the Kypyn workspace and test election compatibility with synthetic data before changing privileges. No election data, grants or voting rules modified. Do not rely on legacy voting for binding decisions until reviewed and tested.
- Previous iPhone document collaboration fix passed in 49086945287; next failing selector was record-access viewerPick. Shortened viewer UUID labels while retaining full exact selection and separate visible identifier; bounded private chat option labels to avoid another native select overflow. Repeat mobile run 49087690483 pending. No change to authorization.
- Dependency workflow first run 49087716603, repeat 49087737467. No completed scan or uptime guarantee claimed. Incident response: review failed run, record scope and severity, preserve logs without copying secrets/user data, assess affected deployment, revert code if appropriate, rotate compromised credentials using provider consoles, and document incident and remediation in the existing restricted admin recovery register once activated. No automated production writes, rollback or account suspension configured.

Launch decision: core development can proceed to Phase 13, but production approval remains blocked by verified backup/restore, actual admin/MFA recovery, leaked-password protection, shared product scope, legacy voting, private support/operator verification, real-device/accessibility and latest security/regression results. Payment remains disabled. No compliance or penetration-test certification.

First audit 49087716603 completed: npm reported zero advisories in resolved SDK/build dependencies; Pillow 11.3.0 OSV query returned 96 advisory records (not necessarily unique vulnerabilities). Audit failed as intended. Updated deployment, site audit and security checks to pin Pillow 13.0.0 (official release https://github.com/python-pillow/Pillow/releases/tag/13.0.0); repeat build and audit required before marking the dependency remediation verified. No production user uploads processed by the image build. Both existing Kypyn cron jobs active and last runs succeeded: activity cleanup at 03:17 UTC and reminder generation at 08:30 UTC on 13 December 2026. This is point-in-time verification, not continuous incident alerting.
