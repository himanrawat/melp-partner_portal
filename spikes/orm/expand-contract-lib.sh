# Shared helpers for spikes/orm/*/expand-contract/run.sh.
# Rename deal_registration.customer_name -> customer_label by expand and contract,
# on a populated database, through each tool's production migration path.
set -euo pipefail
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
ORG=aaaaaaaa-0000-4000-8000-000000000001
pgx() { docker compose -f "$ROOT/compose.yaml" exec -T postgres "$@"; }
owner() { pgx psql -v ON_ERROR_STOP=1 -qAt -U melp -d "$DB" "$@"; }
# Runs one code version's exact statement as the API's login, in the tenant's transaction.
as_app() {
  printf "BEGIN; SELECT set_config('app.org_id', '%s', true) \\\\g /dev/null\n%s\nCOMMIT;\n" "$ORG" "$1" \
    | pgx psql -v ON_ERROR_STOP=1 -qAt -U melp_app -d "$DB" 2>&1
}
expect_ok()   { local label=$1 sql=$2; if out=$(as_app "$sql"); then echo "  ok      $label"; else echo "  FAILED  $label: $out"; exit 1; fi; }
expect_fail() { local label=$1 sql=$2; if out=$(as_app "$sql"); then echo "  UNEXPECTEDLY OK  $label"; exit 1; else echo "  refused $label (expected): $(echo "$out" | grep -m1 ERROR)"; fi; }

V1_WRITE="INSERT INTO deal_registration (organization_id, customer_name) VALUES ('$ORG', 'written-by-v1');"
V1_READ="SELECT count(customer_name) FROM deal_registration;"
V2_WRITE="INSERT INTO deal_registration (organization_id, customer_name, customer_label) VALUES ('$ORG', 'written-by-v2', 'written-by-v2');"
V2_READ="SELECT count(customer_name) FROM deal_registration;"
V3_WRITE="$V2_WRITE"
V3_READ="SELECT count(customer_label) FROM deal_registration;"
V4_WRITE="INSERT INTO deal_registration (organization_id, customer_label) VALUES ('$ORG', 'written-by-v4');"
V4_READ="$V3_READ"

create_db() {
  DB="ec_${1}_$(date +%s)"
  pgx psql -qAt -U melp -d melp_partner_portal -c "CREATE DATABASE $DB" >/dev/null
}
drop_db() { pgx psql -qAt -U melp -d melp_partner_portal -c "DROP DATABASE IF EXISTS $DB WITH (FORCE)" >/dev/null; }

seed() {
  owner -c "INSERT INTO organization (id, name) VALUES ('$ORG', 'Fictional Partner A');
            INSERT INTO deal_registration (organization_id, customer_name)
              SELECT '$ORG', 'customer-' || g FROM generate_series(1, 1000) g;
            CREATE SCHEMA spike_check;
            CREATE TABLE spike_check.original AS SELECT id, customer_name FROM deal_registration;"
  echo "  seeded 1000 rows written by v1; snapshot kept for the final comparison"
}

assert_backfilled() {
  local nulls diff
  nulls=$(owner -c "SELECT count(*) FROM deal_registration WHERE customer_label IS NULL")
  diff=$(owner -c "SELECT count(*) FROM deal_registration WHERE customer_label IS DISTINCT FROM customer_name")
  echo "  check: rows with null customer_label = $nulls, rows where label <> name = $diff"
  [ "$nulls" = 0 ] && [ "$diff" = 0 ] || { echo "  FAILED backfill check"; exit 1; }
}

assert_final() {
  local lost changed total
  lost=$(owner -c "SELECT count(*) FROM spike_check.original o LEFT JOIN deal_registration d USING (id) WHERE d.id IS NULL")
  changed=$(owner -c "SELECT count(*) FROM spike_check.original o JOIN deal_registration d USING (id) WHERE d.customer_label <> o.customer_name")
  total=$(owner -c "SELECT count(*) FROM deal_registration")
  echo "  final: original rows lost = $lost, original rows whose label differs from their old name = $changed, total rows = $total"
  [ "$lost" = 0 ] && [ "$changed" = 0 ] || { echo "  FAILED final check"; exit 1; }
}
