# CloudResolve API under /api

GET /incidents/:id returns a quoted version ETag. React sends it in If-Match on PATCH and DELETE. Stale versions return 412. Refresh and review changes before retrying. Clients omitting the header skip this check. Concurrent saves can return 409. Unsupported JSON encodings return 415 and oversized payloads return 413.

Run from server with Node 24.14.1 or later. Install with npm ci. For a fresh checkout copy .env.example to .env and generate a private random JWT_SECRET of at least 32 characters. Use npm run local for persistent MongoDB in server/.local-db on loopback. This ignores MONGODB_URI and downloads MongoDB on first use. Stop with Ctrl+C. For an external database set MONGODB_URI privately and use npm start instead. Never commit .env.

Base URL http://127.0.0.1:5000/api. Send Content-Type application/json and Authorization: Bearer <token>. Sessions expire in two hours. Logout discards the client token. Registration requires a nonblank name, email and password with at least eight trimmed characters and at most 72 UTF-8 bytes.

Example incident request body

```json
{"title":"Checkout timeout","description":"Synthetic example","service":"Billing","category":"API","severity":"High"}
```

Use an ID from GET /users for assignedTo or null to clear. Resolution requires nonblank resolutionNotes. Search is literal and case-insensitive. Dashboard data contains total, status and severity count objects and up to five recent incidents.
JSON success envelope {data}, failure {error}. POST returns 201 for creation, DELETE returns 204 without a body, other successes return 200. Invalid input or ID 400, bad or expired credentials 401, forbidden 403, missing 404, duplicate or concurrent update 409, unexpected failure 500.

- GET /health checks database availability (503 offline).
- POST /auth/register accepts name, email and password. POST /auth/login accepts email and password. Both return user and token.
- Send Authorization Bearer token for remaining routes.
- GET /auth/me returns current user. GET /users lists IDs and names.
- GET /incidents accepts q, severity, status, service and sort (oldest or newest).
- POST /incidents accepts title, description, service, category, severity and optional assignedTo.
- GET, PATCH and DELETE /incidents/:id read, change or remove one incident. PATCH also supports status and resolutionNotes. See requirements for permissions.
- GET /dashboard/stats returns totals by status and severity plus recent incidents.
