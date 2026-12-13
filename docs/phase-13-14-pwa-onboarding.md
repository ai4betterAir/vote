# Phases 13–14 — PWA, onboarding, help and feedback

## Phase 13 — Progressive web app

- Manifest uses relative scope/start URL and standalone display, existing green theme, 192/512px PNG icons, 512px maskable icon, Apple 180px touch icon, and dashboard/getting-started/help shortcuts. The deployment generates PNGs using the existing embedded favicon artwork and its crop, validates image dimensions and includes all required icons in the staged public website. Artwork has not been redesigned. Build versions the public cache from worker/guide content.
- Homepage and installation page register the service worker. It intercepts only same-origin GET navigations within scope, uses network-first with no-store, and falls back to a static public offline page if fetch fails. It does not cache any account page, API, auth response, file, message, payment data or POST request. The only Cache Storage entry is the public offline guide. Existing browser-local storage is distinct; no offline editing or write replay promised. No push notifications, background sync, automatic reload of other tabs or app-store package.
- install.html includes Android/iOS/desktop instructions, conditional browser install prompt, update check, explicit update activation and save-work warning. Device/browser installability is not guaranteed until physical tests. References: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable and https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Installing.
- tests/pwa-onboarding.mjs checks manifest, real service worker, cache allowlist, offline navigation to dashboard and auth callback, reconnect, checklist persistence/reset and local feedback preview/download. Browser UI installation dialogs, Apple Home Screen icon and multi-tab upgrade lifecycle require manual tests. No private data used.

## Phase 14 — Onboarding and help

- getting-started.html provides six optional self-marked steps. Stores only boolean checklist flags in localStorage, not account-bound or cross-device. Browser storage failure degrades to session-only state. Reset removes flags. Links to demo, signup/sign-in, cloud workspace, collaboration, security and installation.
- help.html is a guided entry point to existing searchable FAQ, common troubleshooting, account/security, sharing, reminders and install guidance. contact.html links to it and feedback.html.
- feedback.html prepares a non-sensitive report locally, validates required fields and consent, renders plain text, enables copy/download; no network submission, persistence or public issue creation. Users may manually post appropriate reports to the public tracker. No private support inbox, ticket handling or staff response commitment is implemented. Private contact remains a launch blocker.
- Homepage, dashboard, FAQ and contact navigation updated; Privacy/Terms explain public cache, local checklist and local report preparation. No authentication/database/payments changes.

## Verification and remaining launch gates

Previous full regression 49087690483 succeeded; previous dependency audit 49087840297 succeeded (Pillow upgrade audit passed); scheduled availability was skipped on push. Latest combined regression and production build must be checked before claiming deployment/verification. Real device installation, visual review of generated icons, offline behavior on installed Safari/Android, updates across multiple tabs, private support identity and workflow, actual backups/restore, MFA enrollment/recovery, legacy voting, legal review and payment configuration remain outstanding. Core feature implementation of phases 13–14 does not certify launch readiness.

