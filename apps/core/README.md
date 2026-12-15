# apps/core
NestJS Control Plane: 0-token scheduler, quota governor, and council state machine.
Boundary: deterministic enforcement of budgets, gates, and disk state. No LLM calls in the scheduling/governance loop (dispatches `agy-runner` and triggers Emergency Fallback only on quota exhaustion). No UI or image builds.
