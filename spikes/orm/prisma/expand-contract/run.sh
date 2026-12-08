#!/usr/bin/env bash
# Expand-and-contract rename with Prisma 8 (spike criterion 2). Run from anywhere:
#   bash spikes/orm/prisma/expand-contract/run.sh | tee spikes/orm/prisma/expand-contract/output.txt
source "$(dirname "$0")/../../expand-contract-lib.sh"
SPIKE="$ROOT/spikes/orm/prisma"
export PRISMA_DISABLE_TELEMETRY=1 DO_NOT_TRACK=1 CI=true
WORK=$(mktemp -d)
cp -R "$SPIKE/src" "$SPIKE/migrations" "$SPIKE/prisma.config.ts" "$SPIKE/package.json" "$WORK/"
ln -s "$SPIKE/node_modules" "$WORK/node_modules"
cd "$WORK"
create_db prisma; trap 'drop_db; rm -rf "$WORK"' EXIT
export DATABASE_URL="postgresql://melp:melp@localhost:5432/$DB"
PRISMA=./node_modules/.bin/prisma
LAST=$(ls migrations/app | head -1)
INVARIANTS=()
# The environment ref CD migrates to: the newest migration's contract plus every
# backfill invariant that must have run (a committed file in a real repo).
set_ref() {
  local to; to=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['to'])" "migrations/app/$LAST/migration.json")
  python3 -c "import json,sys;json.dump({'formatVersion':1,'hash':sys.argv[1],'invariants':sys.argv[2:]},open('migrations/app/refs/production.json','w'))" "$to" ${INVARIANTS[@]+"${INVARIANTS[@]}"}
}
TARGET_REF=${TARGET_REF:-production}
migrate() {
  mkdir -p migrations/app/refs; set_ref
  local out status=0
  out=$($PRISMA db migrate --to "$TARGET_REF" --no-advance-ref 2>&1) || status=$?
  echo "$out" | grep -E '✘|why|Data transform' | sed 's/^/  /' || true
  if [ "$status" -ne 0 ]; then echo "  FAILED: prisma db migrate exited $status"; exit "$status"; fi
  echo "  applied with prisma db migrate --to $TARGET_REF"
}
emit() { $PRISMA contract emit 2>&1 | grep -E '✘' | sed 's/^/  /' || true; }
plan() {
  local out; out=$($PRISMA migration plan --from "$LAST" "$@" 2>&1)
  echo "$out" | grep -E 'ALTER|CREATE|DROP|✘|why|→ Run' | sed 's/^/  | /'
  local dir; dir=$(echo "$out" | grep -oE 'migrations/app/[0-9T]+_[a-z_]+' | head -1 || true)
  if [ -n "$dir" ]; then LAST=$(basename "$dir"); fi
}
backfill_migration() {
  local out; out=$($PRISMA migration new --from "$LAST" --name "$1" 2>&1)
  LAST=$(echo "$out" | grep -oE 'migrations/app/[0-9T]+_[a-z_]+' | head -1 | xargs basename)
  python3 "$SPIKE/expand-contract/add-backfill.py" "migrations/app/$LAST/migration.ts" "$2"
  INVARIANTS+=("$2")
  node "migrations/app/$LAST/migration.ts" >/dev/null
  python3 -c "import json,sys;o=json.load(open(sys.argv[1]));o=o if isinstance(o,list) else o['operations'];print('  | '+o[0]['execute'][0]['sql'])" "migrations/app/$LAST/ops.json"
}
edit() { python3 -c "import sys;p='src/prisma/contract.prisma';s=open(p).read();a,b=sys.argv[1],sys.argv[2];assert a in s,a;open(p,'w').write(s.replace(a,b,1))" "$1" "$2"; }

echo "== Base schema"; migrate; seed
expect_ok "v1 write" "$V1_WRITE"

echo "== M1 expand: add nullable customer_label"
edit '    customerName   String   @map("customer_name")
' '    customerName   String   @map("customer_name")
    customerLabel  String?  @map("customer_label")
'
emit; plan --name expand_customer_label; migrate
expect_ok "v1 write (old code still live)" "$V1_WRITE"; expect_ok "v1 read" "$V1_READ"
expect_ok "v2 write (dual-write rollout)" "$V2_WRITE"; expect_ok "v2 read" "$V2_READ"
expect_ok "v1 write (still draining)" "$V1_WRITE"

echo "== M2 backfill (typed dataTransform via prisma migration new)"
backfill_migration backfill_customer_label customer-label-backfilled
echo "  plain 'prisma db migrate' (no ref requiring the invariant):"
$PRISMA db migrate --no-advance-ref 2>&1 | grep -E '✘|Data transform|already|up to date|signed' | sed 's/^/    /' || true
echo "    rows still without a label: $(owner -c "SELECT count(*) FROM deal_registration WHERE customer_label IS NULL") (the same-contract backfill did not run, and the command still succeeded)"
migrate
echo "  -- v1 drained: every instance now runs v2 or later --"
echo "== Final backfill after old writers drained"
backfill_migration final_backfill_customer_label customer-label-final-backfill; migrate; assert_backfilled
expect_ok "v3 write" "$V3_WRITE"; expect_ok "v3 read" "$V3_READ"
echo "  -- v2 drained before v4 starts writing --"

echo "== M3: require customer_label, relax customer_name"
edit '    customerName   String   @map("customer_name")
    customerLabel  String?  @map("customer_label")
' '    customerName   String?  @map("customer_name")
    customerLabel  String   @map("customer_label")
'
emit; plan --name require_label_relax_name; migrate
expect_fail "v1 write after M3 (outside its window)" "$V1_WRITE"
expect_ok "v3 write (still rolling out v4)" "$V3_WRITE"
expect_ok "v4 write" "$V4_WRITE"; expect_ok "v4 read" "$V4_READ"
echo "  -- v3 drained before M4 --"

echo "== M4 contract (later release): drop customer_name"
edit '    customerName   String?  @map("customer_name")
' ''
emit
echo "  without consent:"; plan --name drop_customer_name_no_consent || true
plan --name drop_customer_name --delete DealRegistration.customerName; migrate
expect_ok "v4 write" "$V4_WRITE"; expect_ok "v4 read" "$V4_READ"
expect_fail "v3 write after M4 (outside its window)" "$V3_WRITE"
assert_final
echo "== PASS: Prisma 8 expand-and-contract"
