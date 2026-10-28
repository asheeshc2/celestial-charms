# Public keyword search follow-up

Verified 2026-10-29 (IST), on `feat/celestial-charms-initial-store`, based on `a23a9c32dcfce0a0c5a02c457ccb6a9c487befef`. Source-only change; not deployed.

## Change and scope

- `src/modules/catalog/public-queries.ts`: apply MySQL `LOWER` to both the name/description operands and their bound LIKE patterns. Keep trimming, parameter binding and the existing `%`, `_`, `!` literal escaping with `ESCAPE '!'`.
- `tests/integration/public-keyword-search.test.ts`: 12 real-MySQL regressions covering lowercase/titlecase/uppercase matching independently on name and description, whitespace trimming, exact result totals/slugs, draft/archived exclusion, literal wildcard/escape characters, and nonmatching decoys.
- `tests/e2e/public-keyword-search.spec.ts`: submit lowercase `amethyst` through the real header at 390px and 1440px; assert the `/shop` query, exactly one correct titlecase product link and no matching draft.
- No schema/collation migration, dependencies, ID/slug/category semantics, price/option predicates, query limits, auth, SMTP or flags changed. Known no-image contrast issue remains outside this task.

## Root cause and SQL safety

`search-followup-sql-probe.log` records installed MySQL 8.4.7, database/name/description collation `utf8mb4_0900_as_cs`, and unchanged binary ID/slug columns. Direct SQL returned `original_match=0` for titlecase text versus lowercase keyword and `folded_match=1` with LOWER on both operands.

Actual product indexes are PRIMARY, unique slug, and `(status, fulfillment_mode)`; name/description have no index. EXPLAIN on the same isolated fixture before/after folding used `product_publication_idx`, access type `ref`, estimated four rows, and `Using index condition; Using where; Using filesort` in both cases. The changed residual expression has a different selectivity estimate (36 versus 100). Folding adds per-row text processing; this is not a large-catalog performance benchmark. Existing contains matching already scans candidate text. No index, DDL or global collation change is needed for this fix.

## RED → GREEN evidence

All log names below are relative to this report's directory. Historical revamp evidence was not overwritten.

| Gate | Result | Evidence |
| --- | --- | --- |
| Clean pre-fix integration regression | 10 expected assertion failures, 2 titlecase controls pass | `search-followup-red-integration-retry.log` |
| Pre-fix header browser regression | 2 expected failures: 0 cards instead of 1 | `search-followup-red-browser.log` |
| Full integration suite | **221 passed / 20 files**, including all 12 new regressions | `search-followup-green-integration.log` |
| Full unit suite | **416 passed / 40 files** | `search-followup-unit.log` |
| Covering browser suite | **15 passed**, including both new header regressions | `search-followup-verified-browser.log` |
| ESLint + Oxlint | Exit 0, no warnings/errors | `search-followup-verified-lint.log` |
| TypeScript | Exit 0 | `search-followup-verified-typecheck.log` |
| Whitespace check | `git diff --check`, exit 0 | Terminal verification |

Browser coverage includes `catalog.spec.ts` (7), `navigation-review-fixes.spec.ts` (6), and `public-keyword-search.spec.ts` (2). The entire ordinary/captured-email browser suites and a production build were not rerun; no build/deployment was requested.

Final screenshots, visually inspected, show the active lowercase keyword and one titlecase product at both widths:

- `visual/search-followup-search-followup-verified/header-search-390.png`
- `visual/search-followup-search-followup-verified/header-search-1440.png`

These are local development-server screenshots, not deployed-preview acceptance. The Next development indicator is visible.

### Commands / isolation

All gates ran through `/root/.hermes/cache/scratch/navigation-run.py <fresh-log-basename> <command>`, which constructs a sanitized environment, uses the installed Node 24.21.0, and preloads the private-env exclusion guard. Vitest used the existing `envDir:false` wrapper configs, not `.env.local` autoload. The explicit guarded test configuration remained unchanged.

```text
node node_modules/vitest/vitest.mjs run --config .tools/retail-integration.config.ts tests/integration/public-keyword-search.test.ts
node node_modules/vitest/vitest.mjs run --config .tools/retail-integration.config.ts
node node_modules/vitest/vitest.mjs run --config .tools/retail-unit.config.ts
node node_modules/@playwright/test/cli.js test tests/e2e/public-keyword-search.spec.ts tests/e2e/catalog.spec.ts tests/e2e/navigation-review-fixes.spec.ts --output=.superpowers/sdd/2026-10-28-storefront-navigation-revamp/search-followup-verified-browser-results
npm run lint
npm run typecheck
```

Final browser run used `RETAIL_EVIDENCE_RUN=search-followup-verified`. Test database container labels/project/workdir and bindings were inspected before starting owned `mysql-test` (127.0.0.1:3318) and `mysql-restore` (127.0.0.1:3319). Existing helpers attest container/server identity before fixture mutation. Shared-schema integration and browser runs were serialized. Both owned containers were stopped afterward and read back as `exited`. No preview database reset/update, preview web restart/cutover, real email, or subagent was used. Existing `compose.yaml` changes and untracked private/legal/recovery documents were left untouched and excluded from the commit.

## Review

Self-review: the only production change is the parameterized keyword predicate; its surrounding publication AND and grouped name/description OR are preserved. Validation and escaping are unchanged, and the new fixture tests exercise actual query results rather than SQL source text. No credentials or debug probes are included in the code changes. Independent review is left to the parent; no subagent review was performed, as requested.

## Non-green attempts and remaining limits

- Initial RED integration run (`search-followup-red-integration.log`) had six 15-second timeouts in the name-field cases, plus five expected assertions and one passing titlecase control. No source/test/timeout change or manual database reset was used to obtain the clean RED rerun. The process inspection found no other Vitest/Playwright runner; a later SQL process probe showed only its own active query. The transient timeout cause is not established and is not claimed fixed.
- First post-fix browser run (`search-followup-green-browser.log`) had 13 passes and two failures in the new test's link locator: the product already appeared, but its actual accessible name starts with `View`. Corrected the test locator, not production code.
- An intermediate 15-pass run (`search-followup-final-browser.log`) reported hydration differences from Playwright's default caret-hiding screenshot styles. The new screenshot now follows the existing tests' `caret:'initial'` convention. Final 15-pass verification has no hydration mismatch; existing Next image/LCP suggestions remain.
- Vite emits its existing future native-config-loader extension warning. Integration logs include the expected simulated customer-mail-outage diagnostic; no real email was sent.
- The change uses MySQL's LOWER semantics, not new locale-specific/transliteration/accent-insensitive search. Production-size performance and deployed-preview acceptance remain separate gates for the parent.
