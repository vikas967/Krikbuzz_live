# Krikbuzz Live — Verification Report

**Dates:** 25–26 December 2026

**Public deployment:** https://krikbuzzlive-production-bc0a0da2.up.railway.app

## Local automated tests

The final operator-provided Windows terminal output on 26 December 2026 shows Node.js v24.5.0, Vite 8.4.6 and these successful commands:

```text
npm run build
npm test
npm run test:load
```

- Production build: passed.
- Tests: 11 passed, zero failures.
- Test runner: local isolated fixtures with temporary SQLite databases and ephemeral ports; live LLM key is not required.

| Check | Observed result |
|---|---|
| Health, match list, signup/login, server-only roles | PASS |
| Ordered replay, live events, persistence after restart | PASS |
| Prediction lock on first wide, uniqueness, scoring and leaderboard | PASS |
| Chat broadcast, stored messages, moderation fallback, rate limit | PASS |
| Grounded deterministic stats and refusal | PASS |
| Automatic simulator | PASS |
| Built UI HTML and JavaScript assets served | PASS |
| Extras, legal balls, over notation, run rate | PASS |
| Bucket boundaries and adjacent-bucket scoring | PASS |
| Innings end, chase, next cycle, sequence never resets | PASS |
| Invalid wide and wicket outcome rejection | PASS |

### Local load test

| Metric | Observed |
|---|---:|
| Simultaneous clients | 50 |
| Balls per client | 10 |
| Delivery assertions | 500 |
| Maximum local batch receipt measurement | 25.1 ms |
| Mean local batch receipt measurement | 15.77 ms |
| Reconnected clients | 10 |
| Missed deliveries replayed per reconnect | 3 |
| Ordered replay | true |

The local harness uses a polling-based measurement and is not a public-network SLA.

## Public deployment verification — 26 December 2026

ChatGPT independently sent HTTP requests to the public Railway service and used real WebSocket clients.

| Check | Result |
|---|---|
| GET /api/health | HTTP 200, exact status ok |
| GET /api/matches | HTTP 200, match demo status live |
| GET /api/matches/demo/balls?since=123 | HTTP 200, ordered sequences 124–139 |
| GET /api/matches/demo/leaderboard | HTTP 200, valid leaderboard array |
| GET / | HTTP 200, HTML containing Krikbuzz Live |
| Commentary source on latest sampled ball | ai-template |
| Public WebSocket open and successive deliveries | PASS |

### Short public 50-client load test

| Metric | Observed |
|---|---:|
| Concurrent WebSocket clients | 50 |
| Shared live sequence sample | 171, 172, 173 |
| Balls per client | 3 |
| Received deliveries | 150/150 |
| Maximum server timestamp-to-receive sample | 197.4 ms |
| Maximum arrival-time spread across clients | 28.9 ms |
| All observed deliveries below 1000 ms | true |

Method: connect 50 public WebSockets, wait until all are connected, then capture three common subsequent live deliveries. Timestamp-to-receive depends on clock alignment, route and client environment. The arrival spread measures differences between clients for the same delivery. This was a short functional sample, not a sustained or 100,000-client benchmark.

### Public reconnection

A separate client received sequence 195, disconnected for approximately 6.5 seconds and reconnected with since=195. It received 196, 197, 198, 199 in order without a gap.

After the operator reported attaching the persistent volume, a subsequent public check returned {"status":"ok"} and demo seq 383. This confirms availability at that check, not persistence across a deliberately triggered restart.

## Manual AI and UI validation

- The operator demonstrated an actual Groq completion in a local terminal.
- The operator's screenshot showed the Ask the Match UI answering a top scorer question from stored data and later reported an unsupported-question refusal.
- The operator reported successful manual chat moderation checks.
- The actual provider model's accuracy, adversarial resistance and availability were not covered by the automated tests.
- Browser automation was unavailable in the original creation environment; the operator manually loaded the UI. A comprehensive independent cross-browser, mobile and accessibility audit remains unverified.

## Scope limitations

The public Railway trial may end before 31 January or run out of credits or volume capacity. Persistent volume attachment is operator-confirmed; storage retention after a public redeploy and long-term uptime require independent verification. The 50-client sample does not guarantee evaluator score, future latency, security, scale, or continuous availability. Cached AI templates are not fresh per-ball LLM generation. Redis scale-out, bonus features and full cricket-rule modeling remain unfinished.
