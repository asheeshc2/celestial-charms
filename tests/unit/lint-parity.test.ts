import { ESLint } from "eslint";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { lintText } from "../../scripts/lint-text";

// One negative and one valid control for every Oxlint replacement, including
// the explicitly enabled nursery rule omitted by the auto-migrator.
const cases = [
  [
    "react/display-name",
    'import React from "react"; export const Sample = React.memo(() => <div />);',
    'import React from "react"; export const Sample = React.memo(function Sample() { return <div />; });',
  ],
  [
    "react/jsx-key",
    "export const sample = [<span />];",
    'export const sample = [<span key="one" />];',
  ],
  [
    "react/jsx-no-comment-textnodes",
    "export const sample = <div>// bad comment</div>;",
    "export const sample = <div>{/* valid comment */}</div>;",
  ],
  [
    "react/jsx-no-duplicate-props",
    'export const sample = <div id="one" id="two" />;',
    'export const sample = <div id="one" />;',
  ],
  [
    "react/jsx-no-undef",
    "export const sample = <Missing />;",
    "const Present = () => <div />; export const sample = <Present />;",
  ],
  [
    "react/no-children-prop",
    'export const sample = <div children="bad" />;',
    "export const sample = <div>valid</div>;",
  ],
  [
    "react/no-danger-with-children",
    'export const sample = <div dangerouslySetInnerHTML={{__html: "x"}}>bad</div>;',
    'export const sample = <div dangerouslySetInnerHTML={{__html: "x"}} />;',
  ],
  [
    "react/no-direct-mutation-state",
    'import React from "react"; export class Sample extends React.Component { run() { this.state.x = 1; } render() { return null; } }',
    'import React from "react"; export class Sample extends React.Component { run() { this.setState({x: 1}); } render() { return null; } }',
  ],
  [
    "react/no-find-dom-node",
    'import ReactDOM from "react-dom"; ReactDOM.findDOMNode(null);',
    'const element = document.getElementById("sample"); export { element };',
  ],
  [
    "react/no-is-mounted",
    'import React from "react"; export class Sample extends React.Component { run() { return this.isMounted(); } render() { return null; } }',
    'import React from "react"; export class Sample extends React.Component { render() { return null; } }',
  ],
  [
    "react/no-render-return-value",
    'import ReactDOM from "react-dom"; export const result = ReactDOM.render(null, document.body);',
    'import { createRoot } from "react-dom/client"; createRoot(document.body).render(null);',
  ],
  [
    "react/no-string-refs",
    'import React from "react"; export class Sample extends React.Component { render() { return <div ref="bad" />; } }',
    "export function Sample() { return <div />; }",
  ],
  [
    "react/no-unescaped-entities",
    "export const sample = <div>don't</div>;",
    "export const sample = <div>don&apos;t</div>;",
  ],
  [
    "react/require-render-return",
    'import React from "react"; export class Sample extends React.Component { render() { <div />; } }',
    'import React from "react"; export class Sample extends React.Component { render() { return <div />; } }',
  ],
  [
    "jsx-a11y/alt-text",
    'export const sample = <img src="/x.png" />;',
    'export const sample = <img src="/x.png" alt="Synthetic" />;',
  ],
  [
    "jsx-a11y/aria-props",
    'export const sample = <div aria-made-up="yes" />;',
    'export const sample = <div aria-label="Synthetic" />;',
  ],
  [
    "jsx-a11y/aria-proptypes",
    'export const sample = <div aria-hidden="maybe" />;',
    'export const sample = <div aria-hidden="true" />;',
  ],
  [
    "jsx-a11y/aria-unsupported-elements",
    'export const sample = <meta aria-label="bad" />;',
    "export const sample = <meta />;",
  ],
  [
    "jsx-a11y/role-has-required-aria-props",
    'export const sample = <div role="checkbox" />;',
    'export const sample = <div role="checkbox" aria-checked="false" />;',
  ],
  [
    "jsx-a11y/role-supports-aria-props",
    'export const sample = <div role="button" aria-selected="true" />;',
    'export const sample = <div role="button" aria-pressed="false" />;',
  ],
];
it.each(cases)(
  "preserves replaced %s negative/positive behavior",
  async (rule, invalid, valid) => {
    const negative = (await lintText(invalid)).filter((m) => m.ruleId === rule);
    expect(negative.length).toBeGreaterThan(0);
    expect(
      negative.every(
        (m) => m.severity === (rule.startsWith("jsx-a11y/") ? 1 : 2),
      ),
    ).toBe(true);
    expect((await lintText(valid)).filter((m) => m.ruleId === rule)).toEqual(
      [],
    );
  },
);
it.each([
  ["render() { return; }", "render() { return null; }"],
  [
    "render() { function nested() { return null; } nested(); }",
    "render() { function nested() { return null; } return nested(); }",
  ],
  ["render = () => {}", "render = () => null"],
])("preserves render-return diagnostic for %s", async (invalid, valid) => {
  const make = (body: string) =>
    `import React from "react"; export class Sample extends React.Component { ${body} }`;
  expect(
    (await lintText(make(invalid))).some(
      (m) => m.ruleId === "react/require-render-return" && m.severity === 2,
    ),
  ).toBe(true);
  expect(
    (await lintText(make(valid))).filter(
      (m) => m.ruleId === "react/require-render-return",
    ),
  ).toEqual([]);
});
it("preserves ES5 render-return diagnostic", async () => {
  expect(
    (
      await lintText(
        "export const Sample = createReactClass({ render() { <div />; } });",
      )
    ).some((m) => m.ruleId === "react/require-render-return"),
  ).toBe(true);
  expect(
    (
      await lintText(
        "export const Sample = createReactClass({ render() { return <div />; } });",
      )
    ).filter((m) => m.ruleId === "react/require-render-return"),
  ).toEqual([]);
});
it("retains Next Image custom alt mapping and img-only element options", async () => {
  expect(
    (
      await lintText(
        'import Image from "next/image"; export const sample = <Image src="/x.png" width={1} height={1} />;',
      )
    ).some((m) => m.ruleId === "jsx-a11y/alt-text"),
  ).toBe(true);
  expect(
    (
      await lintText(
        'import Image from "next/image"; export const sample = <Image src="/x.png" width={1} height={1} alt="Synthetic" />;',
      )
    ).filter((m) => m.ruleId === "jsx-a11y/alt-text"),
  ).toEqual([]);
  expect(
    (await lintText('export const sample = <object data="/x" />;')).filter(
      (m) => m.ruleId === "jsx-a11y/alt-text",
    ),
  ).toEqual([]);
});
it("retains JSX usage markers without masking genuinely unused JS variables", async () => {
  const messages = await lintText(
    'import React from "react"; const Present = () => <div />; const unused = 1; export const sample = <Present />;',
    "src/components/probe.jsx",
  );
  expect(
    messages
      .filter((m) => m.ruleId === "@typescript-eslint/no-unused-vars")
      .map((m) => m.message),
  ).toEqual([expect.stringContaining("'unused'")]);
});
it("preserves every original enabled rule severity and options in TS and JS", async () => {
  const baseline = JSON.parse(
    readFileSync("tests/fixtures/lint-baseline.json", "utf8"),
  );
  const ox = JSON.parse(readFileSync(".oxlintrc.json", "utf8"));
  const react = JSON.parse(
    readFileSync("node_modules/react/package.json", "utf8"),
  );
  expect(ox.settings?.react?.version).toBe(react.version);
  const eslint = new ESLint();
  for (const [file, profile] of Object.entries(baseline)) {
    const config = await eslint.calculateConfigForFile(file);
    for (const [rule, value] of Object.entries(
      (profile as { rules: Record<string, unknown[]> }).rules,
    )) {
      if (!value[0]) continue;
      const actual = ox.rules[rule] ?? config.rules[rule];
      expect(actual, `${file}: ${rule}`).toEqual(value);
    }
  }
});
it("preserves anonymous-default-export warnings with maintained import-x", async () => {
  expect(
    (await lintText("export default { synthetic: true };")).some(
      (m) =>
        m.ruleId === "import/no-anonymous-default-export" && m.severity === 1,
    ),
  ).toBe(true);
  expect(
    (
      await lintText(
        "const config = { synthetic: true }; export default config;",
      )
    ).filter((m) => m.ruleId === "import/no-anonymous-default-export"),
  ).toEqual([]);
});
it("retains Next relative location assignment and compiler configuration rules omitted by migration", async () => {
  expect(
    (await lintText('window.location.href = "/synthetic";')).some(
      (m) => m.ruleId === "@next/next/no-location-assign-relative-destination",
    ),
  ).toBe(true);
  const config = await new ESLint().calculateConfigForFile("src/app/probe.tsx");
  expect(config.rules["react-hooks/config"]).toEqual([2]);
  expect(config.rules["react-hooks/gating"]).toEqual([2]);
});
