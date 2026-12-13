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
