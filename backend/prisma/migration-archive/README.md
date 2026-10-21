# Archived Duplicate Initial Migration

`20260901000000_initial_schema/migration.sql` is preserved here unchanged for historical reference. It is outside Prisma's active `prisma/migrations/` directory and must not be replayed alongside the active initial migration.

The Dev 2 / Dev 3 merge combined two independent initial migrations. Both create the same 17 tables. Their Booking and Document definitions are identical; the newer initial migration includes the resource, slot, and staff enums needed by Dev 2's subsequent migrations.

For fresh development databases, the active chain is:

1. `20260908065732_init`
2. `20260910120000_dev2_new`
3. `20261004005903_add_clinic_details_and_timezone`

No Dev 2 migration or application logic was modified to reconcile this history. The local database was confirmed empty before deployment.

If a teammate previously applied the archived migration, they must reconcile their existing database history before using this chain. Disposable local data can be reset with their authorization. This archive is not an automatic upgrade path for a shared database containing data.
