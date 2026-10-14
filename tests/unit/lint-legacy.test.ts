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
