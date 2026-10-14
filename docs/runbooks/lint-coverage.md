# Supported lint foundation: coverage and evidence

Verified October14,2026 in the Task1 round2 worktree; base `9bafb7dc4f7868675373ad2fa7c40295d76e31b0`. This is implementation evidence for independent review, not a waiver of I3.

## Support and deliberate division of responsibility

ESLint's official support table lists v10 as Current and v9 EOL since August6,2026; installed ESLint10.12.0 replaces9.39.5.[1] Oxlint1.88.0 is an upstream non-draft, non-prerelease release, published October13,2026.[2] Its stable distribution supplies the React/a11y rules below; categories are disabled only to avoid adding unrelated defaults, with every original enabled replacement explicitly configured.[4]

The exact installed typescript-eslint8.71.2 declares ESLint10 and TypeScript>=4.8.4<6.1 peers, covering TypeScript6.0.3; hooks7.1.1 and import-x4.17.1 explicitly declare ESLint10 peers.[6][7][8]

Retain the actual Next16.4.0 rule implementation directly.[9]

Its aggregate config pulls React/a11y plugins whose current peers exclude10.[10][11][12]

No `--force`, `--legacy-peer-deps`, RC, peer override, commercial maintenance, or runtime dependency change was used. `npm ci --ignore-scripts` and `npm ls --all --json` both exit0. Root direct production dependencies and every pre-existing non-dev lockfile package version are unchanged from base.

- **ESLint10**: all22 Next rules, all16 hooks/compiler rules (including migration-skipped config/gating), all20 TypeScript rules, original core rules, maintained import-x for the single anonymous-export warning. Exact original severity/options live in `scripts/lint-policy.mjs`; no unsupported React/a11y plugin is loaded or installed.
- **Oxlint1.88.0**:14 React diagnostics and6 a11y diagnostics, exact original severity/options. `react/require-render-return` is explicitly enabled even though upstream categorizes it as **nursery / still under development**; this is not concealed as a graduated rule.[3] Pinned stable binary execution passes missing-return/valid-return fixtures, plus bare return, nested-only return, arrow-field render and ES5 render controls. Recheck that rule/source/fixtures on every Oxlint upgrade; do not accept migration silently skipping it.
- **Local focused guard**: Oxlint's migrator lacks `react/no-deprecated`; `scripts/lint-react-compat.mjs` bans the entire original React19-applicable legacy API/lifecycle inventory, rather than narrowing it to just ReactDOM.render.[5] Handles static members, ESM named/default/namespace aliases, CommonJS destructuring, class and createReactClass lifecycles, plus computed static member names and import aliases the old text-based check missed. Scope-aware unrelated APIs and modern createRoot/renderToPipeableStream controls remain allowed. Original JSX usage marker IDs remain enabled alongside the maintained TypeScript parser. This guard is **locally maintained**, not an invented upstream support contract; the foundation owner must review inventory and tests whenever React's major, parser, or ESLint changes. Unknown dynamic computed property strings are not statically resolved (nor by the original guard); this is not whole-program API analysis.

`npm run lint` runs **both** engines in sequence (`eslint . && oxlint --config .oxlintrc.json .`). Error severity still fails; original warning severity remains warning, not silently upgraded/downgraded. Editors must run both linters; running ESLint alone omits the20 Oxlint diagnostics. Generated auth code and existing source were not rewritten to satisfy a replacement.

Parser/settings are deliberate, not skipped migration warnings: ESLint uses the peer-supported typescript-eslint parser for both JS/JSX and TS/TSX. Oxlint uses its built-in parser and explicit `settings.react.version=19.3.0`, asserted against the installed React package and read back from `--print-config`. The local guard also targets the pinned React19 inventory. The original import resolution/parser settings are not copied because the sole retained import rule (anonymous default export) is path-independent; its source and negative/valid fixtures were checked. There is no custom Next rootDir setting, and Image alt-text remains an explicit rule option. Revalidate all settings before adding resolution-dependent import rules or upgrading React.

## Rule inventory and options mapping

`tests/fixtures/lint-baseline.json` is the pre-change installed ESLint resolved config for a TSX application path and MJS path, captured before uninstall. There are **86 enabled protections on TSX /82 on MJS**,86 distinct enabled IDs. Every ID appears below; the parity test checks the effective ESLint or explicit Oxlint rule tuple against this snapshot, including options. Numeric severities:1 warning,2 error;0 means that specific original path did not enable the rule. Disabled rules in the snapshot are retained in policy, not presented as active protections.

This is representative behavioral coverage plus complete configuration coverage, not a claim of exhaustive equivalence for every possible AST. The20 Oxlint-replaced diagnostics each have a rule-specific invalid fixture and valid control. Added fixtures cover Image custom alt mapping, img-only element scope, import-x warnings, JSX usage markers, the Next relative-location rule, compiler config/gating retention, and all legacy inventory members/lifecycle shapes. Original8 lint tests exercise both actual installed engines through `scripts/lint-text.ts`, which uses explicit real configs and temporary files cleaned in finally; parse/harness errors are not counted as a matching rule diagnosis.

| Original enabled protection | Original TSX / MJS tuples (including options) | Current owner | Verification |
|---|---|---|---|
| `@next/next/google-font-display` | `[ 1 ]` / `[ 1 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@next/next/google-font-preconnect` | `[ 1 ]` / `[ 1 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@next/next/inline-script-id` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@next/next/next-script-for-ga` | `[ 1 ]` / `[ 1 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@next/next/no-assign-module-variable` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@next/next/no-async-client-component` | `[ 1 ]` / `[ 1 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@next/next/no-before-interactive-script-outside-document` | `[ 1 ]` / `[ 1 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@next/next/no-css-tags` | `[ 1 ]` / `[ 1 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@next/next/no-document-import-in-page` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@next/next/no-duplicate-head` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@next/next/no-head-element` | `[ 1 ]` / `[ 1 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@next/next/no-head-import-in-document` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@next/next/no-html-link-for-pages` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@next/next/no-img-element` | `[ 1 ]` / `[ 1 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@next/next/no-location-assign-relative-destination` | `[ 1 ]` / `[ 1 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@next/next/no-page-custom-font` | `[ 1 ]` / `[ 1 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@next/next/no-script-component-in-head` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@next/next/no-styled-jsx-in-document` | `[ 1 ]` / `[ 1 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@next/next/no-sync-scripts` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@next/next/no-title-in-document-head` | `[ 1 ]` / `[ 1 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@next/next/no-typos` | `[ 1 ]` / `[ 1 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@next/next/no-unwanted-polyfillio` | `[ 1 ]` / `[ 1 ]` | ESLint10 / retained Next16.4.0 | exact config/options; existing suite + representative fixture |
| `@typescript-eslint/ban-ts-comment` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained typescript-eslint8.71.2 | exact config/options; existing suite + representative fixture |
| `@typescript-eslint/no-array-constructor` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained typescript-eslint8.71.2 | exact config/options; existing suite + representative fixture |
| `@typescript-eslint/no-duplicate-enum-values` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained typescript-eslint8.71.2 | exact config/options; existing suite + representative fixture |
| `@typescript-eslint/no-empty-object-type` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained typescript-eslint8.71.2 | exact config/options; existing suite + representative fixture |
| `@typescript-eslint/no-explicit-any` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained typescript-eslint8.71.2 | exact config/options; existing suite + representative fixture |
| `@typescript-eslint/no-extra-non-null-assertion` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained typescript-eslint8.71.2 | exact config/options; existing suite + representative fixture |
| `@typescript-eslint/no-misused-new` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained typescript-eslint8.71.2 | exact config/options; existing suite + representative fixture |
| `@typescript-eslint/no-namespace` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained typescript-eslint8.71.2 | exact config/options; existing suite + representative fixture |
| `@typescript-eslint/no-non-null-asserted-optional-chain` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained typescript-eslint8.71.2 | exact config/options; existing suite + representative fixture |
| `@typescript-eslint/no-require-imports` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained typescript-eslint8.71.2 | exact config/options; existing suite + representative fixture |
| `@typescript-eslint/no-this-alias` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained typescript-eslint8.71.2 | exact config/options; existing suite + representative fixture |
| `@typescript-eslint/no-unnecessary-type-constraint` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained typescript-eslint8.71.2 | exact config/options; existing suite + representative fixture |
| `@typescript-eslint/no-unsafe-declaration-merging` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained typescript-eslint8.71.2 | exact config/options; existing suite + representative fixture |
| `@typescript-eslint/no-unsafe-function-type` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained typescript-eslint8.71.2 | exact config/options; existing suite + representative fixture |
| `@typescript-eslint/no-unused-expressions` | `[1,{"allowShortCircuit":false,"allowTaggedTemplates":false,"allowTernary":false}]` / `[1,{"allowShortCircuit":false,"allowTaggedTemplates":false,"allowTernary":false}]` | ESLint10 / retained typescript-eslint8.71.2 | exact config/options; existing suite + representative fixture |
| `@typescript-eslint/no-unused-vars` | `[ 1 ]` / `[ 1 ]` | ESLint10 / retained typescript-eslint8.71.2 | exact config/options; existing suite + representative fixture |
| `@typescript-eslint/no-wrapper-object-types` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained typescript-eslint8.71.2 | exact config/options; existing suite + representative fixture |
| `@typescript-eslint/prefer-as-const` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained typescript-eslint8.71.2 | exact config/options; existing suite + representative fixture |
| `@typescript-eslint/prefer-namespace-keyword` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained typescript-eslint8.71.2 | exact config/options; existing suite + representative fixture |
| `@typescript-eslint/triple-slash-reference` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained typescript-eslint8.71.2 | exact config/options; existing suite + representative fixture |
| `import/no-anonymous-default-export` | `[ 1 ]` / `[ 1 ]` | ESLint10 / import-x4.17.1 | anonymous negative + named valid control |
| `jsx-a11y/alt-text` | `[1,{"elements":["img"],"img":["Image"]}]` / `[1,{"elements":["img"],"img":["Image"]}]` | Oxlint1.88.0 built-in | replaced-rule negative + valid control |
| `jsx-a11y/aria-props` | `[ 1 ]` / `[ 1 ]` | Oxlint1.88.0 built-in | replaced-rule negative + valid control |
| `jsx-a11y/aria-proptypes` | `[ 1 ]` / `[ 1 ]` | Oxlint1.88.0 built-in | replaced-rule negative + valid control |
| `jsx-a11y/aria-unsupported-elements` | `[ 1 ]` / `[ 1 ]` | Oxlint1.88.0 built-in | replaced-rule negative + valid control |
| `jsx-a11y/role-has-required-aria-props` | `[ 1 ]` / `[ 1 ]` | Oxlint1.88.0 built-in | replaced-rule negative + valid control |
| `jsx-a11y/role-supports-aria-props` | `[ 1 ]` / `[ 1 ]` | Oxlint1.88.0 built-in | replaced-rule negative + valid control |
| `no-var` | `[ 2 ]` / `[ 0 ]` | ESLint10 / retained core | exact config/options; existing suite + representative fixture |
| `prefer-const` | `[2,{"destructuring":"any","ignoreReadBeforeAssign":false}]` / `[ 0 ]` | ESLint10 / retained core | exact config/options; existing suite + representative fixture |
| `prefer-rest-params` | `[ 2 ]` / `[ 0 ]` | ESLint10 / retained core | exact config/options; existing suite + representative fixture |
| `prefer-spread` | `[ 2 ]` / `[ 0 ]` | ESLint10 / retained core | exact config/options; existing suite + representative fixture |
| `react-hooks/config` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained hooks7.1.1 | exact config/options; existing suite + representative fixture |
| `react-hooks/error-boundaries` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained hooks7.1.1 | exact config/options; existing suite + representative fixture |
| `react-hooks/exhaustive-deps` | `[ 1 ]` / `[ 1 ]` | ESLint10 / retained hooks7.1.1 | exact config/options; existing suite + representative fixture |
| `react-hooks/gating` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained hooks7.1.1 | exact config/options; existing suite + representative fixture |
| `react-hooks/globals` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained hooks7.1.1 | exact config/options; existing suite + representative fixture |
| `react-hooks/immutability` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained hooks7.1.1 | exact config/options; existing suite + representative fixture |
| `react-hooks/incompatible-library` | `[ 1 ]` / `[ 1 ]` | ESLint10 / retained hooks7.1.1 | exact config/options; existing suite + representative fixture |
| `react-hooks/preserve-manual-memoization` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained hooks7.1.1 | exact config/options; existing suite + representative fixture |
| `react-hooks/purity` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained hooks7.1.1 | exact config/options; existing suite + representative fixture |
| `react-hooks/refs` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained hooks7.1.1 | exact config/options; existing suite + representative fixture |
| `react-hooks/rules-of-hooks` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained hooks7.1.1 | exact config/options; existing suite + representative fixture |
| `react-hooks/set-state-in-effect` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained hooks7.1.1 | exact config/options; existing suite + representative fixture |
| `react-hooks/set-state-in-render` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained hooks7.1.1 | exact config/options; existing suite + representative fixture |
| `react-hooks/static-components` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained hooks7.1.1 | exact config/options; existing suite + representative fixture |
| `react-hooks/unsupported-syntax` | `[ 1 ]` / `[ 1 ]` | ESLint10 / retained hooks7.1.1 | exact config/options; existing suite + representative fixture |
| `react-hooks/use-memo` | `[ 2 ]` / `[ 2 ]` | ESLint10 / retained hooks7.1.1 | exact config/options; existing suite + representative fixture |
| `react/display-name` | `[ 2 ]` / `[ 2 ]` | Oxlint1.88.0 built-in | replaced-rule negative + valid control |
| `react/jsx-key` | `[ 2 ]` / `[ 2 ]` | Oxlint1.88.0 built-in | replaced-rule negative + valid control |
| `react/jsx-no-comment-textnodes` | `[ 2 ]` / `[ 2 ]` | Oxlint1.88.0 built-in | replaced-rule negative + valid control |
| `react/jsx-no-duplicate-props` | `[ 2 ]` / `[ 2 ]` | Oxlint1.88.0 built-in | replaced-rule negative + valid control |
| `react/jsx-no-undef` | `[ 2 ]` / `[ 2 ]` | Oxlint1.88.0 built-in | replaced-rule negative + valid control |
| `react/jsx-uses-react` | `[ 2 ]` / `[ 2 ]` | local usage marker + TS parser | used JSX vs genuinely unused JS variable |
| `react/jsx-uses-vars` | `[ 2 ]` / `[ 2 ]` | local usage marker + TS parser | used JSX vs genuinely unused JS variable |
| `react/no-children-prop` | `[ 2 ]` / `[ 2 ]` | Oxlint1.88.0 built-in | replaced-rule negative + valid control |
| `react/no-danger-with-children` | `[ 2 ]` / `[ 2 ]` | Oxlint1.88.0 built-in | replaced-rule negative + valid control |
| `react/no-deprecated` | `[ 2 ]` / `[ 2 ]` | local ESLint10 React19 API guard | full legacy inventory, import/destructure/lifecycle + valid controls |
| `react/no-direct-mutation-state` | `[ 2 ]` / `[ 2 ]` | Oxlint1.88.0 built-in | replaced-rule negative + valid control |
| `react/no-find-dom-node` | `[ 2 ]` / `[ 2 ]` | Oxlint1.88.0 built-in | replaced-rule negative + valid control |
| `react/no-is-mounted` | `[ 2 ]` / `[ 2 ]` | Oxlint1.88.0 built-in | replaced-rule negative + valid control |
| `react/no-render-return-value` | `[ 2 ]` / `[ 2 ]` | Oxlint1.88.0 built-in | replaced-rule negative + valid control |
| `react/no-string-refs` | `[ 2 ]` / `[ 2 ]` | Oxlint1.88.0 built-in | replaced-rule negative + valid control |
| `react/no-unescaped-entities` | `[ 2 ]` / `[ 2 ]` | Oxlint1.88.0 built-in | replaced-rule negative + valid control |
| `react/require-render-return` | `[ 2 ]` / `[ 2 ]` | Oxlint1.88.0 built-in | replaced-rule negative + valid control |

## Operational verification and unresolved debt

Round2 witnessed support RED (`expected9 to be10`), ReactDOM.render guard RED after removing the incompatible plugins, all36 initial legacy negatives RED /5 modern controls passing, then an additional imported createReactClass alias RED. Implemented the scoped guard and observed GREEN. Additional parity fixtures are characterizations, not invented historical REDs. The initial Oxlint probe under ignored `.tools` returned no files and the initial unused-variable assertion named the disabled core rule; both were harness mistakes corrected before claiming behavioral evidence.

Final post-install frozen-lock execution:139 unit tests (8 files),23 real-MySQL integration tests (4 files),1 Chromium/MySQL/axe placeholder test pass; lint (both engines), TypeScript and Next production build pass. No test-schema recreation was needed, no development data was seeded, and no migration/auth code was changed. Full audit remains **8 findings:4 high,4 moderate**, exit1; production-only remains **4 moderate**, exit1. Removing the aggregate Next lint config reduces the reported high-package count by1 but **does not remediate the braces advisory**: direct Next plugin→fast-glob→micromatch→braces remains. Legacy Drizzle esbuild-kit deprecations and esbuild serving-API advisory remain; retain the M1 input/API restrictions and revisit triggers in the development runbook.

Owner: controller/foundation dependency maintainer. Mandatory review on any lint/React/TypeScript/Next package update, any guard/config/rootDir input change, an ESLint support-status change, and before release. The static support test pins the verified major and rejects the two unsupported plugin packages; it is not a substitute for future live upstream support checks. Independent Task1 re-review is required before progression.

## Sources

[1] https://eslint.org/version-support
[2] https://api.github.com/repos/oxc-project/oxc/releases/tags/oxlint_v1.88.0
[3] https://raw.githubusercontent.com/oxc-project/oxc/oxlint_v1.88.0/crates/oxc_linter/src/rules/react/require_render_return.rs
[4] https://oxc.rs/docs/guide/usage/linter/config.html
[5] https://raw.githubusercontent.com/jsx-eslint/eslint-plugin-react/v7.37.5/lib/rules/no-deprecated.js
[6] https://registry.npmjs.org/typescript-eslint/8.71.2
[7] https://registry.npmjs.org/eslint-plugin-react-hooks/7.1.1
[8] https://registry.npmjs.org/eslint-plugin-import-x/4.17.1
[9] https://registry.npmjs.org/@next/eslint-plugin-next/16.4.0
[10] https://registry.npmjs.org/eslint-plugin-react/7.37.5
[11] https://registry.npmjs.org/eslint-plugin-jsx-a11y/6.10.2
[12] https://registry.npmjs.org/eslint-config-next/16.4.0
