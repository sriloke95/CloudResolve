# CloudResolve incident workflow

## Rehearse a complete incident

1. Use separate browser profiles for the [operator-created Admin and Resolver](authentication.md) and a registered Reporter. Test with synthetic incidents.
2. As Admin, open Routing and save a Database rule for the Operations department with an active Resolver. Rules match the category name ignoring case and repeated spaces. The department is a label. Saving a rule changes future routing without moving existing work.
3. As Reporter, create a Database incident. Pick severity to describe impact and priority for urgency. Confirm the proposed resolver and submit. The server checks the rule again. An active match produces Assigned. Missing rules, disabled accounts and rules without a resolver leave a new incident Open for admin review.
4. As Resolver, open the assigned report and add a comment. Choose Edit incident and move to In Progress. Save, then resolve with nonblank notes. Direct jumps to Resolved are rejected.
5. As Reporter, review the resolution and close it or reopen it. Reopening preserves the previous notes in history, clears the current resolution and restarts the deadline. The active assignee is retained when eligible. Otherwise the current category rule is checked again. A resolver accepts reopened work by moving it to Assigned. An admin can assign work without a resolver.
6. As Admin, use the Unassigned and Overdue filters. Change an active assignment separately from status changes. A different resolver starts at Assigned. Clearing the assignment returns it to Open. Archiving hides the record and discussion.

## Deadlines

The API uses elapsed hours, including weekends. P1 is 4 hours, P2 is 8, P3 is 24 and P4 is 72. P3 is the default. Admin priority changes recalculate from creation or the latest reopening. An explicit future deadline overrides the calculation. Browser inputs use local time and the API stores UTC. Resolved and Closed incidents are excluded from overdue results. The list refreshes on navigation or filter changes. The [worker](activity.md) escalates overdue incidents and queues notifications.

## Permissions

Reporters see their own incidents. Resolvers also see incidents assigned to them. Admins see all unarchived incidents. The same limits apply to queries, counts and discussions. Reports support comments up to 4,000 characters. The server derives the author from the session. Losing assignment removes access unless another permission applies.

On active incidents the reporter can edit the title, description, service and severity. Admins control subsequent changes to category, priority, assignment and deadline. Changing category applies its routing rule unless the admin supplies a manual assignment. Only the assigned resolver or admin can start or resolve work. Only the reporter or admin can close or reopen. Completed reports must be reopened before other edits.
