# Audit history and delivery

## Walkthrough

1. Follow the [role setup](authentication.md) and [incident walkthrough](requirements.md) with synthetic accounts in separate browser profiles. The Users page lets an admin change another account's role. A role change signs that account out. Reassign active incidents before removing a Resolver role.
2. Route an incident to a resolver. In that account open Notifications and mark the assignment read. Open the incident and start work. Check the reporter's inbox. The unread count refreshes on navigation and every 30 seconds. The inbox has a Refresh button.
3. In the incident expand a status field to inspect its previous and new values. As admin, search Audit log by the displayed incident code or the full ID. Filter by Updated, person or UTC date. Archive the report and repeat the audit search. Archive removes normal access but retains the log.
4. To rehearse escalation, set a future deadline a few minutes away on an active incident. Leave the API running past that time. The worker checks at startup and once per minute when idle. Refresh the admin inbox and look for Overdue and escalated. The timeline also shows the system event.

## Storage and access

Run npm ci in server after updating. The local launcher uses a one-member MongoDB replica set and remembers the loopback port in server/.local-db/cloudresolve-port. Preserve the entire directory across runs. Stop the old process and back up existing data before switching from standalone storage. Only disposable data was used for upgrade verification. An external database must support multi-document transactions.

Incident writes, audit events, notifications and delivery jobs commit together. An audit insert failure aborts the write. The actor comes from the authenticated account. System escalations have no user actor. A failed login identifies a known target account when available, without recording submitted credentials. The operator CLI logs provisioning as a system action. Incident field history includes previous text, so never enter secrets in report descriptions or notes.

The API exposes read-only audit routes. The Mongoose model rejects updates, replacement, deletion and bulk mutations. For production, pre-create collections and indexes with a migration identity. Give the runtime database identity only find and insert access on auditlogs and grant separate necessary privileges on the other collections. A database-wide readWrite grant or direct database administrator access can bypass application protections. Local development does not enforce database credentials. Older incidents retain their embedded history. The searchable log starts with events written by this version.

## Email and scheduling

MAIL_MODE=preview is the default. Nodemailer creates an in-memory message and discards it after generation. The database marks its job previewed. Previewed jobs never go to SMTP. Use the isolated test command `npm.cmd test -- tests/activity.test.js` in server to verify rendering and simulated provider failures.

For a separately approved delivery environment set MAIL_MODE=smtp, SMTP_HOST, SMTP_USER, SMTP_PASSWORD and MAIL_FROM in private server settings. Use an authorized sender, implicit TLS on port 465 and verified test recipients. Registration does not verify email ownership. Keep the public demo in preview mode. Review pending jobs before enabling delivery. No live provider was used during development.

The worker handles at most 100 escalations and 30 delivery attempts per cycle. It rechecks record visibility and account status before sending. The message contains a short reference, event summary, status and priority. It excludes descriptions, comments and resolution notes. The incident marker prevents duplicate escalations for the same deadline. Reopening or changing the deadline resets eligibility. Configure at least one active admin for escalation.

Delivery claims expire after two minutes. Failed sends use delays of 1, 2, 4 and 8 minutes before a final attempt. A provider may accept a message just before a crash, so SMTP delivery can repeat despite a stable message ID. Inspect notificationjobs for failed, cancelled, previewed or sent outcomes. A sleeping or stopped API cannot run the worker. A persistent database and always-on scheduler are needed for timely production escalation.
