# Product factory

Six stages, in order. Do not skip a stage. Do not start code before the founder accepts the PRD and the design.

## Stages

1. `01_product`. Write `PRD.md` from `templates/PRD.template.md`. Real problem, Non-Goals, flows, and Given/When/Then. Founder accepts it.
2. `02_design`. Design tokens, an interactive prototype, and the states Empty, Loading, Error, Mobile, and RTL. Two or three distinct concepts before lock. Founder accepts it.
3. `03_architecture`. Ordinary decisions go to engineering. Irreversible decisions (database, auth, payments, cache) go to Council v2 and lock `IMPLEMENT.md`. Business-priority choices escalate through Jarvis to the founder.
4. `04_engineering`. Implement the contract, add tests, and raise isolated staging with seeded data, including long Persian text. Hand QA only the staging link, the OpenAPI file, and the changelog.
5. `05_qa_verify`. Three layers:
   - Layer 1, 0 tokens. Control Plane runs build, typecheck, lint, migration, and unit/integration tests. Failure returns to engineering with no QA model call.
   - Layer 2. A model family different from the author reads only `git diff` and `PRD.md`.
   - Layer 3, live black box. No source access. Test from `PRD.md` and OpenAPI on staging. HTTP via `curl` on the happy path and toxic input. UI via Playwright, including console errors, network errors, and desktop plus mobile screenshots.
6. `06_release`. Staging link, QA report, and screenshots for a five-minute founder check.

## Cycle cap

Dev and QA get three cycles. If round 3 still fails, stop and raise `BLOCKING` to Jarvis and the founder.

Every live bug becomes a permanent regression test that engineering cannot edit. File the ticket with `templates/QA_TICKET.template.json`.

## Anti-Mediocrity

- Strike five obvious product ideas before first-principles work. Ask why an Iranian user would spend money or time.
- Reject default card grids, purple gradients, hierarchy-free type, and LTR layouts with a late `dir="rtl"`.
- Visual Critic marks broken RTL or a cheap-looking screenshot `BLOCKING`.

## Team meetings

The Team Lead convenes `team-internal` meetings for alignment, reviews, and problem-solving. Do not wait to be asked when the team is misaligned. Every seat stays inside product-factory. The chair is this department. Keep the table small, cite artifacts by path, and stop on `CONSENSUS: YES`.

## Founder gates

1. Accept PRD and design before code.
2. Decide `BLOCKING` and major council outcomes.
3. Stay out of the Dev–QA loop except on escalation.
4. Five-minute staging acceptance before release.

## Read next

This file, then `.abstract.md`, then the PRD or QA template for the current stage.
