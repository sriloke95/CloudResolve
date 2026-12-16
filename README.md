# CloudResolve

**Cloud Incident and Issue Management System** · Sriloke Gourav

When a checkout service starts timing out, the team needs to know who owns the issue, how serious it is and what restored service. CloudResolve keeps that information in one shared incident record. People report incidents manually. The application does not monitor infrastructure or detect outages.

[Run locally](#run-locally) · [Architecture](#architecture) · [Test results](#verification) · [Screenshots](#screenshots) · [Demo script](docs/demo-script.md) · [CodeZero evidence](docs/code0-experience.md)

![Dashboard showing six synthetic incidents, severity and status charts, and the five most recent reports](docs/screenshots/dashboard.png)

## What a team can do

1. Register, sign in and report an incident with a title, description, affected service, category and severity.
2. Assign a registered team member. Prioritize **Critical**, **High**, **Medium** and **Low** reports.
3. Search titles and descriptions, combine service, severity and status filters, or sort by creation date.
4. Move work from **Open** to **In Progress** to **Resolved**. Resolution requires notes. Reopening clears the resolution timestamp.
5. Inspect the activity timeline and dashboard. Counts and charts come from stored incidents. Select a chart legend entry to open a filtered list.

| Action | Who can do it |
| --- | --- |
| View incidents and statistics, list team member names, create reports | Every signed-in member |
| Edit incident details, assign or unassign, change severity, delete with confirmation | Reporter |
| Update status or resolution notes | Reporter or current assignee |

The API enforces these rules. Open registration grants access to this single shared workspace. **Use synthetic data only.** Read the [limitations](docs/known-limitations.md) before considering a public deployment.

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

Wait for the server to start. [Check API health](http://127.0.0.1:5000/api/health) should return `{"data":{"status":"ok"}}`. This mode starts a local MongoDB process on a temporary port and keeps data in `server/.local-db/`. It ignores `MONGODB_URI`. No separate MongoDB installation or Atlas account is required for this mode.

### 2. Start React

In terminal two, from the project root, run

```powershell
cd client
npm.cmd ci
npm.cmd run dev
```

Open [CloudResolve](http://localhost:5173). Choose **Create account**. A fresh database starts empty. Register a second synthetic user if you want to demonstrate assignment to someone else. The browser test fixtures are separate from development data.

Use Ctrl+C in each terminal to stop the app. On later starts, run only `npm.cmd run local` in server and `npm.cmd run dev` in client. Keep ports 5000 and 5173 free.

### Configuration and Atlas

| Variable | Location | Purpose |
| --- | --- | --- |
| `JWT_SECRET` | server/.env | Random signing secret, at least 32 characters. Changing it invalidates existing tokens. |
| `MONGODB_URI` | server/.env | Required for `npm.cmd start` with an external database. |
| `CLIENT_ORIGIN` | server/.env | Browser origin allowed by CORS. Defaults to http://localhost:5173. |
| `PORT`, `HOST` | server/.env | API defaults to 5000 on 127.0.0.1. Update the [Vite proxy](client/vite.config.js) if the API address changes. |
| `VITE_API_URL` | client/.env, optional | Defaults to `/api`. Vite proxies it locally. For a separately hosted API, use its public base URL including `/api` before building. |

Templates are in [server/.env.example](server/.env.example) and [client/.env.example](client/.env.example). Never put secrets in client variables or commit private environment files.

To use MongoDB Atlas instead of local storage, follow the [Atlas connection guide](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/).

1. Create an Atlas project and cluster. Create a database user with read/write access to the `cloudresolve` database. Allow the API machine's IP address.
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
  Models --> Local[("Local MongoDB")]
  Models -. "Alternative connection" .-> Atlas[("MongoDB Atlas")]
```

Vite serves the client during development. Axios sends the session token with protected requests. Express verifies the JWT, checks the member and applies permissions. bcrypt hashes passwords. Mongoose validates data and aggregates incident counts. Lucide supplies icons and Recharts renders the distributions. See the [request walkthrough](docs/architecture.md).

```text
client/
  src/         React pages, shared API helpers, form, charts and styles
  tests/       Chrome workflow and screenshot capture
server/
  app.js       Express configuration and error handling
  server.js    Connection, index initialization and HTTP listener
  local.js     Persistent local MongoDB launcher
  routes.js    Endpoint registration
  controllers/ Authentication, incident operations and statistics
  middleware/  Session checks, request validation and JSON errors
  models/      User and Incident schemas
  tests/       API, restart and Postman fixtures
docs/          Design decisions, evidence, screenshots and demo
```

### Stored records

- [User](server/models/User.js) stores a name, normalized unique email, bcrypt hash and timestamps. API responses exclude the hash.
- [Incident](server/models/Incident.js) uses MongoDB's full `_id` in URLs. The shorter `INC-` label is for display. It stores report details, reporter and optional assignee references, status, severity, resolution notes, timestamps and embedded events.
- Activity entries record the actor, time and relevant changes. The server supplies the actor. The React client sends a version with edits and deletes to prevent stale writes.

### REST endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Check database connectivity |
| POST | `/api/auth/register`, `/api/auth/login` | Return a user and two-hour bearer token |
| GET | `/api/auth/me`, `/api/users` | Current user and member directory |
| GET, POST | `/api/incidents` | Search or create reports |
| GET, PATCH, DELETE | `/api/incidents/:id` | Read, change or remove a report |
| GET | `/api/dashboard/stats` | Totals, distributions and five recent incidents |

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

Keep the default relative `/api` URL for the browser test build. The tests start temporary MongoDB instances. The Chrome run refreshes the application PNGs in `docs/screenshots/`. The Postman collection has its own [isolated server instructions](docs/testing.md).

| Check on 16 December 2026 | Observed result |
| --- | --- |
| Schema validation and production client build | Passed |
| Vitest and Supertest, including MongoDB restart | 15 of 15 passed |
| Postman collection via Newman | 11 of 11 status assertions passed |
| Playwright Core in Chrome | Desktop and 390px mobile workflows passed |

[Detailed results, reproduced bugs and fixes](docs/testing.md) · [Known limitations and next improvements](docs/known-limitations.md)

## Screenshots

These captures use synthetic test accounts and incidents. The dashboard above and the views below were captured from the running application.

| Workflow | Screens |
| --- | --- |
| Account access | [Sign in](docs/screenshots/login.png) · [Register](docs/screenshots/registration.png) |
| Triage | [All incidents](docs/screenshots/incidents.png) · [Filtered results](docs/screenshots/filters.png) |
| Report and resolve | [Creation form](docs/screenshots/create.png) · [Incident details](docs/screenshots/details.png) · [Activity history](docs/screenshots/history.png) |
| Mobile | [Dashboard](docs/screenshots/mobile.png) · [List](docs/screenshots/mobile-list.png) · [Details](docs/screenshots/mobile-detail.png) |

![Incident details and timeline after resolution](docs/screenshots/details.png)

## AI development experience

Codex assisted with implementation, operated the CodeZero VS Code extension through OpenRouter and ran verification. The table distinguishes CodeZero's suggestions from the checks performed against the project. [Exact prompts, decisions and screenshots](docs/code0-experience.md) are recorded separately.

| CodeZero activity | Decision and verification |
| --- | --- |
| [Schema review](docs/screenshots/code0-01-response.jpg) | Tests contradicted the empty-history diagnosis. A separate duplicate creation event bug was reproduced and fixed. |
| [API review](docs/screenshots/code0-02-response.jpg) | Retained native regex escaping after checking Node support and testing literal searches. |
| [React form](docs/screenshots/code0-03-response.jpg) | Read status from form data. Chrome verified rejected blank notes and a successful resolution. |
| [Session debugging](docs/screenshots/code0-04-response.jpg) | Added one bounded retry for a 503. Chrome verified recovery and sign-out on invalid credentials. |
| [Test design](docs/screenshots/code0-05-response.jpg) | Adapted permission scenarios to the actual rules and compared MongoDB records before and after rejected changes. |

**Author** · Sriloke Gourav
