# Backend verification · 16 December 2026

## Phase 6 clean-install check

Installed both dependency trees from their lockfiles in a separate Windows directory without copying private configuration, installed packages, build output or database files. The first run passed schema checks, production build and Chrome but returned 401 after the restart in API15 (14/15 tests passed). The connection now waits for journal acknowledgement. The restart test also checks both collection counts before reading the incident through HTTP. Three consecutive runs of the complete server suite passed 15/15 after the change. This checks immediate local restarts, not every possible failure mode.

## Phase 5 results

Final run on Windows passed 15 Vitest tests across two files. The schema script, production build and Chrome workflow passed. Newman ran the Postman collection with 11 requests and 11 passing status assertions. Manual Postman Desktop testing and Atlas remain pending.

| ID | Scenario | Expected | Actual and fixes | Result |
|---|---|---|---|---|
| API08 | Reporter self-assignment and former assignee edit | 200 then 403 without mutation | Matched | Pass |
| API09 | Start work then resolve without valid notes | 200 then 400, unchanged database on rejection | Matched | Pass |
| API10 | Mixed forbidden changes and forged history | 403 and 400 without partial writes | Matched | Pass |
| API11 | Stale edit and delete | 412, current edit accepted | Stale edit initially returned 200. Added If-Match and verified both operations | Pass |
| API12 | Malformed, oversized and unsupported JSON | 400, 413, 415 | Fixed encoding error handling and verified all codes | Pass |
| API13 | Invalid and repeated filters | 400 | Matched | Pass |
| API14 | Simultaneous duplicate registrations | One 201, one 409, one user | Matched | Pass |
| API15 | Restart temporary MongoDB with same files | Health 503 during disconnect, identical incident on reconnect | Matched | Pass |
| UI08 | Profile outage | Preserve session on 503, clear on 401 | Initially lost session. Automatic and manual recovery passed after fix | Pass |
| UI09 | Stale form | Preserve newer status | Warning appeared and reload showed In Progress | Pass |

Start `node tests/postman-server.js` from server. This runs a separate API on port 5099 with a temporary database for 15 minutes. From the repository root run `npm exec --yes --package=newman@6 -- newman run docs/CloudResolve.postman_collection.json` or import [the collection](CloudResolve.postman_collection.json) in Postman Desktop and run in order. Keep the default loopback URL. Each run registers a synthetic user and creates and deletes a synthetic incident. Newman emitted dependency deprecation warnings and is separate from app dependencies.

## Phase 4 browser checks

Run npm run build then npm run test:browser in client after installing both packages. Requires Chrome. Playwright Core serves the compiled UI with the Express API and temporary MongoDB. Synthetic data only. Both Chrome runs passed on Windows. The second run followed a split of the chart bundle to reduce initial loading.

| ID | Feature and scenario | Expected | Actual | Result |
|---|---|---|---|---|
| UI01 | Protected route, registration, logout, login, invalid session | Redirect, empty dashboard and sign-in recovery | Matched | Pass |
| UI02 | Create with assignment and refresh | Detail title persists | Matched | Pass |
| UI03 | Resolve without notes then with notes | Inline error then save, redirect and persistent notes | Matched | Pass |
| UI04 | Search, severity and clear filters | One matching row then unfiltered data | Matched | Pass |
| UI05 | Mobile delete cancellation and confirmation | Dialog can reopen, record removed after confirmation | Five records remain | Pass |
| UI06 | Desktop 1440px and mobile 390px | No horizontal page overflow at capture points | Matched | Pass |
| UI07 | Unknown signed-in URL | 404 page | Matched | Pass |

Chrome viewport emulation does not cover physical devices or other browser engines.

Run npm test and node check-schema.js from server. Vitest and Supertest exercise Express against a temporary MongoDB instance created by the suite. The suite ignores the development URI. Seven tests passed and the separate schema script passed.

| ID | Feature and scenario | Expected | Actual | Result |
|---|---|---|---|---|
| API01 | Register, normalize duplicate, reject short password | 201, 409, 400 and bcrypt match | All matched | Pass |
| API02 | Login, profile, user list and wrong password | Public fields only, wrong password 401 | Matched | Pass |
| API03 | Missing, malformed and expired JWT | 401 each | 401 each | Pass |
| API04 | Health, bad ID, missing record | 200, 400, 404 | 200, 400, 404 | Pass |
| API05 | Blank title, invalid severity, forged reporter, missing user and object input | 400 each | 400 each | Pass |
| API06 | Create, assign, restrict edits, reject invalid status and missing notes, resolve, reread, reopen, delete | 403 for forbidden writes, 400 invalid values, correct actor/history and timestamps, 204 then 404 | Matched | Pass |
| API07 | Literal search, filters, date sort and dashboard | Two incidents, one critical, one in progress, newest first in recent | Matched | Pass |

Independent checks found duplicate creation events and JSON hash exposure. History validation and user JSON serialization now prevent both. Sandbox loopback timed out. Running the local server directly on Windows returned HTTP 200 at /api/health. Atlas, Postman, restart persistence and browser checks remain pending.
