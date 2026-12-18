# Contributing

Use the [root setup guide](../../README.md) for development. [PRD v2](../prd/PRD-v2.md) governs the MVP; collaboration
is experimental. [AGENTS.md](../../AGENTS.md) owns engineering constraints and the
[project structure](../architecture/project-structure.md) owns placement rules. For visual work, use the canonical
[Design System](../design/design-system.html); older design files are historical references. UI changes also pass the DS gate (`$appds-gate`) described in the
[Design System workflow](design-system-workflow.md).

## Verification before a PR

```bash
pnpm lint
pnpm typecheck
pnpm test:ci
pnpm check:native-props
pnpm verify:limits-reference
pnpm build
```

`pnpm test` starts Vitest watch mode. `pnpm test:critical` covers actions, API routes, lib, stores and utilities.
Vitest uses the Node environment and includes `src/**/*.test.ts`; component-named tests do not establish rendered
browser coverage. Inspect their assertions before claiming UI validation. `pnpm check:native-props` runs the
"shadcn-native first" source scan, which is kept out of the default suite.

Run corresponding tests for modified features. Add a test only when it meets the AGENTS.md test gate (data loss/leak,
wrong money, state/concurrency guarantee, repeated bug, core user journey); missing coverage alone is not a reason.
Third-party code (external libraries and the framework) is never tested, and appearance (classes, colours, sizes,
icons, static copy) is not asserted in tests. Appearance changes also require local Chrome DevTools
inspection and mobile/desktop screenshots against the relevant sections of the Design System HTML. Documentation-only
changes need link, evidence, terminology, command and diff checks; they do not require a new browser test.

## Playwright boundary

### QA account

Use `QA_USER_EMAIL` and `QA_USER_PASS` from your ignored local `.env` whenever a manual check or a test signs in as the
designated QA user. Make sure the account exists in the test environment you are using. Keep the values out of code,
fixtures, logs and screenshots. Tests for registration or isolation between users use their own fixtures.

Playwright's harness loads `.env.test.local`. For an authenticated E2E check that needs the QA account, supply the two
QA variables to the test process from your local `.env` and use the loopback Supabase configured for the suite.

### Running Playwright

The intended suite entry point is `npx playwright test` (also `pnpm test:e2e`), with interactive checks through
Playwright CLI. The tracked configuration loads `.env.test.local`, uses Chromium, and starts its own `next dev` on the port of `E2E_APP_URL` against the loopback `E2E_SUPABASE_*` inputs; it never reuses a running server. The harness guards run with `pnpm test:e2e:helpers`.

For a separate manual verification server, set `E2E_NEXT_DIST_DIR` to a directory beneath `.next` and choose a free port so its build lock does not conflict with the normal development server. Supply both `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the local `E2E_SUPABASE_*` inputs; changing only the URL can leave Realtime using a key from another project.

Some targeted browser scenarios have run against local Supabase. See the [trip autosave verification](../../openspec/changes/archive/2026-11-08-reliable-active-trip-autosave/verification.md).
The full legacy suite remains blocked for routine verification while its specs still use table-wide reset helpers. The
global teardown performs no reset. Follow the [E2E setup](../../e2e/README.md) for loopback-only credentials and isolated fixtures.
Never reset shared data, target production, embed
default credentials, mock Supabase in E2E or run destructive migrations through tests. See the
[audit finding](../reference/implementation-status.md#audit-findings-and-follow-up).

Existing tracked `e2e/` and `scripts/` files remain versioned although `.gitignore` matches those folders. Check tracking
explicitly when adding infrastructure: new files there may be silently ignored.

## Git and review

- Use `feat/`, `fix/`, `chore/` or `hotfix/` branches and Conventional Commit PR titles.
- Describe the problem, resulting behavior, verification and limitations. Link an issue when one exists.
- `pre-commit` invokes lint-staged then the critical suite; `pre-push` invokes typecheck. Local hooks are not proof of CI.
  No tracked `.github/workflows` pipeline was found in this audit.
- Follow the repository secret-scan requirement before committing. No dedicated scanner command/configuration was
  found; identify the approved scanner instead of claiming that check passed. Never print secret values.
- Update the canonical documentation owner in the same change; see the [index](../README.md).

Bug reports need reproduction steps, expected/actual behavior, environment and redacted evidence. Keep real receipts,
signed image URLs, invite tokens, cookies and credentials out of public issues.
