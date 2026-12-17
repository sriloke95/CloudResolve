# Phase 1 database rehearsal

Run `npm.cmd test` in `server` for a disposable one-node replica set rehearsal. It needs no application credentials. The current local server and temporary demo use one-node replica sets. Rehearse on an isolated copy before any apply step.

## Compatibility

- Only missing fields are filled. Users receive role Reporter and active true. Incidents receive P3 as a neutral priority independent of severity. Existing admins, disabled accounts and priorities keep their values.
- IDs, password hashes, assignment, history, timestamps, versions and category strings stay intact. No automatic promotions. Review existing assignees with an administrator before enforcing resolver access in Phase 2.
- Existing statuses and dates are preserved. An active assigned resolver or admin can accept a legacy Open record as Assigned explicitly. This records the actor and status change. Review old assignments and missing deadlines before rollout.
- New models and indexes prepare for future features. Session expiry indexes are for cleanup. Authentication must still check expiry. See [audit storage rules](activity.md) for runtime access.

## Backup and recovery procedure

1. Stop writers and scheduled jobs. Record the source host, database name, collection counts, indexes and application revision in a private operations log. Check the connected host independently because database names can repeat.
2. Take a provider snapshot or use MongoDB Database Tools with a restricted configuration file outside the repository. For example, with the source URI in that file and a new archive path on encrypted storage, run `mongodump --config=source.yml --db=cloudresolve --archive=before-upgrade.archive --gzip`. Keep the backup private. It contains account and incident data.
3. Restore into a fresh isolated replica set with a separate destination configuration and no application traffic. For example, run `mongorestore --config=rehearsal.yml --archive=before-upgrade.archive --gzip --nsFrom="cloudresolve.*" --nsTo="rehearsal.*" --stopOnError`. Use a destination URI without a database path for this restore. Verify counts, indexes and representative incident histories against the original. Stop on any discrepancy.
4. Set the server's private MONGODB_URI to the restored database including its name. From `server`, run `npm.cmd run migration`. This preview requires users and incidents collections and reports counts per missing field. It creates no indexes. Resolve invalid data before applying.
5. On the isolated copy run `npm.cmd run migration -- --apply rehearsal`. The final argument must match the connected database name. The migration creates indexes separately, then applies all field updates in one transaction. Indexes and empty collections can remain after a failed transaction. This approach targets assessment-sized databases.
6. Preview again and expect three zero counts. Compare records and run application smoke tests against the restored copy. Leave the original database unchanged until a separate deployment decision.
7. For cutover, keep writers paused, verify the backup is current and switch to the verified copy. If checks fail before reopening writes, return to the original database and previous application revision. If writes resumed, pause again and reconcile newer data before switching back. Never overwrite the only copy.

The automated rehearsal checks the migration with synthetic records. Provider snapshots and the Database Tools backup and restore commands require a separate rehearsal before production use.
