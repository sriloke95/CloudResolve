# CloudResolve in three minutes

Follow the [reviewer setup](../README.md#reviewer-demo). Prepare three separate browser profiles with Alex, Sam and Jo signed in. Use synthetic information and keep the terminal and password off camera. Reload the next profile after switching roles to see recent changes.

| Time | Show | What to say |
| --- | --- | --- |
| 0:00-0:20 | Jo opens Routing. Point to API, Operations and Sam. | When checkout fails, the team needs an owner. An admin sets up a category rule once. Express checks that the resolver is still eligible each time a report arrives. |
| 0:20-0:55 | Alex chooses New incident. Enter the example below. Submit and copy the INC reference. | Alex reports the impact. High describes severity. P2 gives the team eight hours. MongoDB stores the report and its first audit event together. The API rule assigns Sam automatically. Without a matching resolver the report stays Open. |
| 0:55-1:30 | Sam opens the assignment, posts the comment and checks Activity history. Choose Edit incident, select In Progress and save. | Sam can work on this incident because it is assigned to him. The server checks access for each request, including comments. The timeline refreshes when the comment posts. |
| 1:30-1:55 | Sam edits again. Try Resolved without notes, then enter the fix and save. | Resolution requires an explanation. The form gives immediate feedback and the API also enforces the rule. |
| 1:55-2:15 | Alex opens the updated report, reviews the notes and closes it. | The reporter confirms recovery. If the problem returns, Alex can reopen the report and the earlier fix stays in history. |
| 2:15-2:40 | Jo searches Audit log for the INC reference and expands a status change. | Here are the actor, timestamp and before and after values. Admins can investigate changes across the team. The application offers no audit editing route. |
| 2:40-3:00 | Show [CodeZero evidence](code0-experience.md) and [test results](testing.md). | CodeZero suggested permission tests. I checked those suggestions against the workflow. Starting work needs no notes, resolving does. The tests also check that rejected edits leave the stored record unchanged. |

## Sample report

- **Title** Checkout requests timing out
- **Description** Synthetic checkout requests fail after 30 seconds.
- **Service** Payments
- **Category** API
- **Severity** High
- **Priority** P2
- **Comment** Investigating gateway timeouts on the payment service.
- **Resolution** Restored the gateway connection and verified a test order.

For a short reliability demonstration, open an editable incident in two tabs. Save a change in one and submit the older form in the other. Explain why the server returns HTTP 412 when the versions differ.
