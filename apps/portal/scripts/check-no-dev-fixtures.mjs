// Fails when development fixtures reach the production build (PHASES.md,
// Phase 1A definition of done). Run after `next build`. The marker is read
// from the fixture file itself so the check and the fixtures never drift.
// `.next/dev` (the dev server's output) and `.next/cache` are skipped: they
// are not deployed.
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const out = join(root, ".next");
const fixture = readFileSync(join(root, "src/components/home/fixtures/actions.ts"), "utf8");
const marker = fixture.match(/DEV_FIXTURE_MARKER = "([^"]+)"/)?.[1];

if (!marker) throw new Error("DEV_FIXTURE_MARKER not found in the fixture file");
if (!existsSync(join(out, "BUILD_ID"))) throw new Error("No production build in .next: run `next build` first");

const SKIP = new Set([join(out, "dev"), join(out, "cache")]);
const TEXT = /\.(js|mjs|cjs|html|rsc|json|body|meta|txt|map)$/;

function* files(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (SKIP.has(path)) continue;
    if (entry.isDirectory()) yield* files(path);
    else if (TEXT.test(entry.name)) yield path;
  }
}

const hits = [];
let scanned = 0;
for (const path of files(out)) {
  scanned++;
  if (readFileSync(path, "utf8").includes(marker)) hits.push(relative(root, path));
}

if (hits.length > 0) {
  console.error(`Development fixtures found in the production build:\n  ${hits.join("\n  ")}`);
  process.exit(1);
}
console.log(`No development fixtures in the production build (${scanned} files scanned).`);
