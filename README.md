# CloudResolve

**Cloud Incident and Issue Management System** · Sriloke Gourav

When a checkout service starts timing out, the team needs to know who owns the issue, how serious it is and what restored service. CloudResolve keeps that information in one shared incident record. People report incidents manually. The application does not monitor infrastructure or detect outages.

[Try all three roles](#reviewer-demo) | [Run locally](#run-locally) · [Architecture](#architecture) · [Test results](#verification) · [Screenshots](#screenshots) · [Demo script](docs/demo-script.md) · [CodeZero evidence](docs/code0-experience.md)

![Admin dashboard showing six synthetic incidents, a triage queue, status breakdown and recent reports](docs/screenshots/dashboard.png)

## What a team can do

1. Register, sign in and report an incident with a title, description, affected service, category and severity.
2. Admins configure category routing and can reassign work. Severity describes impact. Priority sets the deadline, from four hours for P1 to 72 hours for P4.
3. Search titles and descriptions, combine service, priority, severity, queue and status filters, or sort by creation date.
4. Track Open, Assigned, In Progress, Resolved, Closed and Reopened work. Discuss incidents, resolve with notes and confirm or reopen the fix. See [workflow rules](docs/requirements.md).
5. Open your dashboard queue. Reporters see fixes awaiting confirmation, Resolvers see active assignments by deadline and Admins see overdue or unassigned work. Select a breakdown legend entry to open a filtered list.

| Action | Who can do it |
| --- | --- |
| Create reports and edit the title, description, service and severity of their own active reports | All active accounts |
| View records, counts and search results | Reporters see their own, Resolvers also see assigned work, Admins see all active reports |
| Start work and resolve with notes | Assigned Resolver or Admin |
| Confirm a fix by closing the report, or reopen it | Original reporter or Admin |
| List active resolvers, assign and archive incidents | Admin |

The API enforces these rules. Registration creates a Reporter. **Use synthetic data only.** Read the [limitations](docs/known-limitations.md) before considering a public deployment.

## Audit and notifications

Expand an incident timeline to compare changes. Administrators can search the audit log and manage roles. The inbox shows assignments, progress and overdue escalations. Email defaults to local preview. See the [walkthrough and delivery settings](docs/activity.md).

## Reviewer demo

Use Node.js 24.14.1 or later and npm. Run these commands from the project root in PowerShell. The first run needs internet access for dependencies and MongoDB. Use the default relative `/api` client setting. No Atlas or environment file is needed.

```powershell
cd client
npm.cmd ci
npm.cmd run build
cd ../server
npm.cmd ci
npm.cmd run review
```

Open [localhost:5098](http://localhost:5098) in Chrome. Use the temporary password printed in the terminal for all three accounts. Keep it off screen while recording. Use separate browser profiles or sign out between roles. Other local CloudResolve sessions on localhost share cookie names, so use fresh profiles.

| Sign in as | Try this |
| --- | --- |
| Alex Morgan, `reporter@example.org` | Create a Payments incident in category **API** with priority **P2**. |
| Sam Rivera, `resolver@example.org` | Find the assignment, comment, move to In Progress, then resolve with notes. |
| Alex Morgan again | Review the fix and close the report. |
| Jo Lee, `admin@example.org` | Inspect Routing and search the audit log by incident ID. |

The [three-minute walkthrough](docs/demo-script.md) includes sample data. The [review launcher](server/scripts/review.js) uses a temporary loopback database, a new password on each run and email preview. Stop with Ctrl+C. Restarting starts an empty incident list. For persistent development data, follow the separate setup below.

## Run locally

Use Git, Node.js **24.14.1 or later** and npm. The tested environment was Windows with Node 24.14.1 and npm 11.11.0. Chrome is needed for browser tests only. Allow internet access for npm and the first MongoDB binary download, which was about 882 MB on Windows.

Clone the repository using its GitHub **Code** menu or extract the source archive. Open two PowerShell terminals at the project root containing `client` and `server`. On macOS or Linux use `npm` in place of `npm.cmd`.

### 1. Start the API and local MongoDB

Run the following in terminal one. The Node command creates a private environment file with a random JWT signing secret. **Run that line only on first setup.** It refuses to overwrite an existing file.

```powershell
cd server
npm.cmd ci
node -e "const fs=require('node:fs');fs.writeFileSync('.env',fs.readFileSync('.env.example','utf8').replace('JWT_SECRET=', 'JWT_SECRET='+require('node:crypto').randomBytes(48).toString('hex')),{flag:'wx'})"
npm.cmd run local
```

Wait for the server to start. [Check API health](http://127.0.0.1:5000/api/health) should return `{"data":{"status":"ok"}}`. This mode starts a single-node MongoDB replica set on a remembered loopback port and keeps data in `server/.local-db/`. It ignores `MONGODB_URI`. No separate MongoDB installation or Atlas account is required for this mode.

### 2. Start React

In terminal two, from the project root, run

```powershell
cd client
npm.cmd ci
npm.cmd run dev
```

Open [CloudResolve](http://localhost:5173). Choose **Create account**. A fresh database starts empty. See [role provisioning and session setup](docs/authentication.md) to add a Resolver and Admin. The browser test fixtures are separate from development data.

Use Ctrl+C in each terminal to stop the app. On later starts, run only `npm.cmd run local` in server and `npm.cmd run dev` in client. Keep ports 5000 and 5173 free.

### Configuration and Atlas

| Variable | Location | Purpose |
| --- | --- | --- |
| `JWT_SECRET` | server/.env | Random signing secret, at least 32 characters. Changing it invalidates existing tokens. |
| `MONGODB_URI` | server/.env | Required for `npm.cmd start` with an external database. |
| `CLIENT_ORIGIN` | server/.env | Browser origin allowed by CORS. Defaults to http://localhost:5173. |
| `PORT`, `HOST` | server/.env | API defaults to 5000 on 127.0.0.1. Update the [Vite proxy](client/vite.config.js) if the API address changes. |
| `VITE_API_URL` | client/.env, optional | Defaults to `/api`. Vite proxies it locally. Use a same-site API over HTTPS outside loopback development. |

Templates are in [server/.env.example](server/.env.example) and [client/.env.example](client/.env.example). Never put secrets in client variables or commit private environment files.

To use MongoDB Atlas instead of local storage, follow the [Atlas connection guide](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/).

1. Create an Atlas project and cluster. Configure a database identity with [collection-specific access](docs/activity.md). Allow the API machine's IP address.
2. Choose **Connect → Drivers → Node.js**. Copy the connection string privately into `MONGODB_URI` in `server/.env`. Substitute the database credentials, percent-encode reserved characters in credentials and put `cloudresolve` in the database path before the query string.
3. Stop the local API. In `server`, run `npm.cmd start`. Check health and create a synthetic incident, then refresh and confirm it persists. The local data is separate and will not migrate automatically.

Atlas configuration has not been exercised in this assessment environment.

## Architecture

```mermaid
flowchart TD
  UI["React pages · React Router · Tailwind CSS · Recharts"] -->|Axios requests| API["Node.js and Express"]
  API --> Public["Registration, login and health"]
  API --> Auth["JWT validation and member lookup"]
  Auth --> Actions["Incident permissions, validation and dashboard queries"]
  Public -->|Account operations| Models["Mongoose models"]
  Actions --> Models
  Models --> History["Audit entries and notification jobs"]
  Worker["Deadline and mail worker"] --> Models
  Worker --> Mail["Nodemailer preview or SMTP"]
  Models --> Local[("Local MongoDB")]
  Models -. "Alternative connection" .-> Atlas[("MongoDB Atlas")]
```

Vite serves the client during development. Browsers send HttpOnly session cookies. Axios includes a CSRF header on writes. Express verifies the JWT, checks the member and applies permissions. bcrypt hashes passwords. Mongoose validates data and aggregates incident counts. Lucide supplies icons and Recharts renders the distributions. See the [request walkthrough](docs/architecture.md).

```text
client/
  src/         React pages, shared API helpers, form, charts and styles
  tests/       Chrome workflow and screenshot capture
server/
  app.js       Express configuration and error handling
  server.js    Connection, index initialization and HTTP listener
  activity.js  Audit history and notification creation
  worker.js    Escalations and email delivery
  local.js     Persistent local MongoDB launcher
  routes.js    Endpoint registration
  controllers/ Authentication, incident operations and statistics
  middleware/  Session checks, request validation and JSON errors
  models/      Users, incidents, sessions and workflow schemas
  tests/       API, restart and Postman fixtures
docs/          Design decisions, evidence, screenshots and demo
```

### Stored records

- [User](server/models/User.js) stores a name, normalized unique email, bcrypt hash and timestamps. API responses exclude the hash.
- [Incident](server/models/Incident.js) uses MongoDB's full `_id` in URLs. The shorter `INC-` label is for display. It stores report details, reporter and optional assignee references, status, severity, resolution notes, timestamps and embedded events.
- Separate audit entries record the actor, time and relevant changes. The server supplies the actor. The React client sends a version with edits and archives to prevent stale writes.

### REST endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Check database connectivity |
| POST | `/api/auth/register`, `/api/auth/login` | Create a cookie session and return the profile and CSRF proof |
| GET | `/api/auth/csrf` | Obtain CSRF proof before sending writes |
| POST | `/api/auth/refresh`, `/api/auth/logout` | Rotate or revoke the current session |
| GET | `/api/auth/me`, `/api/users` | Current user and admin-only resolver directory |
| GET, PUT | `/api/categories` | Preview categories or save an admin routing rule |
| GET, POST | `/api/incidents/:id/comments` | Read or add a comment |
| GET, POST | `/api/incidents` | Search or create reports |
| GET, PATCH, DELETE | `/api/incidents/:id` | Read, change or archive a report |
| GET | `/api/admin/audit`, `/api/incidents/:id/timeline` | Search events or inspect an incident |
| GET, PATCH | `/api/notifications`, `/api/notifications/:id/read` | Read personal updates and mark them read |
| GET, PATCH | `/api/admin/users`, `/api/admin/users/:id/role` | Review accounts and change roles |
| GET | `/api/services`, `/api/notifications/unread` | Visible service names and personal unread count |
| GET | `/api/dashboard/stats` | Totals, distributions, role queue and five recent incidents |

[API examples, filters and response codes](docs/api-documentation.md) · [Postman collection](docs/CloudResolve.postman_collection.json)

## Verification

Install both dependency sets first. From the project root, run

```powershell
cd server
node check-schema.js
npm.cmd test
cd ../client
npm.cmd run build
npm.cmd run test:browser
```

For automated accessibility checks, set `$env:CHECK_A11Y='1'` in PowerShell before running the browser test. See [layout and component guidelines](docs/design-system.md).

Keep the default relative `/api` URL for the browser test build. The tests start temporary MongoDB instances. Set `UPDATE_SCREENSHOTS=1` to refresh the application PNGs in `docs/screenshots/`. The Postman collection has its own [isolated server instructions](docs/testing.md).

| Check on 17 December 2026 | Observed result |
| --- | --- |
| Schema validation and production client build | Passed |
| Vitest and Supertest, including MongoDB restart | 41 of 41 passed |
| Postman collection via Newman | 13 of 13 status assertions passed |
| Playwright Core in Chrome | Desktop and 390px mobile workflows passed |

[Detailed results, reproduced bugs and fixes](docs/testing.md) · [Known limitations and next improvements](docs/known-limitations.md)

## Screenshots

These captures use synthetic test accounts and incidents. The dashboard above and the views below were captured from the running application.

| Workflow | Screens |
| --- | --- |
| Account access | [Sign in](docs/screenshots/login.png) · [Register](docs/screenshots/registration.png) |
| Role dashboards | [Reporter](docs/screenshots/reporter.png) / [Resolver](docs/screenshots/resolver.png) / [Admin](docs/screenshots/dashboard.png) |
| Administration | [Routing](docs/screenshots/routing.png) / [Roles](docs/screenshots/users.png) / [Audit](docs/screenshots/audit.png) |
| Other views | [Tablet](docs/screenshots/tablet.png) / [Notifications](docs/screenshots/inbox.png) / [Mobile sign in](docs/screenshots/mobile-login.png) |
| Triage | [All incidents](docs/screenshots/incidents.png) · [Filtered results](docs/screenshots/filters.png) |
| Report and resolve | [Creation form](docs/screenshots/create.png) · [Incident details](docs/screenshots/details.png) · [Activity history](docs/screenshots/history.png) |
| Mobile | [Dashboard](docs/screenshots/mobile.png) · [List](docs/screenshots/mobile-list.png) · [Details](docs/screenshots/mobile-detail.png) |

![Incident details and timeline after resolution](docs/screenshots/details.png)

## AI development experience

These five activities cover the initial build. Later changes introduced cookie sessions, role permissions and automatic routing. Codex assisted with implementation, operated the CodeZero VS Code extension through OpenRouter and ran verification. The table distinguishes CodeZero's suggestions from the checks performed against the project. [Exact prompts, decisions and screenshots](docs/code0-experience.md) are recorded separately.

| CodeZero activity | Decision and verification |
| --- | --- |
| [Schema review](docs/screenshots/code0-01-response.jpg) | Tests contradicted the empty-history diagnosis. A separate duplicate creation event bug was reproduced and fixed. |
| [API review](docs/screenshots/code0-02-response.jpg) | Retained native regex escaping after checking Node support and testing literal searches. |
| [React form](docs/screenshots/code0-03-response.jpg) | Read status from form data. Chrome verified rejected blank notes and a successful resolution. |
| [Session debugging](docs/screenshots/code0-04-response.jpg) | Added one bounded retry for a 503. Chrome verified recovery and sign-out on invalid credentials. |
| [Test design](docs/screenshots/code0-05-response.jpg) | Adapted permission scenarios to the actual rules and compared MongoDB records before and after rejected changes. |

**Author** · Sriloke Gourav
