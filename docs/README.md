# Listys documentation

Listys helps users build reusable shopping lists from receipts, shop from those lists, and review purchase history. Its
dashboard highlights known spending for the visitor's current month and recent visits by store.
This page is the documentation index and topic-ownership map. Requirements describe intended behavior;
the implementation reference describes repository evidence. Neither establishes production readiness.

## Start here

| Task                                                         | Canonical document                                                                                                                                                                                                               |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Set up the web app and find commands                         | [Root README](../README.md)                                                                                                                                                                                                      |
| Understand MVP users, journeys, and acceptance criteria      | [PRD v2](prd/PRD-v2.md)                                                                                                                                                                                                          |
| Understand the current product scope | [PRD v4](prd/PRD-v4.md) |
| Read the previous product direction | [PRD v3](prd/PRD-v3.md) |
| Read the earlier product definition                          | [PRD v1](prd/PRD-v1.md) — historical                                                                                                                                                                                             |
| See implemented features and unresolved gaps                 | [Implementation status](reference/implementation-status.md)                                                                                                                                                                      |
| Understand runtime boundaries, data flows, and security      | [Architecture](architecture/architecture.md)                                                                                                                                                                                     |
| Read the planned asynchronous receipt pipeline on AWS (not implemented) | [Receipt scanning pipeline plan](architecture/receipt-scanning-pipeline.md) |
| Find code and decide where new files belong                  | [Project structure](architecture/project-structure.md)                                                                                                                                                                           |
| Find REST routes, schemas, and compatibility behavior | [API v1 reference](reference/api-v1.md) and [conditional trip item edits in API v2](reference/api-v2.md) |
| Check business limits                                        | [Limits reference](reference/limits.md), derived from `src/lib/config/limits.ts`                                                                                                                                                 |
| Design or visually validate a component                      | [Design System](design/design-system.html), the only source of truth; gate, audit and DS rules in the [Design System workflow](contributing/design-system-workflow.md). Older design files are historical references. |
| Understand account, receipt, sharing and browser data        | [Privacy and data handling](privacy/taste-profile.md)                                                                                                                                                                            |
| Develop, verify, or submit changes                           | [Contribution guide](contributing/CONTRIBUTING.md)                                                                                                                                                                               |
| Deploy or recover service                                    | [Deploy runbook](runbooks/deploy.md), [incident runbook](runbooks/incidents.md) and the receipt pipeline runbooks: [dead letters](runbooks/receipt-dead-letters.md), [provider outage](runbooks/receipt-provider-outage.md), [budget](runbooks/receipt-budget-exhausted.md), [stuck receipts](runbooks/receipt-stuck.md) |
| Select skills and tools                                      | [Tooling and delegation](tooling-delegation.md)                                                                                                                                                                                  |
| Follow automated-contributor constraints                     | [AGENTS.md](../AGENTS.md)                                                                                                                                                                                                        |
| Read change history and commit conventions                   | [Changelog](../CHANGELOG.md) and [commit guide](git-commits.md)                                                                                                                                                                  |

## Scope and maintenance

- **MVP:** receipt capture/OCR, reusable lists and enrichment, shopping sessions, and history, governed by PRD v2.
- **Current scope:** [PRD v4](prd/PRD-v4.md) covers lists, store-scoped shopping, receipt capture and reconciliation,
  purchase dates, and receipt-backed spending. The [implementation reference](reference/implementation-status.md)
  records repository evidence and verification by feature.
- **Experimental:** shared lists, invitations, collaborators, and collaborative realtime shopping. The product owner
  confirmed on 2026-10-17 that these remain outside the MVP.
- **Planning:** `openspec/` holds specifications and planned changes; its local configuration uses `spec-driven`.
  Planning artifacts do not replace the PRD or establish that a feature shipped.
- **Architecture decisions:** records live in `architecture/adr/` ([receipt as unit of work](architecture/adr/0001-receipt-as-unit-of-work.md),
  [SQS and Lambda](architecture/adr/0002-sqs-and-lambda.md), [presigned POST](architecture/adr/0003-presigned-post.md),
  [model chain](architecture/adr/0004-gemini-model-chain.md), [quota and budget](architecture/adr/0005-quota-and-global-budget.md)).
  Add an ADR only for a real decision with recorded context, alternatives, and consequences.

Keep one owner per topic. Update its document when behavior changes and link to it elsewhere instead of duplicating
inventories. Preserve PRD history; create a new version only for a product revision, not technical reconciliation.

The November 2026 review used repository evidence. See the [audit findings](reference/implementation-status.md#audit-findings-and-follow-up)
for remaining work and verification scope.
