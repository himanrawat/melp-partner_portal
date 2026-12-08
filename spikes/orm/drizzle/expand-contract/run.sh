#!/usr/bin/env bash
# Expand-and-contract rename with Drizzle (spike criterion 2). Run from anywhere:
#   bash spikes/orm/drizzle/expand-contract/run.sh | tee spikes/orm/drizzle/expand-contract/output.txt
source "$(dirname "$0")/../../expand-contract-lib.sh"
SPIKE="$ROOT/spikes/orm/drizzle"
WORK=$(mktemp -d)
cp -R "$SPIKE/src" "$SPIKE/migrations" "$SPIKE/drizzle.config.ts" "$SPIKE/package.json" "$WORK/"
ln -s "$SPIKE/node_modules" "$WORK/node_modules"
cd "$WORK"
create_db drizzle; trap 'drop_db; rm -rf "$WORK"' EXIT
URL="postgresql://melp:melp@localhost:5432/$DB"
migrate() { node -e "import('./src/apply.ts').then((m) => m.default('$URL'))"; echo "  applied with drizzle-orm migrate()"; }
kit() { npx drizzle-kit generate "$@" < /dev/null 2>&1 | grep -E 'SQL migration file|No schema changes|Error' | sed 's/^/  drizzle-kit: /'; }
show() { echo "  --- $(ls migrations/*.sql | tail -1 | xargs basename)"; sed 's/^/  | /' "$(ls migrations/*.sql | tail -1)"; echo; }
edit() { python3 -c "import sys;p='src/schema.ts';s=open(p).read();a,b=sys.argv[1],sys.argv[2];assert a in s,a;open(p,'w').write(s.replace(a,b,1))" "$1" "$2"; }

echo "== Base schema"; migrate; seed
expect_ok "v1 write" "$V1_WRITE"

echo "== M1 expand: add nullable customer_label"
edit '    customerName: text("customer_name").notNull(),' '    customerName: text("customer_name").notNull(),
    customerLabel: text("customer_label"),'
kit --name=expand_customer_label; show; migrate
expect_ok "v1 write (old code still live)" "$V1_WRITE"; expect_ok "v1 read" "$V1_READ"
expect_ok "v2 write (dual-write rollout)" "$V2_WRITE"; expect_ok "v2 read" "$V2_READ"
expect_ok "v1 write (still draining)" "$V1_WRITE"

echo "== M2 backfill (custom SQL migration)"
kit --custom --name=backfill_customer_label
echo 'UPDATE deal_registration SET customer_label = customer_name WHERE customer_label IS NULL;' > "$(ls migrations/*.sql | tail -1)"
show; migrate
echo "  -- v1 drained: every instance now runs v2 or later --"
echo "== Final backfill after old writers drained"
kit --custom --name=final_backfill_customer_label
echo 'UPDATE deal_registration SET customer_label = customer_name WHERE customer_label IS NULL;' > "$(ls migrations/*.sql | tail -1)"
show; migrate; assert_backfilled
expect_ok "v3 write" "$V3_WRITE"; expect_ok "v3 read" "$V3_READ"
echo "  -- v2 drained before v4 starts writing --"

echo "== M3: require customer_label, relax customer_name"
edit '    customerName: text("customer_name").notNull(),' '    customerName: text("customer_name"),'
edit '    customerLabel: text("customer_label"),' '    customerLabel: text("customer_label").notNull(),'
kit --name=require_label_relax_name; show; migrate
expect_fail "v1 write after M3 (outside its window)" "$V1_WRITE"
expect_ok "v3 write (still rolling out v4)" "$V3_WRITE"
expect_ok "v4 write" "$V4_WRITE"; expect_ok "v4 read" "$V4_READ"
echo "  -- v3 drained before M4 --"

echo "== M4 contract (later release): drop customer_name"
edit '    customerName: text("customer_name"),
' ''
kit --name=drop_customer_name; show; migrate
expect_ok "v4 write" "$V4_WRITE"; expect_ok "v4 read" "$V4_READ"
expect_fail "v3 write after M4 (outside its window)" "$V3_WRITE"
assert_final
echo "== PASS: Drizzle expand-and-contract"
