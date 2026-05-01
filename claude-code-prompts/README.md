# Claude Code Prompts — How to use

These prompts let you build the full Arthlogic platform by feeding
Claude Code one phase at a time. Each phase prompt is **self-contained**
but assumes Claude has read the relevant `docs/*` files.

## How to run a phase

1. Open Claude Code in the repo root (`autotrade-platform/` will be
   created by Phase 1; until then, in this planning repo).
2. **Always paste `00-master-context.md` first** at the start of every
   new Claude Code session. It establishes the engineering rules and
   pointers to the docs.
3. Paste the phase prompt (e.g., `phase-01-monorepo-infra.md`).
4. Let Claude Code execute end to end. It will stop at the end of the
   phase and wait for confirmation.
5. Review the diff. Run `make up` and `make test`. Fix any issues.
6. Commit + tag (e.g., `phase-01-complete`).
7. Move to the next phase.

## Phase order

| # | File                                          | Output                     |
| - | --------------------------------------------- | -------------------------- |
| - | `00-master-context.md`                        | Establishes rules          |
| 1 | `phase-01-monorepo-infra.md`                  | Monorepo + Docker compose  |
| 2 | `phase-02-auth-user.md`                       | Auth + user services       |
| 3 | `phase-03-risk-engine.md`                     | Risk engine                |
| 4 | `phase-04-order-management.md`                | OMS                        |
| 5 | `phase-05-broker-integration.md`              | Zerodha adapter            |
| 6 | `phase-06-strategy-engine.md`                 | Python strategy engine     |
| 7 | `phase-07-backtesting-engine.md`              | Python backtester          |
| 8 | `phase-08-portfolio-notif-billing.md`         | Portfolio + notif + billing|
| 9 | `phase-09-frontend-web.md`                    | Web app (Next.js)          |
| 10| `phase-10-admin-compliance.md`                | Admin/compliance console   |
| 11| `phase-11-deployment-aws.md`                  | AWS production deploy      |
| 12| `phase-12-mobile-app.md`                      | React Native mobile        |

## Resuming after a break

When you come back to a half-built repo and start a fresh Claude Code
session:

1. Paste `00-master-context.md`.
2. Tell Claude Code: *"We are at the end of Phase N. Read `PHASE_LOG.md`
   and the repo state, summarise back to me what you see, and then
   await the next phase prompt."*
3. Paste the next phase.

## Tips that have worked well

- **One phase per PR.** Don't merge half-built phases.
- **Trust but verify.** Always read the diff. Bias toward keeping
  small surface areas reviewable.
- **Don't skip tests.** Tests are non-negotiable in fintech.
- **Re-derive any constants from docs.** If Claude wrote 10% somewhere,
  ask "where is this from?" If the answer isn't a doc, push back.
- **Compliance changes are not engineering changes.** Don't let Claude
  invent legal boilerplate; pull text from `docs/05-compliance-sebi.md`
  or from counsel-of-record.

## When you change scope

If a doc changes (e.g., new strategy, broker added, posture decision
made):

1. Update the relevant `docs/*.md` file.
2. If the change affects already-shipped phases, write a follow-up
   prompt in this folder named `update-NN-<topic>.md`.
3. Run that prompt as you would a phase prompt.
