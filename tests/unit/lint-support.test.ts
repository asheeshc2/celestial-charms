import { ESLint } from "eslint";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("uses the upstream-current ESLint major without unsupported React/a11y peers", () => {
  // ESLint official support table checked 2026-10-14: v9 EOL, v10 current.
  expect(Number(ESLint.version.split(".")[0])).toBe(10);
  const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
  expect(lock.packages["node_modules/eslint-plugin-react"]).toBeUndefined();
  expect(lock.packages["node_modules/eslint-plugin-jsx-a11y"]).toBeUndefined();
  expect(lock.packages["node_modules/oxlint"]?.version).toBe("1.88.0");
});
