# Kypyn Phase 9 — Notifications and reminders

## Implemented
- notifications.html, linked from Dashboard: verified-account in-app alerts for incomplete private native tasks (including overdue), private recurring meetings, unread private messages, pending workspace invitations, shared event/project/task deadlines, and personal reminders. Shared records use existing RLS; no new permission overrides. Today through seven days ahead; documented source limits. No legacy local records.
- Account-owned category preferences apply only to this notification centre, not independent dashboard counters or calendars. Defaults enable all six categories; this is not consent to email or push.
- Personal reminder definitions support create/edit/delete, date/time, one-off/daily/weekly/fortnightly/monthly recurrence and optional end date. Monthly dates skip months without that day. Local device clock/calendar; no timezone-aware timed delivery. 200 definitions per account. Revision checks prevent stale updates/deletes.
- Applied migration 20261213020756_kypyn_9_notification_preferences_reminders.sql creates two private tables with RLS and no direct browser access. Verified-session RPC requires expected owner. Rollback-only tests passed default and saved preferences, invalid preference denial, reminder create/update, stale revision, cross-account read/delete and invalid session denial. No production reminder or preference data created.
- Previous Phase 8 regression run 49054008773 and deployment 49054008666 succeeded. New synthetic browser test covers aggregated task/message/invitation alerts, preferences, reminder creation and account switch/sign-out.
- Supabase changelog markdown was unavailable; relevant database documentation was consulted.

## Remaining
- Actual scheduled delivery, durable notification inbox, read/dismiss and snooze, timezone-aware alarms, task assignment and document-sharing change notifications, consent-based email/push and provider setup, deduplicated job processing, retention and real-account tests. No cron job or external notification service enabled. Alerts are calculated on opening/refreshing or returning to the visible page, not delivered while closed.
- Master Admin activation is deferred. No real invitation, message, reminder, email or push notification was sent.
