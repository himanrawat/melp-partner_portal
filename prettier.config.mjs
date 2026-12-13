/**
 * Prettier is the source of truth for formatting in this repository.
 * Run `pnpm format` before committing; CI runs `pnpm format:check`.
 * @type {import("prettier").Config}
 */
const config = {
  printWidth: 120,
  tabWidth: 2,
  useTabs: false,
  semi: true,
  singleQuote: false,
  jsxSingleQuote: false,
  trailingComma: "all",
  endOfLine: "lf",
  arrowParens: "always",
  // Sorts Tailwind classes; reads the Tailwind v4 entry stylesheet for custom theme tokens.
  plugins: ["prettier-plugin-tailwindcss"],
  tailwindStylesheet: "./apps/portal/src/app/globals.css",
  tailwindFunctions: ["cn", "clsx", "cva"],
  overrides: [
    {
      files: "packages/ui/**",
      options: { tailwindStylesheet: "./packages/ui/src/styles.css" },
    },
  ],
};

export default config;
