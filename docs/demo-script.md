# CloudResolve · 2 minutes 40 seconds

## Set up before recording

Use an isolated local demo workspace containing synthetic data only. Follow the [startup guide](../README.md#run-locally). Create **Sam Rivera** and **Alex Morgan** with separate example.org email addresses and private demo passwords. Sign out. Have Alex's sign-in ready. Never show passwords, browser storage, environment files or tokens.

Open the [session debugging screenshot](screenshots/code0-04-response.jpg), [test design screenshot](screenshots/code0-05-response.jpg) and [test report](testing.md) in separate tabs. Rehearse once. If recording the terminal, show only the latest test summary. The screenshots in the README came from a separate temporary database, so the live counts may differ.

| Time | On screen | Suggested narration |
| --- | --- | --- |
| 0:00–0:16 | Sign-in screen and project name | “I'm Sriloke Gourav. When checkout requests start timing out, a team needs an owner and a record of what happened. CloudResolve lets people report and track incidents manually, from the first report through resolution.” |
| 0:16–0:33 | Sign in as Alex. Point to the dashboard. | “The interface uses React and Tailwind. Axios connects it to an Express API running on Node. MongoDB stores users and incidents. The server checks passwords with bcrypt and verifies a signed token on protected requests.” |
| 0:33–1:00 | Choose **New incident**. Enter the sample below. Assign Sam and submit. | “This is synthetic test data. I'll report a checkout timeout affecting Payments, mark it High and assign Sam. The server identifies me as the reporter. It records the time and creates the first activity entry.” |
| 1:00–1:21 | Choose **Edit incident**, select **In Progress**, save. Show the timeline. | “The reporter can reassign or delete the incident. The current assignee can update progress and resolution notes. Those rules are checked on the server. Each change in this timeline shows who made it and when.” |
| 1:21–1:45 | Edit again. Select **Resolved** with empty notes. Save, then add the sample notes and save again. Refresh. | “The form stops me from resolving this without an explanation. The API enforces the same rule. Now I can record what restored service. After a refresh, the resolution, timestamp and activity history are still here.” |
| 1:45–2:03 | Return to Dashboard. Select **Resolved** in the chart legend, search for checkout, then clear filters. | “These totals come from MongoDB. The chart legend takes me directly to the resolved reports. I can combine a status filter with a search across titles and descriptions to find the incident again.” |
| 2:03–2:27 | Show the two CodeZero screenshots, then test results. | “I used Codex to implement the app and operate CodeZero in VS Code. CodeZero suggested retrying a temporary profile failure. The browser test verifies recovery and sign-out for invalid sessions. I also checked its API test ideas against the requirements. Starting work is allowed without notes. Resolving requires them.” |
| 2:27–2:40 | Return to the incident and finish on the README. | “The API suite also checks that rejected edits leave the database unchanged. CloudResolve gives a small team a shared record of ownership, progress and recovery. The README includes setup steps and the test evidence.” |

## Synthetic example

| Field | Value |
| --- | --- |
| Title | Checkout requests timing out |
| Description | Synthetic requests exceed the checkout timeout. |
| Affected service | Payments |
| Category | API |
| Severity | High |
| Assigned to | Sam Rivera |
| Resolution notes | Restored the payment gateway connection and verified a test order. |

If the workspace already has incidents, point to the change in counts rather than quoting a fixed total. The included script is a recording guide. No video has been published.
