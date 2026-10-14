// Focused React19 legacy-API guard without the ESLint10-incompatible React plugin.
// Inventory: eslint-plugin-react7.37.5 no-deprecated; all cutoffs <= React19.
const modules = {
  react: "React",
  "react-dom": "ReactDOM",
  "react-dom/server": "ReactDOMServer",
  "react-addons-perf": "ReactPerf",
  "create-react-class": "createReactClass",
};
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
const forbidden = new Set(
  Object.entries(legacy).flatMap(([root, names]) =>
    names.map((name) => `${root}.${name}`),
  ),
);
const lifecycles = new Set([
  "componentWillMount",
  "componentWillReceiveProps",
  "componentWillUpdate",
]);
const nameOf = (node) => node?.name ?? node?.value;

const noDeprecated = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      legacy:
        "Legacy React API {{name}} is prohibited; use its supported React19 replacement.",
    },
  },
  create(context) {
    const source = context.sourceCode;
    function binding(node) {
      for (let scope = source.getScope(node); scope; scope = scope.upper) {
        const variable = scope.set.get(node.name);
        if (variable?.defs.length) return variable.defs[0];
      }
    }
    function apiPath(node, seen = new Set()) {
      if (!node || seen.has(node)) return;
      seen.add(node);
      if (node.type === "ThisExpression") return "this";
      if (node.type === "Identifier") {
        const definition = binding(node);
        if (!definition)
          return [
            "React",
            "ReactDOM",
            "ReactDOMServer",
            "ReactPerf",
            "Perf",
            "Component",
            "PureComponent",
            "createReactClass",
          ].includes(node.name)
            ? node.name
            : undefined;
        if (definition.type === "ImportBinding") {
          const root = modules[definition.parent.source.value];
          return (
            root &&
            (definition.node.type === "ImportSpecifier"
              ? `${root}.${nameOf(definition.node.imported)}`
              : root)
          );
        }
        if (definition.type === "Variable") {
          const root = apiPath(definition.node.init, seen);
          if (definition.node.id.type === "Identifier") return root;
          if (definition.node.id.type === "ObjectPattern") {
            const property = definition.node.id.properties.find(
              (property) =>
                property.type === "Property" &&
                property.value === definition.name,
            );
            const key =
              property &&
              (!property.computed || property.key.type === "Literal")
                ? nameOf(property.key)
                : undefined;
            return root && typeof key === "string" ? `${root}.${key}` : undefined;
          }
        }
        return;
      }
      if (node.type === "MemberExpression") {
        const base = apiPath(node.object, seen);
        const property = node.computed
          ? node.property.type === "Literal"
            ? node.property.value
            : undefined
          : node.property.name;
        return base && typeof property === "string"
          ? `${base}.${property}`
          : undefined;
      }
      if (
        node.type === "CallExpression" &&
        node.callee.type === "Identifier" &&
        node.callee.name === "require" &&
        !binding(node.callee)
      )
        return modules[node.arguments[0]?.value];
    }
    function report(node, name) {
      if (forbidden.has(name))
        context.report({ node, messageId: "legacy", data: { name } });
    }
    function checkLifecycle(node, properties) {
      for (const property of properties) {
        const name = nameOf(property.key);
        if (lifecycles.has(name))
          context.report({
            node: property.key,
            messageId: "legacy",
            data: { name },
          });
      }
    }
    return {
      MemberExpression(node) {
        report(node, apiPath(node));
      },
      ImportDeclaration(node) {
        const root = modules[node.source.value];
        if (root)
          for (const specifier of node.specifiers)
            if (specifier.type === "ImportSpecifier")
              report(specifier, `${root}.${nameOf(specifier.imported)}`);
      },
      VariableDeclarator(node) {
        if (node.id.type !== "ObjectPattern") return;
        const root = apiPath(node.init);
        if (root)
          for (const property of node.id.properties)
            if (property.type === "Property")
              report(property, `${root}.${nameOf(property.key)}`);
      },
      "ClassDeclaration, ClassExpression"(node) {
        if (
          [
            "React.Component",
            "React.PureComponent",
            "Component",
            "PureComponent",
          ].includes(apiPath(node.superClass))
        )
          checkLifecycle(node, node.body.body);
      },
      ObjectExpression(node) {
        if (
          node.parent.type === "CallExpression" &&
          ["React.createClass", "createReactClass"].includes(
            apiPath(node.parent.callee),
          )
        )
          checkLifecycle(node, node.properties);
      },
    };
  },
};
// Retain the two old JSX usage-markers alongside the maintained TS parser.
const jsxUses = {
  meta: { schema: [] },
  create(context) {
    return {
      JSXOpeningElement(node) {
        context.sourceCode.markVariableAsUsed("React", node);
        let name = node.name;
        while (name.type === "JSXMemberExpression") name = name.object;
        if (name.type === "JSXIdentifier" && /^[A-Z]/.test(name.name))
          context.sourceCode.markVariableAsUsed(name.name, node);
      },
      JSXOpeningFragment(node) {
        context.sourceCode.markVariableAsUsed("React", node);
      },
    };
  },
};
const plugin = {
  rules: {
    "no-deprecated": noDeprecated,
    "jsx-uses-react": jsxUses,
    "jsx-uses-vars": jsxUses,
  },
};
export default plugin;
