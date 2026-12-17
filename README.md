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

## Quick start

### Reviewer demo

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

The local reviewer demo starts with no incidents. Stop it with Ctrl+C. [Follow the three-role walkthrough](docs/project-guide.md#reviewer-demo).

## Architecture

React and Vite serve the interface. Express handles access rules and writes incidents to a MongoDB replica set. See the [system diagram](docs/project-guide.md#architecture) and [request walkthrough](docs/architecture.md).

## Project documentation

- [Persistent setup and configuration](docs/project-guide.md#run-locally) · [Render proxy checks](docs/authentication.md#verify-the-render-proxy-path)
- [Permissions](docs/requirements.md) · [API](docs/api-documentation.md) · [Limitations](docs/known-limitations.md)
- [Verification commands](docs/project-guide.md#verification) · [Testing report](docs/testing.md) · [Screenshots](docs/project-guide.md#screenshots)
- [Demo script](docs/demo-script.md) · [Code0 development log](docs/code0-experience.md)

Codex assisted with implementation, operated CodeZero in VS Code through OpenRouter and ran verification.

**Author** · Sriloke Gourav
