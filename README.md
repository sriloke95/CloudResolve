# CloudResolve

A MERN app for reporting cloud incidents, assigning work and confirming fixes. Teams report incidents manually.

**[Open the live demo on Render](https://cloudresolve.onrender.com)**

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@example.org` | `CloudDemo24!` |
| Resolver | `resolver@example.org` | `CloudDemo24!` |
| Reporter | `reporter@example.org` | `CloudDemo24!` |

These accounts are shared. **Use synthetic data only.** The demo resets on restart with three sample incidents and an API routing rule. Role changes are disabled.

**Walkthrough video** · [Placeholder — add video URL]

![Admin dashboard with incident counts, triage queue and status breakdown](docs/screenshots/dashboard.png)

## Features

- Report an incident and route it to a Resolver by category.
- Filter queues by severity, priority, service or status and track deadlines.
- Discuss a report, record the fix, then close or reopen it.
- Review role-specific dashboards, notifications and audit history.

## Technologies

| Layer | Tools |
| --- | --- |
| Frontend | React 19, Vite 8, React Router, Tailwind CSS 4, Axios and Recharts |
| Backend | Node.js, Express 5, JWT sessions, bcrypt and Nodemailer |
| Storage | MongoDB replica set and Mongoose 9 |
| Testing and CI | Vitest, Supertest, Playwright Core, Postman, Newman and GitHub Actions |

## Architecture

React sends requests to Express through Axios. For protected routes, Express verifies the session cookie, loads the member and checks permissions. Writes also require a CSRF token. Mongoose validates records, and a background worker handles overdue incidents and email delivery.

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

See [how a resolution request works](docs/architecture.md) for the permission checks and database updates.

## Local setup and run instructions

Install Git, Node.js **24.14.1 or later** and npm. The first run downloads dependencies and MongoDB. Both options below work without Atlas or a separate MongoDB installation.

```powershell
git clone https://github.com/sriloke95/CloudResolve.git
cd CloudResolve
npm.cmd ci --prefix client
npm.cmd ci --prefix server
```

Choose one mode. Commands use PowerShell from the repository root. On macOS or Linux, use `npm` in place of `npm.cmd`.

### Reviewer demo

```powershell
npm.cmd run build --prefix client
npm.cmd run review --prefix server
```

Open [localhost:5098](http://localhost:5098). Use the three emails above with the **temporary password printed in the terminal**. This local demo starts with no incidents and resets on restart. [Try the three-role walkthrough](docs/project-guide.md#reviewer-demo).

### Persistent development

In the first terminal, create `server/.env` once and start the API. The Node command generates a random signing secret and refuses to overwrite an existing file.

```powershell
cd server
node -e "const fs=require('node:fs');fs.writeFileSync('.env',fs.readFileSync('.env.example','utf8').replace('JWT_SECRET=', 'JWT_SECRET='+require('node:crypto').randomBytes(48).toString('hex')),{flag:'wx'})"
npm.cmd run local
```

Once [API health](http://127.0.0.1:5000/api/health) returns `{"data":{"status":"ok"}}`, open a second terminal at the repository root.

```powershell
cd client
npm.cmd run dev
```

Open [localhost:5173](http://localhost:5173) and choose **Create account**. New accounts start as Reporters. See [role provisioning](docs/authentication.md) to add a Resolver or Admin.

Press Ctrl+C in each terminal to stop. Data stays in `server/.local-db/`. To restart, run only `npm.cmd run local` in `server` and `npm.cmd run dev` in `client`.

## AI development experience

Codex assisted with implementation, operated the CodeZero extension in VS Code through OpenRouter and ran verification. These five Code0 tasks cover the initial build. Cookie sessions, role permissions and automatic routing came later.

| Code0 task | Decision and verification |
| --- | --- |
| [Schema review](docs/screenshots/code0-01-response.jpg) | Tests contradicted the empty-history diagnosis. A separate duplicate creation event bug was reproduced and fixed. |
| [API review](docs/screenshots/code0-02-response.jpg) | Retained native regex escaping after checking Node support and testing literal searches. |
| [React form](docs/screenshots/code0-03-response.jpg) | Read status from form data. Chrome verified rejected blank notes and a successful resolution. |
| [Session debugging](docs/screenshots/code0-04-response.jpg) | Added one bounded retry for a 503. Chrome verified recovery and sign-out on invalid credentials. |
| [Test design](docs/screenshots/code0-05-response.jpg) | Adapted permission scenarios to the actual rules and compared MongoDB records before and after rejected changes. |

See the [Code0 development log](docs/code0-experience.md) for the original prompts, responses, screenshots and verification notes.

## Project documentation

- [Persistent setup and configuration](docs/project-guide.md#run-locally) · [Render proxy checks](docs/authentication.md#verify-the-render-proxy-path)
- [Permissions](docs/requirements.md) · [API](docs/api-documentation.md) · [Limitations](docs/known-limitations.md)
- [Verification commands](docs/project-guide.md#verification) · [Testing report](docs/testing.md) · [Screenshots](docs/project-guide.md#screenshots)
- [Demo script](docs/demo-script.md)

**Author** · Sriloke Gourav
