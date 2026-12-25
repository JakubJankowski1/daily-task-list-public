import js from "@eslint/js";
import globals from "globals";
export default [
  {
    ignores: [
      ".venv/**",
      "playwright-report/**",
      "test-results/**",
      "coverage/**",
    ],
  },
  js.configs.recommended,
  {
    ignores: ["src/**"],
    languageOptions: { globals: globals.node },
    rules: { "no-unused-vars": ["error", { caughtErrors: "none" }] },
  },
  {
    files: ["src/**/*.js"],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    files: ["tests/**/*.js", "scripts/**/*.mjs"],
    languageOptions: { globals: globals.browser },
  },
];
