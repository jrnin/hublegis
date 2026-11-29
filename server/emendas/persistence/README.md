# Emendas persistence — review only

## Current Development status

The reviewed DDL and history supplement were applied only to `heliumdb` after
explicit authorization. **Do not reapply this bundle.** Persistence homologation
first stopped at a user-column mismatch. A subsequently authorized test run
stopped at a constraint-name assertion (PostgreSQL truncated a long identifier).
The B2-B.2 run then reached a territorial fixture that incorrectly used NULL for
a mandatory destination. It stopped with 23502 instead of the expected 23503.
Rollback and an unchanged catalog were verified. The corrected destination and
regression guard are prepared offline only; database homologation is incomplete.
See documents 57–60 for the receipt, remaining blocker and authorized exception.
The independent journal below is still not integrated into the app's migrator.

## Development registration slice

On 2026-11-10, after a separate explicit request to add the missing registration
fields, an additive Development-only migration was applied to `heliumdb` through
`server/emendas/registration/apply-development-migration.ts`. It did not reapply
the review bundle above. The migration seeds the known Urânia chamber scope,
exercise 2026, and the initial sphere, processing-organization, and situation
catalogs; it adds the direct object field and catalog ID references. No amendment
records were created. The application routes for this slice are admin-only and
are registered only in Development. Production was not queried, changed, or
published.

After the user requested linking existing vereadores, a separate additive
Development migration added `councilor_user_id` to `emendas_authors`, with a
foreign key to `users.id` using `ON DELETE SET NULL` and a scoped unique index.
Deleting a linked account therefore preserves the author name snapshot in Emendas.
The admin API lists only active users with role `councilor`; linking does not
change user profiles or permissions. No rows were inserted into `users`.

The previous C1.2 browser-memory sandbox is no longer the active `/emendas`
registration experience. The new wizard writes to Development only. Catalog
deletion is a soft deactivation so historical amendments retain their references.
The internal lifecycle `status` remains separate from the configurable user-facing
`situation_id`; do not merge those concepts.

Do not use `drizzle.review.config.ts` or reapply
`migrations-review/0000_emendas_foundation_review.sql` for this migration.
Schema changes require the existing `assertMaintenance()` gate, and the
Development database/name/host guards must remain enabled.

This directory is not registered in the application's schema or migration runner.
No database connection is needed or permitted for the B2-A checks.

## Review bundle

1. `schema/`: Drizzle definitions and compile-time B1 projection checks.
2. `migrations-review/0000_emendas_foundation_review.sql`: generated offline from
   the module only, plus a review warning comment.
3. `migrations-review/meta/`: independent generator snapshot/journal, not a
   continuation of the root migration journal.
4. `history-guards.review.sql`: separately authored SQL supplement for append-only
   audit, domain events and amendment snapshots. Drizzle does not model triggers.

The bundle is **not approved for application**. Do not run a migrator against this
journal, `push`, seeds or any SQL here. The eventual migration must be rebased onto
the reconciled application journal and include the history guards after the new
tables exist. Neither file has been validated by execution.

## Offline checks

From the project root:

```sh
env -i PATH="$PATH" HOME="$HOME" NODE_ENV=test \
  ./node_modules/.bin/tsx --test server/emendas/tests/*.test.ts
```

Generation used `drizzle-kit generate --config=server/emendas/persistence/drizzle.review.config.ts`
with no credentials/environment secrets. Generation never proves application
against a database. Review the risk/dependency report in document 54 before
proposing any future execution.
