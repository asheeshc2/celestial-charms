import { lintText } from "../../scripts/lint-text";
import { expect, it } from "vitest";

const eslint = {
  lintText: async (code: string, options: { filePath: string }) => [
    { messages: await lintText(code, options.filePath) },
  ],
};
// Characterize the retained protections. These are not maintenance/support tests.
it.each([
  [
    "jsx-a11y/alt-text",
    'export default function Sample() { return <img src="/synthetic.png" />; }',
  ],
  [
    "jsx-a11y/aria-props",
    'export default function Sample() { return <div aria-made-up="yes" />; }',
  ],
  [
    "@next/next/no-sync-scripts",
    'export default function Sample() { return <script src="/synthetic.js" />; }',
  ],
  [
    "react/jsx-key",
    "export default function Sample() { return [1, 2].map(n => <span>{n}</span>); }",
  ],
  [
    "react/no-deprecated",
    'import ReactDOM from "react-dom"; ReactDOM.render(null, document.body);',
  ],
  [
    "react-hooks/rules-of-hooks",
    'import { useState } from "react"; export default function Sample({ enabled }: { enabled: boolean }) { if (enabled) { useState(0); } return <div />; }',
  ],
  ["@typescript-eslint/no-explicit-any", "export const value: any = 1;"],
])("retains executable %s protection", async (rule, code) => {
  const [result] = await eslint.lintText(code, {
    filePath: "src/app/lint-regression.tsx",
  });
  expect(
    result.messages.some(
      (message) => message.ruleId === rule && message.severity > 0,
    ),
  ).toBe(true);
});
it("accepts a valid keyed accessible React component", async () => {
  const [result] = await eslint.lintText(
    'export default function Sample() { return <main aria-label="Synthetic"><ul>{[1, 2].map(n => <li key={n}>{n}</li>)}</ul></main>; }',
    { filePath: "src/app/lint-regression.tsx" },
  );
  expect(result.messages).toEqual([]);
});
