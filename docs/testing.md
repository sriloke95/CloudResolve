# Verification

## Reviewer demo, 17 December 2026

Copied the client and server source and lockfiles into a separate directory without environment files or installed dependencies. Both npm ci installs and the Vite production build passed. Started the review launcher and signed in through Chrome in three separate sessions. Using those browser sessions, API calls verified automatic API category assignment to Sam, commenting, starting work, resolving with notes, reporter closure and admin audit search. Repeated the same checks in the working copy. Chrome decoded all 32 screenshot files in the publication set. This was a local test. No external mail or hosted database was involved.

## Phase 6 regression checks, 17 December 2026

The schema check and 41 server tests passed on isolated MongoDB replicas. During one run alongside browser and Postman fixtures, a MongoDB process exited during the restart test. The full server run passed separately. Both restart checks also passed on an isolated rerun. Chrome passed the workflow suite and 22 automated accessibility checks. Run the suites sequentially if troubleshooting startup failures.

- With 52 read notifications and one older unread item, the inbox previously hid the newest updates. It now orders unread first, newest first within each group, and preserves the original read timestamp on repeat requests.
- With two simultaneous edits carrying the same If-Match version, one succeeded and the other returned 412. The stored title and the single audit change matched the winning request.
- Posting a comment used to leave Activity history stale. The browser test checks for the new timeline entry before reloading the page.
- Newman passed 13 status assertions. npm audit reported zero known vulnerabilities for both packages with and without development dependencies. A pattern scan of 67 tracked or non-ignored text files found no matching credentials. It did not inspect Git history, ignored files or image contents.

## Interface redesign, 17 December 2026

The production build and schema check passed. All 39 server tests passed. The added test checks dashboard counts, queue membership and service-name visibility for Reporter, Resolver and Admin.

In PowerShell, run the following inside client after npm ci. Chrome must be installed.

```powershell
npm.cmd run build
$env:CHECK_A11Y='1'
npm.cmd run test:browser
```

The final Chrome run exercised login, session failure recovery, the three dashboards, queue links, workspace search, status and severity breakdowns, filtering, mobile navigation and Escape, role changes, routing, commenting, resolution, closure, reopening, archiving, notifications and audit search. The test checks for horizontal overflow. The five viewport widths were 320, 390, 768, 1280 and 1440 pixels.

An initial axe-core scan identified keyboard-focusable chart content hidden from screen readers. The chart is now exposed with a descriptive label and linked text counts. The repeat scan found zero violations across 22 page states for the selected WCAG A and AA tags. This is automated evidence only. Other browsers, physical devices, assistive technology and complete WCAG conformance require additional review.

## Audit and notifications, 17 December 2026

38 server tests passed across five suites. The tests exercised transaction rollback, private notifications, account role changes, mutation rejection on the audit model, searchable history, concurrent escalation, message generation, retry limits and persistent database restart across processes. Chrome tested audit filtering, an admin role update, inbox read state and existing desktop and mobile workflows. Production client build, schema checks and 13 Newman assertions passed. No external delivery or deployment was tested.

## Workflow upgrade, 17 December 2026

30 server tests passed. Added routing, deadlines, access-controlled discussion, reassignment, lifecycle, queue and legacy assignment coverage. Schema checks, production build and 13 Newman checks passed. Chrome verified rule creation, automatic assignment, comment persistence, resolver updates and mobile closure and reopening at a 390px viewport.

The first mobile closure check found a stale status. Detail and edit views shared the same loaded record after navigation. Keying the loader by view now fetches the saved version. The rerun confirmed resolution notes, Closed and Reopened immediately after saving without a manual reload.

## Authentication upgrade, 17 December 2026

Run npm test in server. The security suite covers CSRF, cookie flags, access expiry, refresh rotation and replay, concurrent refreshes, logout, record visibility, current roles, account provisioning and throttling. Run the browser workflow from the README. The Newman collection now exercises 13 requests including CSRF, Reporter restrictions and revoked session rejection. Use the isolated fixture below. Synthetic incident data disappears with that fixture.

## Historical results, 16 December 2026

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

Start `node tests/postman-server.js` from server. This runs a separate API on port 5099 with a temporary database for 15 minutes. From the repository root run `npm exec --yes --package=newman@6 -- newman run docs/CloudResolve.postman_collection.json` or import [the collection](CloudResolve.postman_collection.json) in Postman Desktop and run in order. Keep the default loopback URL. Each run registers a synthetic user and creates a synthetic incident and verifies archive denial. Newman emitted dependency deprecation warnings and is separate from app dependencies.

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
