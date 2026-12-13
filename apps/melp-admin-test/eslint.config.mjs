import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // After the Next configs: turns off style rules that Prettier owns; correctness rules stay on.
  prettier,
  globalIgnores([".next/**", "next-env.d.ts"]),
]);
