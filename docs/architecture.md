# How CloudResolve handles an incident

[System diagram](../README.md#architecture) · [Access rules](requirements.md) · [API contract](api-documentation.md)

## A resolution request

Suppose Sam opens an incident assigned to them, sets it to Resolved and adds notes. A second person may be editing the same report. The API needs to check both identity and the version Sam saw.

```mermaid
sequenceDiagram
    actor Sam as Assignee
    participant UI as React form
    participant API as Express API
    participant DB as MongoDB
    Sam->>UI: Choose Resolved and enter notes
    UI->>API: PATCH incident with bearer token and If-Match
    API->>API: Verify token and validate incident ID
    API->>DB: Read current member and incident
    DB-->>API: Member, reporter, assignee and version
    alt User lacks permission
        API-->>UI: 403 Forbidden
    else Form version is stale
        API-->>UI: 412 Refresh required
    else Authorized and current
        API->>API: Validate notes and prepare history
        API->>DB: Save incident and events with version check
        alt Concurrent save
            API-->>UI: 409 Conflict
        else Saved
            DB-->>API: Acknowledge journaled write
            API-->>UI: 200 Updated incident
            UI-->>Sam: Show confirmation and timeline
        end
    end
```

Blank notes stop submission in [IncidentForm.jsx](../client/src/IncidentForm.jsx). Direct API clients must also pass the [Incident model](../server/models/Incident.js) validation. A rejected save leaves the original document and its history unchanged.

## Where the decisions live

| Component | Responsibility |
| --- | --- |
| [React app](../client/src/main.jsx) | Routes, signed-in user, session restoration, navigation and notifications. A 503 on profile restoration gets one retry after 500 ms. |
| [Shared client](../client/src/shared.jsx) | Axios sends bearer tokens, unwraps response data and signals expiration on 401. The loading component ignores responses for views that have been replaced. |
| [Express routes](../server/routes.js) | Registration and login are public. Authentication runs before incident, dashboard and directory handlers. Health is registered in [app.js](../server/app.js). |
| [Middleware](../server/middleware/http.js) | Verify JWT signature and member existence, validate identifiers, restrict request fields and convert exceptions to JSON errors. |
| [Auth controller](../server/controllers/auth.js) | Hash passwords with bcrypt, compare credentials and issue tokens. Login explicitly selects the normally hidden hash. |
| [Incident controller](../server/controllers/incidents.js) | Check edit and delete rights, verify assignee references, append tracked changes and aggregate dashboard counts. |
| [Database connection](../server/database.js) | Use Mongoose with majority write concern and journal acknowledgement. [Startup](../server/server.js) waits for indexes before listening. |

## Data relationships

```mermaid
erDiagram
    USER ||--o{ INCIDENT : reports
    USER o|--o{ INCIDENT : handles
    INCIDENT ||--|{ EVENT : embeds
    USER ||--o{ EVENT : performs
```

Only users and incidents are top-level collections. Events live inside their incident. This keeps a status change and its explanation in a single document write. Each timeline starts with one creation event. The reporter is immutable and assignment is optional. An ObjectId reference alone cannot prove that the assigned member exists, so the controller looks up that member.

The dashboard groups incidents by status and severity, then fills zero-count categories from the schema enums. A separate query reads the five newest incidents. A concurrent write can briefly make these two reads differ. The UI refreshes them on the next dashboard load.

## Runtime modes

Local development runs Vite on port 5173, Express on 5000 and a MongoDB process on a dynamically allocated loopback port. External mode reads a private database URI instead. These modes do not synchronize data. Tests use separate temporary databases. See the [verification guide](testing.md) and [trade-offs](known-limitations.md).
