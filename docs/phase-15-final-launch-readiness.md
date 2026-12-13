# Phase 15 — Consolidated launch-readiness assessment
Assessment date: 13 December 2026 (Australia/Sydney).
Decision: HOLD unrestricted production launch and paid launch. Existing development preview may remain accessible; use demo/synthetic information, not sensitive or critical work. This is a technical review, not legal or security certification.

## 15.1 Functional and accessibility QA
Evidence: 49088903727 passed all earlier regression steps (including all 27 authenticated mobile layout combinations, account/session controls, collaboration, reminders, membership and sandbox validations). New PWA test failed at offline navigation. 49088908096 deployed successfully, generated four install icons and staged 312 public files. 49088903689 audit completed; 84 case records observed in its log, zero reported overflow or execution errors, four page/device combinations with contrast findings (Dashboard today indicator; Connect schedule action and adjacent-month dates). Corrected those colors and versioned relevant styles. Changed PWA test to a separate local HTTP server that drops actual connections rather than relying solely on browser offline emulation. Repeat verification required; do not count the changed test as passed. Added scripts/release-smoke.py and deployment steps to test staged content and then canonical HTTPS website: 15 public page markers, four icon dimensions, manifest/worker, four excluded internal paths. Direct web retrieval of production pages was unavailable in this assessment; rely on actual deployment/probe results. Latest full regression 49091214141, audit 49091214223, deployment 49091245212 pending at recording.

Acceptance: latest code's full test suite and staging/public checks green, no unresolved high-severity functional/accessibility errors, test real account flows with authorized disposable accounts. Automated checks are not complete WCAG conformance or field performance evidence.

## 15.2 Physical device installation
Automated manifest/icon build succeeded. Physical device evidence remains outstanding.
- Android Chrome: visit https://kypyn.fyi/install.html, install using browser UI, launch from icon, inspect name/branding, portrait/landscape, keyboard, sign-out, reconnect.
- iPhone/iPad Safari: Share > Add to Home Screen; open as web app if available. Verify icon, standalone launch, safe-area layout, keyboard, offline guide, network recovery.
- Desktop Chrome/Edge and compatible Safari: install, verify app launch, window resizing and remove/reinstall.
- On each device: use synthetic accounts/data, confirm no account data shown by offline guide, no duplicate writes after reconnect, retain unsaved editor text in existing tab, update only after saving all tabs. Record device, OS/browser version, timestamp and actual pass/fail. Do not infer physical installability from viewport tests.

## 15.3 Master Admin and MFA
Current database count: zero actual Master Admins. Owner previously deferred activation. Verified active-session/role controls and read-only security readiness; rerun scoped security release SQL passed. No real account was created or elevated. Owner must register and verify intended account, have the trusted operator confirm exact UUID, grant through existing controlled procedure, verify real login and admin authorization, enroll MFA and test recovery independently before enforcing MFA. Do not send passwords, verification codes or recovery secrets in chat. Leaked-password protection advisory remains; provider plan/settings and shared Auth product isolation need review. No legacy voting changes. No production admin grants made.

## 15.4 Backup and recovery
Supabase project ACTIVE_HEALTHY, primary region Sydney. Three private Kypyn file buckets currently contain zero objects in aggregate; this is not evidence of backup coverage or absence of other app data. No backup inventory accessible through current management tools; no restore performed. Owner must check actual available backup date, retention and scope in Supabase console, arrange encrypted independent Storage backups, approve isolated restoration environment and run drill per docs/disaster-recovery.md. Never restore over shared production to test. Record recovery point and duration against proposed RPO 24h/RTO 4h; test auth, RLS, object integrity, legacy voting and scheduled jobs. Separate source history from actual data recovery. See https://supabase.com/docs/guides/platform/backups.

## 15.5 Private support and legal approval
Existing help/FAQ/feedback and contact pages present. Feedback prepares local text only. No private support mailbox verified or legal operator confirmed. Do not publish guessed email or personal administrator address. Owner must approve operator identity, dedicated private support address and responsible person; verify inbound/outbound delivery, access restrictions and escalation process. Prepare access/correction/deletion, complaint, breach response and retention processes. Confirm whether Australian Privacy Act applies and any other jurisdictional obligations. Review overseas processors and actual storage/retention; legal counsel to approve policy and consumer terms. Sources: https://www.oaic.gov.au/privacy/privacy-guidance-for-organisations-and-government-agencies/organisations/small-business ; https://www.oaic.gov.au/privacy/australian-privacy-principles ; https://www.oaic.gov.au/privacy/notifiable-data-breaches/quick-reference-guide-for-responding-to-data-breaches . This is a review checklist, not legal advice.

## 15.6 Payment and membership approval
Actual complimentary grants, sandbox customers and sandbox subscriptions all zero. Free preview remains available. Checkout stays disabled. Proposed Plus/Team limits advisory, pricing unapproved; do not turn them into contracts or restrict current access. Owner decisions: plan prices/currency, billing interval, tax and refunds, operator/business verification, approved provider, cancellation/renewal notices and support. Use isolated Stripe sandbox first, server-owned customer binding, allowlisted price IDs, signed webhook and authoritative state retrieval, retries/idempotency, cancellation and failure cases. No card data in Kypyn or chat; no live credentials or charges without explicit activation approval. Consumer rights/clear total costs and renewal terms review: https://www.accc.gov.au/consumers/buying-products-and-services/contracts and https://www.accc.gov.au/business/selling-products-and-services/supplying-products-or-services-that-are-paid-for . See docs/phase-11-subscriptions.md.

## 15.7 Release decision and evidence
| Gate | Status |
|---|---|
| 15.1 Functional QA | Prior functional tests passed; PWA regression and contrast repeat pending |
| 15.2 Device install | Icon build passed; real hardware tests outstanding |
| 15.3 Admin/MFA | Technical controls tested; activation and real MFA/recovery deferred |
| 15.4 Backups | Runbook and current metadata reviewed; backup inventory/restore blocked |
| 15.5 Support/legal | Guidance and policies present; owner/private support and formal approval outstanding |
| 15.6 Billing | Sandbox foundation tested; pricing/provider/approval pending; payments disabled |
| 15.7 Final launch assessment | Completed; HOLD unrestricted launch |

Database scope RLS/private buckets/public function exposure passed again. Dependency audit 49087840297 passed; latest repeat 49091245233 pending. Supabase advisories persist for intentional private tables without policies, legacy privileged function exposure and leaked-password protection. Two scheduled Kypyn jobs active, latest reported success (reminders 09:10 UTC and activity cleanup 03:17 UTC, 13 Dec). No external alert recipient configured. No user data deleted, privileges changed, production restore, new costs or payment activation. Changelog markdown unavailable; this package makes no schema changes.

Additional gates before unrestricted release: real two-account/device E2E, local-first data isolation, legacy election identity/authorization review, secrets rotation and product scope, accessibility manual audit, incident ownership, current backup evidence, legal signoff. Public preview status does not guarantee production-grade security. Only owner-approved verified evidence can clear the manual gates. Do not report Phase 15 as fully passed until then.

## Stability closeout — 13 December 2026

All four previous Phase 15 checks are now green:
- Full mobile/functional suite including the controlled PWA network-failure test: https://github.com/ai4betterAir/vote/actions/runs/49091214141
- Performance/accessibility audit: https://github.com/ai4betterAir/vote/actions/runs/49091214223 . Recorded results show zero automated violations, overflow cases and execution errors. Prior log counts included repeated records, so do not interpret raw log-line counts as unique test cases.
- Dependency security audit: https://github.com/ai4betterAir/vote/actions/runs/49091245233 . Dependency steps passed; scheduled availability job skipped on push.
- Canonical deployment: https://github.com/ai4betterAir/vote/actions/runs/49091245212 . Staged and public checks passed for 15 pages, four icon dimensions, manifest and worker, and four excluded internal paths. Deployment staged 312 files.

Added tests/security-billing-isolation.mjs for verified account, account switch with in-flight stale response, denial, unverified account and sign-out in Chromium and WebKit at 320px. Expanded audit route list from 26 to 38 routes (76 expected desktop/mobile cases), including PWA, help, FAQ, contact and membership/security pages. Audit now builds the production-equivalent PWA icons and emits a distinct case count and error/violation summary. Repeat runs pending at recording. No new major features or data changes.

### Owner-authorized two-account acceptance test
Use two verified disposable accounts A and B created through the normal signup/email verification flow. Do not share passwords, use real confidential documents, or add either account as Master Admin just for this test. Use a separate browser profile for each account. Use an isolated workspace and synthetic content. Record browser/device, commit, time, operation and actual result without storing identifying information in GitHub.
1. Register A and B, verify email, sign in, sign out, password reset; verify a revoked session cannot read private content. Test unverified access fails.
2. A creates a private cloud note/task/document and test file; B cannot read or download it. Check A on second browser/device. Compare saved revision, not local browser records. Test edit conflicts and failed upload recovery with synthetic content.
3. Authorized workspace admin creates a test workspace using existing admin workflow after owner activation; invite B, accept as B, verify roles; create a test document, restrict visibility, grant/revoke viewer/editor permissions, verify access changes on B. Test unauthorized access by an ordinary account. Do not use existing production workspaces for fixtures.
4. Within authorized membership, test team chat, direct conversation and attachment with synthetic text; mark read; verify nonparticipants cannot view direct conversations; revoke membership and check subsequent access fails. Check native notes/tasks/boards and meeting schedules separately from legacy local data.
5. Test reminder opt-in and due occurrence, read/snooze/dismiss, activity opt-in and disable. Verify checkout is disabled; sandbox data cannot enable real paid access.
6. Test installation, disconnect, reconnect, update and sign-out on physical devices. Confirm no account data is stored in service worker public cache. Check keyboard, landscape, screen reader and focus navigation. Verify saved changes from a second device.
7. Clean up disposable data/accounts using approved supported deletion procedures only. Record remaining data/retention if deletion is incomplete. Do not delete existing records or shared Auth users to clean up fixtures.

Owner-only blockers unchanged: actual two-account test, physical-device install, Master Admin/MFA and recovery, verified backup/restore, private support and legal operator, legacy voting and shared Auth scope, leaked-password protection, approval of payment pricing and provider. No automated production restore, user grants or payments. Development preview remains the recommended release posture.

## Final automated stability checkpoint — 13 December 2026

- Expanded audit 49091734579 reports AUDIT SUMMARY: expected_cases=76, completed_cases=76, distinct_cases=76, execution_errors=0, automated_violation_cases=0, horizontal_overflow_cases=0. This is the exact emitted summary, not a count of duplicated workflow log lines. Anonymous/demo Chromium lab scope, not real user performance or full manual WCAG verification.
- Full regression 49091767557 succeeded, including PWA controlled network failure and all four Chromium/WebKit account security and billing isolation scenarios. Both tests exercise synthetic account responses, not production accounts.
- Changed site audit failure condition to reject future automated violation or horizontal overflow cases, as well as missing/duplicate cases or execution errors. Artifact is still emitted first. This creates a failing CI signal, not a branch protection rule or an automatic block on the independent Pages deploy workflow. New strict-check run not yet verified.
- Previous dependency audit and canonical live smoke checks remain green at their recorded commits. No new product features or production data changes.

Manual evidence register (none may be marked passed merely because a procedure exists):

| Gate | Required evidence | Status |
|---|---|---|
| Two-account acceptance | Dated authorized A/B real-account and cross-device test log | Awaiting owner-controlled test accounts |
| Physical installation | Android/iOS/desktop browser version, standalone launch, icon, offline and update checks | Awaiting devices |
| Master Admin and MFA | Exact verified intended account, successful authorized admin operation, second-factor enrollment and recovery evidence | Deferred by owner |
| Backup and recovery | Provider backup inventory and separate object backup plus isolated restore result | Owner/provider console required |
| Private support | Verified inbound/outbound private mailbox and assigned responder | Owner confirmation required |
| Legal and privacy | Confirmed operator, retention and deletion procedures, applicable privacy/consumer review | Owner/legal review required |
| Legacy voting and shared Auth | Approved scope, privacy and account-bound eligibility/authorization acceptance tests | Separate review required |
| Leaked-password protection | Provider setting and plan confirmation; verified enforcement where available | Owner/provider console required |
| Billing | Approved prices/provider, actual sandbox end-to-end evidence, explicit authorization for live payment | Disabled; defer for free preview |

Keep the existing development preview accessible without encouraging sensitive or critical use. Unrestricted release remains HOLD. Do not repeatedly redesign or add features simply to advance numbered phases; prioritize resolving the manual evidence gates. No administrator activation, MFA enforcement, backup restore, new account, production privileges, support mailbox, or payment action was performed.
