import { defineConfig, globalIgnores } from "eslint/config";
import ts from "typescript-eslint";
import next from "@next/eslint-plugin-next";
import hooks from "eslint-plugin-react-hooks";
import importX from "eslint-plugin-import-x";
import globals from "globals";
import policy from "./scripts/lint-policy.mjs";
import reactCompat from "./scripts/lint-react-compat.mjs";

const plugins = {
  "@next/next": next,
  "react-hooks": hooks,
  import: importX,
  "@typescript-eslint": ts.plugin,
  react: reactCompat,
};
export default defineConfig([
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    ".tools/**",
    ".superpowers/**",
    "drizzle/meta/**",
    "next-env.d.ts",
  ]),
  {
    files: ["**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
    plugins,
    languageOptions: {
      parser: ts.parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      ...policy.javascript,
      "react/no-deprecated": "error",
      "react/jsx-uses-react": "error",
      "react/jsx-uses-vars": "error",
    },
  },
  { files: ["**/*.{ts,tsx,mts,cts}"], rules: policy.typescript },
]);
