# CloudResolve API under /api

GET /incidents/:id returns a quoted version ETag. React sends it in If-Match on PATCH and DELETE. Stale versions return 412. Refresh and review changes before retrying. Clients omitting the header skip this check. Concurrent saves can return 409. Unsupported JSON encodings return 415 and oversized payloads return 413.

Run from server with Node 24.14.1 or later. Install with npm ci. For a fresh checkout copy .env.example to .env and generate a private random JWT_SECRET of at least 32 characters. Use npm run local for persistent MongoDB in server/.local-db on loopback. This ignores MONGODB_URI and downloads MongoDB on first use. Stop with Ctrl+C. For an external database set MONGODB_URI privately and use npm start instead. Never commit .env.

Base URL http://127.0.0.1:5000/api. Keep the cookie jar and include X-CSRF-Token on all writes. Send JSON bodies as application/json. See [session setup](authentication.md). Registration requires a nonblank name, email and password with at least eight trimmed characters and at most 72 UTF-8 bytes.

Example incident request body

```json
{"title":"Checkout timeout","description":"Synthetic example","service":"Billing","category":"API","severity":"High"}
```

Admins may use an ID from GET /users for assignedTo or null to clear. Resolution requires nonblank resolutionNotes. Search is literal and case-insensitive. Dashboard data contains total, status and severity count objects and up to five recent incidents.
JSON success envelope {data}, failure {error}. POST returns 201 for creation, DELETE returns 204 without a body, other successes return 200. Invalid input or ID 400, bad or expired credentials 401, forbidden 403, missing 404, duplicate or concurrent update 409, unexpected failure 500.

- GET /health checks database availability (503 offline).
- POST /auth/register accepts name, email and password. POST /auth/login accepts email and password. Both return a user and fresh CSRF proof, and set cookies.
- GET /auth/csrf issues a proof for the cookie jar. POST /auth/refresh rotates, POST /auth/logout revokes. Both return 204 on success.
- GET /auth/me returns current user. GET /users lists active resolver IDs and names for admins.
- GET /incidents accepts q, priority, queue (focus, overdue or unassigned), severity, status, service and sort (oldest or newest).
- POST /incidents accepts title, description, service, category, severity and optional priority. Only admins can supply assignedTo or dueAt. Omit assignedTo for automatic routing or send null as an admin to leave it unassigned. An explicit dueAt must be a future UTC ISO timestamp including milliseconds.
- GET, PATCH and DELETE /incidents/:id read, change or archive one incident. PATCH also supports status and resolutionNotes. See the README for current permissions.
- GET /dashboard/stats returns totals by status and severity, five recent incidents, up to four attention records and attentionCount. GET /incidents?queue=focus returns the corresponding full role-scoped queue.
- GET /services lists distinct services on records visible to the current account.

- GET /categories lists names, departments and active resolver names for previews. Admins also receive resolver IDs.
- PUT /categories is admin-only. Send name, department and assignedTo (active Resolver ID or null). The normalized name identifies the rule.
- GET /incidents/:id/comments lists the visible discussion in chronological order. POST accepts only body and returns 201.
- PATCH /incidents/:id validates [workflow transitions](requirements.md). Save assignment separately from status changes. Only admins can change category, priority, dueAt or assignedTo after creation.

## Activity APIs

- GET /incidents/:id/timeline uses incident visibility and returns newest events first.
- GET /admin/audit accepts q, action, from, to and page. Dates use YYYY-MM-DD in UTC inclusive. Pages contain up to 30 rows with a more flag.
- GET /admin/users lists accounts. PATCH /admin/users/:id/role accepts only role. Admin access is required. Self changes are forbidden. Removing the Resolver role while active incidents remain returns 409.
- GET /notifications returns up to 50 personal updates, unread first. GET /notifications/unread returns the unread count. PATCH /notifications/:id/read marks a personal notification read and returns 204.

See [delivery and access rules](activity.md).
