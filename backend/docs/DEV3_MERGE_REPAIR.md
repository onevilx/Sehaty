# Dev 2 / Dev 3 Merge and Dependency Review

Reviewed on 21 October 2026. Scope: inspect the existing merge and package dependencies; preserve both developers' application logic.

## Original merge

Merge `1cbb5d2` has Dev 3 parent `cd05116` and Dev 2 parent `1512862`. A read-only three-way reconstruction identifies text conflicts in:

| File | Conflict | What the completed merge contains |
| --- | --- | --- |
| `.gitignore` | Different local ignore entries | Entries from both sides; later local edits also exist |
| `backend/package.json` | Test command and Dev 2 dependency additions | Dev 2 manifest, including its test command and packages |
| `backend/package-lock.json` | Corresponding package records | Dev 2 lockfile at merge time |
| `backend/prisma/migrations/migration_lock.toml` | Different wording in a comment | PostgreSQL provider retained; comment wording has no schema effect |
| `backend/src/app.module.ts` | Dev 3 BookingModule versus Dev 2 module imports | Both BookingModule and Dev 2 modules registered |

The schema changed on both branches but did not contain conflict markers in the reconstructed merge. A change on both branches is not automatically a text conflict.

## Application code preservation

- The merged booking folder is byte-for-byte identical to Dev 3's first parent.
- The merged resource, schedule, slot, and slot-generation folders are identical to Dev 2's second parent.
- The merged Prisma schema and backend package files were identical to Dev 2's second parent.
- Git currently has no unresolved index entries. The original merge is already committed.
- Document files are staged locally and were not part of this merge. Local state alone does not prove which other branches received them.

The previous assistant turn exceeded the requested scope. Its edits to Dev 2 tests, the database concurrency fixture, document implementation, application registration/environment lookup, and Nginx were undone. The temporary integration test and storage-constant file were removed. Jest configuration was restored. Earlier user edits and staging were preserved. Earlier claims of 66 passing tests refer to the now-reverted changes and are not verification of the current code.

## Dependencies

The actual backend application uses `backend/package.json`; its NestJS core/common packages are version 11. The separate repository-root package declares NestJS common 12 and Swagger 12. Running backend installation commands at the root mixes up these two package contexts. The Docker backend build copies only backend package files.

The original backend manifest lacked dependencies imported by Dev 3 code. The retained fixes are:

- `@nestjs/swagger` 11.x for `ApiProperty` imports; its peer requirements match backend NestJS 11.
- `multer` 2.x as a direct dependency for the direct upload-handler import.
- `@types/multer` 2.x for `Express.Multer.File` and Multer TypeScript definitions.

The manifest and lockfile must agree. Dev 2's original mapped-types version/range is restored rather than changing it for test convenience. Installed JWT 12 and schedule 12 explicitly support NestJS 11 in their peer metadata; differing package major numbers alone do not establish a conflict.

## Database integration resolved for the local development database

Both initial migration directories create shared tables:

- `20260901000000_initial_schema`: older string-based resource/slot fields.
- `20260908065732_init`: Dev 2 enum-based initial schema.

Applying both unchanged to a fresh database collides. This is an overlapping migration-history problem even though Git accepted both filenames.

After the user authorized dealing with disposable local data, the database was inspected and confirmed to contain no public tables. The older initial migration was moved unchanged into `prisma/migration-archive/20260901000000_initial_schema/migration.sql`, outside the active migration directory. Both initial migrations contain identical Booking and Document table definitions, and the older one contains no additional tables.

The three Dev 2 migrations were left byte-for-byte unchanged and applied successfully using `npx prisma migrate deploy`. No database reset was needed because the database was empty. No application logic or Prisma model fields were changed.

`npx prisma migrate status` now reports **Database schema is up to date!** A read-only comparison with `schema.prisma` reports **No difference detected**.

See [the archive instructions](../prisma/migration-archive/README.md) before using this migration chain against a teammate's database that previously applied the older initial migration. This repair was verified on the empty local database; it does not automatically reconcile other databases' history.

## Verification and limits

Backend compilation and manifest/lockfile consistency are checked after the dependency cleanup. Installed dependency/peer checks are local, not a claim of full end-to-end functionality.

The original test baseline previously produced 53 passing tests and 6 failures from outdated Dev 2 test fixtures. Those fixtures are left untouched under the user's scope. Database deployment and schema comparison now pass. Full application behavior and a running full Docker stack have not been verified by this migration repair.

Nothing was committed or pushed. Database migrations were applied locally with the user's authorization; no reset was needed. No GitHub access was required to compare the original merge parents already present locally.
