import { expect, it } from "vitest";
import { lintText } from "../../scripts/lint-text";

const legacy = {
  React: [
    "renderComponent",
    "renderComponentToString",
    "renderComponentToStaticMarkup",
    "isValidComponent",
    "isValidClass",
    "render",
    "unmountComponentAtNode",
    "findDOMNode",
    "renderToString",
    "renderToStaticMarkup",
    "createClass",
    "PropTypes",
    "DOM",
  ],
  "React.PropTypes": ["component", "renderable"],
  "React.addons": [
    "classSet",
    "cloneWithProps",
    "LinkedStateMixin",
    "TestUtils",
  ],
  ReactDOM: ["render", "hydrate", "unmountComponentAtNode"],
  ReactDOMServer: ["renderToNodeStream"],
  ReactPerf: ["printDOM", "getMeasurementsSummaryMap"],
  Perf: ["printDOM", "getMeasurementsSummaryMap"],
  this: ["transferPropsTo"],
};
const componentBindings = [
  ["Component", "Component"],
  ["PureComponent", "PureComponent"],
  ["Component: Base", "Base"],
  ["PureComponent: Base", "Base"],
];

it.each(
  componentBindings.flatMap(([property, local]) =>
    ["componentWillMount", "componentWillReceiveProps", "componentWillUpdate"].map(
      (lifecycle) => [property, local, lifecycle],
    ),
  ),
)("blocks CJS superclass %s via %s lifecycle %s", async (property, local, lifecycle) => {
  const messages = await lintText(
    `const { ${property} } = require("react"); export class Sample extends ${local} { ${lifecycle}() {} render() { return null; } }`,
  );
  expect(messages.filter((m) => "fatal" in m && m.fatal)).toEqual([]);
  expect(messages.filter((m) => m.ruleId === "react/no-deprecated")).toEqual([
    expect.objectContaining({ severity: 2, message: expect.stringContaining(lifecycle) }),
  ]);
});

it.each(componentBindings)("accepts modern CJS superclass %s via %s", async (property, local) => {
  const messages = await lintText(
    `const { ${property} } = require("react"); export class Sample extends ${local} { componentDidMount() {} render() { return null; } }`,
  );
  expect(messages.filter((m) => "fatal" in m && m.fatal)).toEqual([]);
  expect(messages.filter((m) => m.ruleId === "react/no-deprecated")).toEqual([]);
});

it.each(componentBindings)("preserves unrelated/shadowed superclass %s via %s", async (property, local) => {
  for (const code of [
    `const { ${property} } = service; export class Sample extends ${local} { componentWillMount() {} render() { return null; } }`,
    `const { ${property} } = require("react"); export function unrelated(${local}) { return class Sample extends ${local} { componentWillMount() {} render() { return null; } }; }`,
  ]) {
    const messages = await lintText(code);
    expect(messages.filter((m) => "fatal" in m && m.fatal)).toEqual([]);
    expect(messages.filter((m) => m.ruleId === "react/no-deprecated")).toEqual([]);
  }
});

it.each([
  'function unrelated(require) { const service = require("react-dom"); service.render(); } export { unrelated };',
  'const require = loader; const service = require("react-dom"); service.render(); export { service };',
  'function unrelated(require) { const { render: mount } = require("react-dom"); mount(); } export { unrelated };',
  'const require = loader; const { Component } = require("react"); export class Sample extends Component { componentWillMount() {} render() { return null; } }',
  'function unrelated(require) { const { PureComponent: Base } = require("react"); return class Sample extends Base { componentWillMount() {} render() { return null; } }; } export { unrelated };',
])("accepts scope-shadowed CommonJS loader: %s", async (code) => {
  const messages = await lintText(code);
  expect(messages.filter((m) => "fatal" in m && m.fatal)).toEqual([]);
  expect(messages.filter((m) => m.ruleId === "react/no-deprecated")).toEqual([]);
});

const examples = [
  ...Object.entries(legacy).flatMap(([root, names]) =>
    names.map((name) => `${root}.${name};`),
  ),
  'import { render as mount } from "react-dom"; mount(null, document.body);',
  'const { hydrate: mount } = require("react-dom"); mount(null, document.body);',
  'import DOM from "react-dom"; DOM.render(null, document.body);',
  'import DOM from "react-dom"; DOM["hydrate"](null, document.body);',
  ...[
    "componentWillMount",
    "componentWillReceiveProps",
    "componentWillUpdate",
  ].map(
    (name) =>
      `import React from "react"; export class Sample extends React.Component { ${name}() {} render() { return null; } }`,
  ),
  "const Sample = createReactClass({ componentWillMount() {}, render() { return null; } }); export { Sample };",
  'import create from "create-react-class"; export const Sample = create({ componentWillMount() {}, render() { return null; } });',
];
it.each(examples)("blocks legacy React API: %s", async (code) => {
  expect(
    (await lintText(code)).some(
      (m) => m.ruleId === "react/no-deprecated" && m.severity === 2,
    ),
  ).toBe(true);
});
it.each([
  'import { createRoot } from "react-dom/client"; createRoot(document.body).render(null);',
  'import { renderToPipeableStream } from "react-dom/server"; renderToPipeableStream(null);',
  "const service = { render() {} }; service.render();",
  "function check(ReactDOM: { render(): void }) { ReactDOM.render(); } export { check };",
  'import React from "react"; export class Sample extends React.Component { componentDidMount() {} render() { return null; } }',
])("accepts modern/non-React API: %s", async (code) => {
  expect(
    (await lintText(code)).filter((m) => m.ruleId === "react/no-deprecated"),
  ).toEqual([]);
});
