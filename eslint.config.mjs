import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-e2e/**",
    "playwright-report/**",
    "test-results/**",
    "src/generated/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Skills do Claude Code (pacote de terceiros, fora do código do app)
    ".claude/skills/**",
  ]),
]);

export default eslintConfig;
