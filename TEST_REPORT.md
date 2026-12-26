# Local verification report

Environment: Node.js 24.24.0, npm 11.21.3, SQLite via node:sqlite, localhost. Date: 25 December 2026.

Commands executed successfully:
- npm run build (TypeScript checked and Vite production build)
- npm test (11 tests passed; 0 failed)
- npm run test:load (50 local WebSocket connections)

## Observed automated checks

| Test | Observed |
|---|---|
| Auth + health, match list, login, admin restriction | PASS |
| Ordered replay, persisted sequence after restart | PASS |
| Prediction uniqueness, lock on wide, completion scoring | PASS |
| Chat broadcast, persistence, local word filter, rate limit | PASS |
| Grounded deterministic questions/refusal | PASS |
| Automatic simulator | PASS |
| Built frontend HTML and JS asset served | PASS |
| Legal balls, extras, rate | PASS |
| Bucket boundaries and neighbor scoring | PASS |
| Innings/chase/cycle transition | PASS |
| Invalid wide/wicket outcome rejected | PASS |

Load harness output from verified run:
- 50 clients, 10 balls each; 500 delivery assertions.
- Maximum local batch delivery measurement: 7.77 ms; mean: 6.32 ms (polling-based, local test).
- 10 clients disconnected and reconnected, each recovered three missed balls; subsequent live delivery checked in order.
- Result: passed.

## Not verified / unfinished

- Browser smoke test was attempted but Chromium executable was missing; no claim about visual or interaction pass. Built static assets did pass serving test. Use docs/VERIFY_UI.md.
- Real LLM commentary, moderation and Q&A; local rules only.
- Public URL and uptime, real network latency, 100,000 fans, 2-instance Redis scaling, full cricket rules and deployment security.
- Bonus features.
- Evaluator score: unknown; passing these tests cannot guarantee a competition score.
