# Kypyn LockMate — development and release plan
**Scope:** Windows first, Android second | **Pilot:** 0.1

## Product objectives and boundaries

LockMate is a separate Kypyn workspace component for authorised device owners.
The initial release is a transparent local pilot and policy drafting interface.
A browser cannot inspect or control desktop/mobile apps. It must never display
a device as secured until its native client acknowledges actual enforcement.
No app inventory, access token, PIN or policy is uploaded in the pilot.

| Phase | Work | Acceptance / release gate | Status |
| --- | --- | --- | --- |
| LM01 | Personal workspace tile, mobile workspace, dashboard and responsive LockMate page | Desktop/mobile navigation; keyboard labels; no fabricated device or lock status | Implemented; desktop and 320/390 px browser checks passed |
| LM02 | Windows policy schema, validated local draft builder, JSON import/export | Reject malformed, duplicate, oversized, relative and wildcard paths; export round trip | Implemented |
| LM03 | Windows native pilot via AppLocker hash-deny rules for a separate non-admin local user; preserve other access | Preview no writes; refuses existing or managed policies; audit first; admin unaffected; packaged apps unaffected; checked backup/restore | PowerShell parser passed; Windows device test pending |
| LM04 | Windows release engineering: signed desktop GUI (C#/.NET), install/uninstall, secured policy storage, transparent status and per-user unlock | Windows 10/11 VM matrix; reboot/restore; signing; install/uninstall | Planned |
| LM05 | Android managed-device pilot (Java, Android framework, DPM suspend/restore) | Explicit authorised provisioning; eligible apps; protected packages excluded; existing suspensions not adopted; failure recovery | Debug APK compiled and lint passed; Android device test pending |
| LM06 | Android consumer/privacy mode feasibility and permissions | Evaluate platform and Play Store policies; use least privilege; no hidden accessibility/overlay access, no unsupported anti-uninstall | Planned |
| LM07 | Authenticated cloud device enrolment; consent, revoke, native client identity | Expiring single-use enrolment; owner can revoke; native client authenticates independently | Planned |
| LM08 | Versioned policy sync and acknowledgement | Idempotent operation IDs; authenticated policies, expiry, monotonic revisions, per-device ack/failure; stale device status | Planned |
| LM09 | Scheduling, time zone and clock handling, focus/family modes | Local schedule execution; emergency allowlist; guardian/owner approval, DST tests; safe expiry and recovery | Planned |
| LM10 | PIN or OS biometric authorisation where supported; recovery | Windows Hello/Android Keystore-backed authorisation; rate-limited fallback; no plaintext PIN; documented recovery | Planned |
| LM11 | Privacy, accessibility, security and release test | Threat model, security/recovery matrix, store review, signing, clear privacy notice, support | Planned |
| LM12 | iOS feasibility (future, not current scope) | Apple Family Controls entitlement, device tests and distribution approval | Deferred |

## Architecture and future backend
- Static frontend: components/lockmate/ with local ephemeral drafts.
- Windows: local PowerShell 5.1 + group-policy AppLocker module. Hash-deny rules only for a separate standard local account. Audit before enforcement; AppIDSvc must run; backup in an administrator-write directory. No service installation and no rule edits by the browser.
- Android: native device-owner test provisioning, suspension API, local recovery journal. Normal Android installation does not grant management rights. No app data or network permission.
- Planned Supabase model (no schema deployed): devices(id, owner_id, public_key, platform, enrolled_at, revoked_at); enrollment_challenges(hashed_code, owner_id, expires_at, consumed_at); device_policies(device_id, revision, policy, issued_at, expires_at); device_acknowledgements(device_id, revision, status, timestamp). Enforce authenticated owner-scoped RLS on all tables; trusted server issues enrolment and authenticated updates; private device keys remain in OS credential storage; acknowledgement verifies device proof and replay prevention. Never use a service-role key in a client.
- Device-side scope: enforce only consented rules, reject protected targets, show owned/managed status, provide documented recovery. Avoid restrictions on apps required for emergency access, system recovery, administration or connectivity.

## Verification checklist
### Web
- Home tile, dashboard launch tile, desktop/mobile menu open LockMate.
- Mobile 320–430 px / tablet / desktop; keyboard navigation; labels and responsive layout.
- Add, remove, duplicate, malicious input, malformed file, size limit, JSON round trip.
- No login-specific restrictions persisted in shared browser storage, no fake state.
- Existing site deployment smoke/security checks pass.

### Windows (isolated VM with independent administrator)
- Fully patched Windows 10/11, standard target user, no domain/MDM, no existing AppLocker configuration.
- Preview leaves local policy unchanged; bad target/path rejects safely; hash denies only intended account.
- Audit intended denies; Windows, admin recovery, signed packaged apps and unrelated desktop apps still work.
- Enforce actually blocks new launch on standard account; administrator and alternate user can launch.
- Restore original policy; verify before/after reboot; app updates not falsely represented as blocked.
- External drift refuses overwrite; error rollback, stopped service, and existing rules refusal tested.
- No enforcement tests against a real user's machine from unattended CI.

### Android (spare device/emulator)
- Build/lint with JDK 17 + SDK 35; target API 35, min API 26.
- Normal install reports not authorised; authorised owner setup confirmed; system packages and LockMate excluded.
- Lock harmless installed app; verify rejection of launch; unlock and verify.
- Existing suspension untouched, partial failure surfaced, journal survives restart; unlock all tested.
- Android 8/11/14/15+ and at least one physical device; owner removal and supported recovery tested.
- No distribution before review or signed release.

## Required before public security claims
The 0.1 sources are a development pilot, not a production security product.
Windows runtime and Android build/device checks must be signed off in the test
environments. Replicate recovery and document unsupported versions/devices.
Build signed release artifacts, extend CI compile/lint/security checks, use a release branch,
and explicit approval for production security-sensitive changes.

## Official references
- Windows AppLocker: https://learn.microsoft.com/windows/security/application-security/application-control/windows-defender-application-control/applocker/applocker-overview
- Windows cmdlets: https://learn.microsoft.com/powershell/module/applocker/
- Android DPM: https://developer.android.com/reference/android/app/admin/DevicePolicyManager
- Android permission disclosures: https://developer.android.com/privacy-and-security/declare-data-use
