# Known limitations and next improvements

CloudResolve is a local assessment application for a single trusted team. The following boundaries affect how it should be demonstrated and extended.

| Current behavior | Operational consequence | Next improvement |
| --- | --- | --- |
| Registration is open and creates Reporter accounts. | There is no invitation flow, email verification or password recovery. | Add verified enrollment and recovery before broader use. |
| Limits are per IP and process. Refresh replay closes the session. | Shared networks can hit limits. Network retries of a consumed refresh token can require another login. | Configure trusted proxies and shared limits for multi-instance deployments. |
| Reports are manual. Category routing runs at creation and on category changes. Dashboard data loads on navigation or refresh. | An outage produces no record until someone reports it. Other tabs can show old information. | Consider live updates for open records. |
| The list fetches all matching incidents. The service filter requests only distinct visible names. | Search and large lists become expensive. | Add server pagination and measured search indexes. |
| Audit writes are append-only through the app. | Privileged database users can bypass Mongoose. | Restrict the runtime identity to find and insert on auditlogs. |
| Email uses local preview by default. The worker shares the API process. | Sleeping services delay escalation. Real SMTP delivery is unverified. | Use persistent storage, verified recipients and an always-on worker. |
| The UI displays six hexadecimal characters of the incident ID. | Display labels can collide. Use the full detail URL to identify a record. | Introduce a unique indexed human-readable reference. |
| The React client supplies If-Match for edits and archives. Other clients can omit it. | Older API clients may overwrite changes. A stale form requires a refresh and re-entry. | Require versions for writes and provide a change comparison. |
| Local mode downloads MongoDB and saves files under server/.local-db. | First startup needs network access, disk space and a supported binary. The folder is outside version control and has no automated backup. | Verify Atlas separately and configure backups before storing important data. |

## Verification boundaries

- Verified on Windows with local MongoDB and Chrome. Automated browser checks use viewport widths from 320 to 1440 pixels. Physical phones, other browser engines and a full accessibility audit remain untested.
- The Postman collection ran using Newman. A manual Postman Desktop run is pending.
- Atlas, hosting, production CORS and hosted deep-link routing have not been verified. A static host must serve the React entry point for application routes and route API requests separately.
- The demo uses synthetic data. No live monitoring, external alerts or uptime guarantees are provided.

[Return to README](../README.md) · [Test evidence](testing.md)
