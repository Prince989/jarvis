# Company guardrails

## Quota

- The Control Plane reads `agy usage --json` and enforces the budget Jarvis sets.
- Spend is cut by scheduling and pause, never by lowering a locked model.
- `shiadata` runs only inside its assigned window. At the ceiling: checkpoint and pause.
- P0 is the founder's live requests and active sessions.
- In the last 30 minutes of a 5-hour window, scavenging may use leftover quota. It does not unlock a paused `shiadata` run past its assigned budget.
- Emergency Fallback is one Free Tier `Hydrogen` call after Pro quota hits zero. It reports the cause. It runs no task.

## Anti-Mediocrity

- Product: strike five obvious ideas before first-principles work. Ask why an Iranian user would spend money or time.
- Design: two or three distinct concepts before lock. No default card grids, purple gradients, or LTR layouts with a late `dir="rtl"`.
- Visual Critic rejects broken RTL or a cheap-looking screen with `BLOCKING`.
- Marketing and content reject translated or empty motivational copy.

## Blocking alerts

Send every `BLOCKING` event on all three channels:

1. Telegram. Department, exact cause, link to the meeting room.
2. PWA push.
3. Red banner on the office character.

Causes include a council deadlock, QA round 3 still failing, a broken guardrail, unexpected quota exhaustion, and a required PRD or release approval.

## Founder profile

Do not edit `founder_profile/` during the day. Nightly consolidation may propose updates. The founder can view, edit, or delete any learned item.
