"""Fills an empty `prisma migration new` scaffold with the typed backfill data transform.

argv: <migration.ts> <invariant id>. A backfill on its own migration goes from a
contract to the same contract, so `db migrate` only runs it when a ref it
migrates to requires this invariant (see run.sh).
"""
import sys

path, invariant = sys.argv[1], sys.argv[2]
s = open(path).read()
s = s.replace(
    "import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';",
    "import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';\n"
    "import postgres from '@prisma/orm-postgres/runtime';\n"
    "import { contractFromJson } from '@prisma/orm-postgres/static';\n\n"
    "const { sql: db, contract } = postgres({ contract: contractFromJson<End>(endContract) });",
)
s = s.replace(
    "    return [];",
    """    return [
      this.dataTransform(contract, 'backfill-customer-label', {
        invariantId: '%s',
        backfillsColumn: { schema: 'public', table: 'deal_registration', column: 'customer_label' },
        check: () => db.public.deal_registration.select('id').where((f, fns) => fns.eq(f.customer_label, null)).limit(1),
        run: () =>
          db.public.deal_registration
            .update((f) => ({ customer_label: f.customer_name }))
            .where((f, fns) => fns.eq(f.customer_label, null)),
      }),
    ];""",
)
s = s.replace("invariantId: '%s'", "invariantId: '" + invariant + "'")
assert "dataTransform" in s and invariant in s
open(path, "w").write(s)
