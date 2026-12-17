# Authentication and access

Use the Vite proxy at http://localhost:5173 in development. Serve the UI and API from one HTTPS origin in production. Set CLIENT_ORIGIN to the exact browser origin without a trailing slash. If unset, the server uses RENDER_EXTERNAL_URL or the local Vite origin. Secure cookies always stay enabled. Use HTTPS if a browser blocks them on loopback.

## Session lifecycle

1. GET /api/auth/csrf starts a CSRF cookie and returns a proof in data. The client holds the proof in memory and sends X-CSRF-Token with every write, including login. The server rejects foreign Origin values and verifies the proof even for clients without Origin.
2. Register or log in. The response replaces the proof with data.csrf. Registration creates a Reporter. Passwords use bcrypt cost 12. The client removes the legacy sessionStorage token. Existing accounts must sign in again.
3. Access and refresh JWTs have different audiences and use HttpOnly, Secure, SameSite=Strict cookies scoped to the host. The 15-minute access JWT identifies a session and account. Each protected request checks the session, expiry, current role and account activation. Role changes take effect on the next request. Reload an open UI to reflect changed controls.
4. After a 401 on a protected route the client attempts one refresh and retries once. Refresh uses a conditional MongoDB update matching the current token hash. The replacement keeps the original seven-day deadline. Reusing a consumed signed refresh token revokes that login. Other logins remain separate. Browsers with Web Locks serialize refreshes across tabs.
5. Logout revokes the current session even if the access cookie expired. The browser receives cookie-clearing headers. If the API is unreachable, retry sign-out once it is reachable.

Login and registration share a 20-attempt limit per IP per 15 minutes in one process. A 429 includes Retry-After. Multiple instances require a shared limiter. The Vite proxy can make several clients appear to use one IP.

### Verify the Render proxy path

[Express](https://expressjs.com/en/guide/behind-proxies/) starts at the socket and reads X-Forwarded-For from right to left. The [reported Render path](https://docs.webdecoy.com/installation/render/) can include an internal socket, a Render proxy and Cloudflare before the visitor. The Blueprint sets TRUST_PROXY_HOPS to 3 as a ceiling. The first hop must be private or loopback. Later hops must be private, loopback or in the [Cloudflare ranges](https://www.cloudflare.com/ips/). Keep those ranges current. Unset or unsupported values disable trust. Keep direct access blocked, including from untrusted private services.

1. Check the service environment in Render. Existing services created manually may need the variable set there. Use a private staging instance with the same ingress for these checks.
2. Temporarily log only `req.socket.remoteAddress`, `req.ips` and `req.ip` inside limitSignIn. Compare one sign-in each from Wi-Fi and mobile data with the networks’ known public IPs. Each req.ip should be the corresponding visitor address. A shared proxy address means the path needs investigation.
3. Repeat from the first network with an extra X-Forwarded-For value of 192.0.2.99 using a request editor. The resolved IP should stay unchanged. Use the smallest verified ceiling (1, 2 or 3) that covers all routes. Remove diagnostic logging immediately.
4. On an isolated instance with fresh counters, the 21st sign-in within 15 minutes from one IP should return 429 with Retry-After. A second network should still be able to sign in.

## Provisioning a new privileged account

The operator command creates one new account. It refuses duplicate emails and does not change an existing user's privileges. No privileged credentials ship with the application.

From the server directory, use a private process environment to supply PROVISION_NAME, PROVISION_EMAIL and PROVISION_PASSWORD. Choose a unique password of at least 12 trimmed characters and at most 72 UTF-8 bytes. Avoid entering secrets in shell arguments or storing them in the repository. Remove these variables after use.

- For the persistent local development database, stop the local API first. Run `npm.cmd run provision -- --local Admin` or `npm.cmd run provision -- --local Resolver`. Restart with `npm.cmd run local`.
- For a configured external database, verify the target host and MONGODB_URI first. Run `npm.cmd run provision -- cloudresolve Resolver` with the actual database name and desired role. The name must match the configured database.
- The disposable Render demo has a separate process-local database. This command does not provision that running service.

## Rehearse without changing any accounts

Run `npm.cmd test` in server. The tests use disposable MongoDB instances and synthetic identities. Run `npm.cmd run build` then `npm.cmd run test:browser` in client for the Chrome walkthrough. The latter creates its own isolated fixture and checks Reporter, Admin and Resolver controls. It leaves documentation screenshots alone unless UPDATE_SCREENSHOTS is enabled.
