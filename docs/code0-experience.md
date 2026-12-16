# Code0 development log

## 1. Schema review (verified locally via Codex operating CodeZero in VS Code)
- Objective: check data integrity before implementing controllers.
- Prompt submitted in CodeZero: Review server/models/User.js and server/models/Incident.js against docs/requirements.md and docs/architecture.md. Check field types, User references, constraints, validation, email uniqueness, password hash exposure, history and resolve/reopen behavior. Distinguish what Mongoose enforces from what controllers must check. Give a concrete failing input, minimal fix and independent test for each issue. Do not edit files. Read only these four files.
- The first attempt failed before review because OpenRouter was disconnected. The earlier password hash JSON fix was independent of CodeZero.
- Retry with the four files pasted after this prompt: Review server/models/User.js and server/models/Incident.js against docs/requirements.md and docs/architecture.md. Check field types, User references, constraints, validation, email uniqueness, password hash exposure, history and resolve/reopen behavior. Distinguish what Mongoose enforces from what controllers must check. Give a concrete failing input, minimal fix and independent test for each issue. Do not edit files. Use only the four files pasted below. No tools. Limit to three concrete findings in 150 words.
- Follow-up: Give the final review now using only the pasted schemas. No tools or edits. In 80 words identify two validation gaps and tests.
- Focused prompt: Review Incident.history: validate: events => events?.[0]?.field === 'created'. What invalid array passes? Suggest a fix and test. No tools. Answer directly.
- Actual assistance received: CodeZero via OpenRouter (Nemotron fallback) suggested testing empty and status-first histories and guarding password hashes in controllers.
- Verification: Mongoose already rejected both histories with valid actors. Duplicate creation events passed before the fix. The suggested select(true) threw an invalid argument error. The existing JSON test confirms the hash stays out of serialized user documents.
- Decision: accepted the history test ideas and used explicit public fields in API responses. Rejected the history diagnosis and invalid query test. Subsequent API tests checked registration, login, profile and directory responses.
- Outcome: independently required exactly one initial creation event. Run node server/check-schema.js for the regression checks.
- Relevant files: server/models/User.js, server/models/Incident.js, docs/requirements.md, docs/architecture.md
- [Prompt and response](screenshots/code0-01-response.jpg)

## 2. Express API review
- Objective: check CRUD authorization and HTTP errors. Codex operated CodeZero in VS Code via OpenRouter with the approved files pasted.
- Prompt: Review these Express 5 controllers and incident CRUD routes for authorization, HTTP status codes and error handling. Give one reproducible edge case, minimal fix and test in 90 words. Only use pasted code. No tools or edits.
- Assistance: CodeZero predicted a 500 for q=test because RegExp.escape might be unavailable. It suggested manual escaping and a request test.
- Decision: accept the regression test. Keep native escaping because Node 24.14.1 exposes the function. Declared that runtime baseline in package.json.
- Verification and outcome: npm test passed against isolated MongoDB. The authenticated test query returned 200 and an empty list. Literal [503] matched one record and .* matched none. No 500 reproduced.
- Files: server/app.js, server/routes.js, server/controllers/{auth,incidents}.js, server/middleware/http.js and server/tests/api.test.js.
- [Prompt](screenshots/code0-02-prompt.jpg) and [response](screenshots/code0-02-response.jpg)

## 3. React incident form
- Objective: simplify form state and check validation during resolution. Codex operated VS Code with user authorization.
- Prompt after pasting client/src/IncidentForm.jsx: Review this React incident form for state management, input validation and loading states. Suggest one concrete improvement and a reproducible browser test in 80 words. Only use pasted source. No tools or edits.
- The first attempt returned no visible answer. Repeated the prompt in CodeZero with OpenRouter's Nemotron 3 Ultra.
- Assistance: use the submitted status instead of a separate React state variable. Test an empty resolution followed by a successful save and redirect.
- Decision: accepted the simpler implementation. No existing state drift was observed. Kept React state for busy and error feedback. A custom message handles whitespace and missing notes consistently.
- Independent verification: client/tests/browser.mjs created a synthetic Open incident in Chrome, selected Resolved, checked the inline error and unchanged edit URL, then entered notes and verified the success toast, detail URL and persistence after reload.
- Outcome: passed twice, including the final build. The API independently rejects resolution without notes.
- [Prompt](screenshots/code0-03-prompt.jpg) and [response](screenshots/code0-03-response.jpg)

## 4. Debugging session loss
- Objective: recover from a temporary profile outage without losing a session.
- Prompt: Debug this React symptom: on refresh a temporary 503 from the profile API logs out a valid session. A 401 should still sign out. Suggest a minimal safe retry pattern and a browser regression test in 70 words. No tools or edits.
- Assistance: CodeZero suggested one retry after 500 ms, signing out on 401 and testing both paths with Playwright.
- Decision: accepted and added a manual retry option after a second failure. Protected pages remain hidden during verification.
- Independent verification: Chrome initially failed the token preservation assertion. After the fix one simulated 503 recovered automatically, two consecutive failures allowed manual recovery and an invalid token cleared storage.
- Outcome: regression passed. No writes are retried.
- Files: client/src/main.jsx, client/src/shared.jsx, client/tests/browser.mjs.
- [Prompt](screenshots/code0-04-prompt.jpg) and [response](screenshots/code0-04-response.jpg)

## 5. API permission and history tests
- Objective: verify rejected updates leave incident history unchanged.
- Prompt: Suggest three Vitest/Supertest API edge cases for an incident tracker. Only reporters can assign, current assignees may edit status and resolution notes, and resolving requires notes. Include HTTP codes and MongoDB history assertions after rejected PATCH requests. Under 100 words. No tools or edits.
- Assistance: CodeZero proposed self-assignment, status changes without notes and resolution without notes, with direct history checks.
- Decision: accepted these scenarios. Rejected the suggested 403 for reporter self-assignment and 400 for starting work without notes. Our rules allow both. Failed resolutions must leave history untouched.
- Independent verification: Vitest and Supertest confirmed self-assignment succeeded and the former assignee lost edit access. Starting work succeeded. Missing, empty and blank resolution notes returned 400. Full database snapshots matched after rejected edits.
- Outcome: added regression coverage in server/tests/api.test.js for server/controllers/incidents.js. Final suite passed 15 tests.
- [Prompt](screenshots/code0-05-prompt.jpg) and [response](screenshots/code0-05-response.jpg)

Codex operated CodeZero in VS Code via OpenRouter for both activities using descriptions only.
