# Known limitations and next improvements

CloudResolve is a local assessment application for a single trusted team. The following boundaries affect how it should be demonstrated and extended.

| Current behavior | Operational consequence | Next improvement |
| --- | --- | --- |
| Anyone can register and read every incident and member name. | Use synthetic data only. A public deployment could expose team reports. | Require invitations and enforce workspace membership on every query before admitting external users. |
| A JWT lasts two hours in session storage. Sign-out removes the browser copy. | A copied token remains valid until expiry. There is no server-side revocation, password recovery, email verification or login throttling. | Add session revocation, request limits and account recovery before production use. |
| Reporting and updates are manual. Dashboard data loads on navigation or refresh. | An outage produces no record until someone reports it. Other tabs can show old information. | Add optional refresh and notifications for new assignments. |
| The list fetches all matching incidents. Service options also use the full list. | Search and large lists become expensive. | Add server pagination, a service directory and measured search indexes. |
| The embedded timeline records creation, severity, assignment, status and notes. | It omits title, description, category and service edits. Deletion removes the entire record. This is unsuitable for permanent audit retention. | Add retention rules and a separate append-only event store if required. |
| The UI displays six hexadecimal characters of the incident ID. | Display labels can collide. Use the full detail URL to identify a record. | Introduce a unique indexed human-readable reference. |
| The React client supplies If-Match for edits and deletes. Other clients can omit it. | Older API clients may overwrite changes. A stale form requires a refresh and re-entry. | Require versions for writes and provide a change comparison. |
| Local mode downloads MongoDB and saves files under server/.local-db. | First startup needs network access, disk space and a supported binary. The folder is outside version control and has no automated backup. | Verify Atlas separately and configure backups before storing important data. |

## Verification boundaries

- Verified on Windows with local MongoDB and Chrome. A 390px viewport exercises responsive CSS. Physical phones, other browser engines and a full accessibility audit remain untested.
- The Postman collection ran using Newman. A manual Postman Desktop run is pending.
- Atlas, hosting, production CORS and hosted deep-link routing have not been verified. A static host must serve the React entry point for application routes and route API requests separately.
- The demo uses synthetic data. No live monitoring, external alerts or uptime guarantees are provided.

[Return to README](../README.md) · [Test evidence](testing.md)
