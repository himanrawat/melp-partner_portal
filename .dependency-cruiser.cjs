/**
 * Import rules from docs/CODE_STRUCTURE.md §§2–4, enforced in CI by
 * `pnpm boundaries`. Every rule is an error: a warning would not fail CI.
 * To change a rule, change CODE_STRUCTURE.md in the same pull request.
 */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment: "Circular imports make load order fragile and modules impossible to split.",
      from: {},
      to: { circular: true },
    },
    {
      name: "kernel-is-pure",
      severity: "error",
      comment: "packages/kernel imports nothing but itself and Node built-ins (§2).",
      from: { path: "^packages/kernel/src" },
      to: { pathNot: ["^packages/kernel/src"], dependencyTypesNot: ["core"] },
    },
    {
      name: "contracts-imports",
      severity: "error",
      comment: "packages/contracts may import only kernel and zod (§2).",
      from: { path: "^packages/contracts/src" },
      to: {
        pathNot: ["^packages/contracts/src", "^packages/kernel/", "node_modules/zod/"],
      },
    },
    {
      name: "db-imports",
      severity: "error",
      comment: "packages/db must not import contracts, ui or any app (§2).",
      from: { path: "^packages/db/src" },
      to: { path: ["^packages/(contracts|ui)/", "^apps/"] },
    },
    {
      name: "ui-imports",
      severity: "error",
      comment: "packages/ui must not import db or any app (§2).",
      from: { path: "^packages/ui/src" },
      to: { path: ["^packages/db/", "^apps/"] },
    },
    {
      name: "frontends-never-touch-db-or-api",
      severity: "error",
      comment: "Frontends reach data only through the API (ARCHITECTURE.md §3).",
      from: { path: "^apps/(portal|admin)/" },
      to: { path: ["^packages/db/", "^apps/api/"] },
    },
    {
      name: "api-never-imports-ui",
      severity: "error",
      from: { path: "^apps/api/" },
      to: { path: ["^packages/ui/", "^apps/(portal|admin)/"] },
    },
    {
      name: "platform-has-no-business-logic",
      severity: "error",
      comment: "platform/ is technical plumbing; it must not depend on business modules (§3).",
      from: { path: "^apps/api/src/platform/" },
      to: { path: "^apps/api/src/modules/" },
    },
    {
      name: "api-module-front-door",
      severity: "error",
      comment: "Another module may be imported only through its *.module.ts or *.public.ts (§3).",
      from: { path: "^apps/api/src/modules/([^/]+)/" },
      to: {
        path: "^apps/api/src/modules/[^/]+/",
        pathNot: ["^apps/api/src/modules/$1/", "\\.(module|public)\\.ts$"],
      },
    },
    {
      name: "domain-is-pure",
      severity: "error",
      comment: "domain/ code imports only its own domain folder and kernel (§3).",
      from: { path: "^apps/api/src/modules/([^/]+)/domain/" },
      to: { pathNot: ["^apps/api/src/modules/$1/domain/", "^packages/kernel/"] },
    },
    {
      name: "frontend-feature-front-door",
      severity: "error",
      comment: "A frontend feature may import another feature only through its index.ts (§4).",
      from: { path: "^apps/(portal|admin)/src/features/([^/]+)/" },
      to: {
        path: "^apps/$1/src/features/[^/]+/",
        pathNot: ["^apps/$1/src/features/$2/", "/index\\.tsx?$"],
      },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: ["(^|/)(dist|\\.next|\\.turbo)/", "\\.d\\.ts$"] },
    tsPreCompilationDeps: true,
    combinedDependencies: true,
    preserveSymlinks: false,
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["types", "import", "require", "default"],
      extensions: [".ts", ".tsx", ".js", ".mjs", ".cjs", ".json"],
    },
  },
};
