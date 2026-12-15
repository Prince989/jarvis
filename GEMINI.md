# GEMINI.md — Engineering rules for jarvis-os

These rules apply to every task in this repository. They override convenience and speculative "improvements."

## Code

- Write boring, explicit, human-readable code. Name the domain concept directly. Prefer a straight function over a clever abstraction, generic helper, or framework wrapper.
- TypeScript stays strict. Keep `strict` and `noUncheckedIndexedAccess` enabled in `tsconfig.base.json`. Do not use `any`. Do not silence the checker with casts or `@ts-ignore` / `@ts-expect-error` unless a one-line comment states the invariant that makes it safe.
- Every exported function has an explicit return type.
- Keep each file at or under about 200 lines. Split by domain and responsibility (vertical slice / modular monolith).
- Do not add speculative code, unused helpers, placeholder implementations, or dependencies the current task did not ask for.
- Never hardcode secrets, tokens, API keys, or credentials. Read them from the environment at the boundary that needs them, and never log them.

## shiadata

- Never downgrade `shiadata` below `Hydrogen (High)`. Do not change its model, lower its effort, or route that work through a cheaper model to save quota. Spend is managed by scheduling and budgets.
- Never alter `shiadata` Verbatim Evidence rules: their wording, scope, or exceptions. Do not paraphrase, trim, or rewrite verbatim evidence.

## Boundaries

- `apps/core` — NestJS Control Plane. 0-token scheduler, quota governor, council state machine. No LLM calls in the scheduling/governance loop (dispatches `agy-runner` and triggers Emergency Fallback only on quota exhaustion).
- `apps/office-ui` — PWA / interactive virtual office. Presentation and client interaction only.
- `packages/shared` — TypeScript contracts, schemas, and event types. No services and no I/O.
- `docker/agy-runner` — Isolated Linux Docker runner for the `agy` CLI. No Control Plane logic.
- `workspaces` — ICM disk memory, department skills, guardrails, and task pipelines. No application code and no secrets.
- Runtime state belongs under `workspaces/**/_runtime/` and stays gitignored.

## After every task

Close with a concise walkthrough:

1. Files created or modified.
2. Why each file exists.
3. How to verify the result.

Do not start the next roadmap step in the same task.
