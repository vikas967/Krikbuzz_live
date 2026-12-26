# Architecture (learning starter, single instance)

```mermaid
flowchart TD
  Browser[React browser] -->|HTTP REST| API[Express API]
  Browser <-->|Native WebSocket /ws| Hub[ws match hub]
  Simulator[2s timer / admin simulation] --> Delivery[Delivery transaction]
  API --> DB[(SQLite / persistent disk)]
  Delivery -->|Commit ball + state + points| DB
  Delivery -->|after commit| Hub
  API --> Grounding[Deterministic stats and moderation]
  Grounding --> DB
  Grounding -. Future async AI adapter .-> LLM[LLM provider]
```

## Data model

- users: id, unique email, display name, password_hash, role; signup always makes fan.
- match_state: match id and JSON aggregate (current cycle, innings, runs, wickets, legal balls and last sequence).
- balls: unique (match_id, seq); cycle, innings, one-based over, complete immutable JSON payload.
- predictions: unique (match_id, cycle, user_id, innings, over_no); bucket and nullable points.
- chat: match_id, user_id, text, created_at; indexed by user_id and timestamp.
- SQLite WAL mode; all delivery creation/scoring runs synchronously inside BEGIN IMMEDIATE. A sequence is allocated from persistent aggregate state, written together with the ball, and published only after commit. Never reset sequence on innings/match restart.

## Replay protocol

1. Client loads recent balls and current snapshot.
2. Client opens /ws?matchId=demo&since=<last accepted seq>.
3. A single event-loop callback reads and sends all rows with seq greater than since ordered ascending, then adds the socket to the live subscriber set.
4. Because the simulator's synchronous transaction and the replay-registration callback cannot interleave in this process, there is no replay/live gap. WebSocket preserves send order.
5. Browser ignores any message with seq <= lastSeq, reconnects after a short delay, and requests missed deliveries. Chat and leaderboard refresh separately on reconnect.
6. WebSocket heartbeat checks connection liveness, and clients with excessive buffered bytes are terminated so they can reconnect.

## Predictions

Prediction request is allowed for the next unopened over. If an over is already in progress (including a first wide), use the next over. Over numbers are one-based; cycle is server-selected. The unique database constraint rejects duplicate picks. Scoring on completion of six legal balls sums all delivery runs, including extras. Exact bucket = 10, adjacent = 3, other = 0. Points are updated only if null. Leaderboard is scoped to the current match cycle. Partial last overs remain unscored in this baseline; decide a policy and test it before submission.

## Ball rules

A T20 innings ends at 120 legal balls, 10 wickets, or successful chase. Wides and no-balls increment runs and seq but not legal balls. Score over notation is quotient.remainder, not a decimal. Run rate = runs × 6 / legal balls. Simulated batsmen and outcomes simplify real cricket rules. This is deliberately a simulated match with fictional player names, not real-world live scores.

## AI grounding

The local baseline does not use an LLM. server/ai.js implements rule-based commentary from a single ball, simple SQL-backed data selection and stat computations, and a limited local abuse-word filter. The actual asynchronous provider, AI moderation, validation and structured grounded Q&A are user exercises. See docs/AI_INTEGRATION.md.

## What breaks at 100,000 fans?

- Single Node event loop and one machine's socket/file-descriptor/memory limits; synchronous SQLite and a very large replay can delay fan-out.
- The server can only deliver as fast as the slowest resource; public network, browser scheduling, TLS, load balancer and upstream buffering differ from a localhost test.
- At one ball every 2 seconds, fan-out to 100,000 fans means roughly 50,000 outgoing ball messages/sec (excluding chat, ping and leaderboard).
- Synchronous SQLite + one process cannot coordinate multiple simulator writers. Multiple independent SQLite files would diverge.
- Stored replay history grows continuously. Replay of a huge backlog must stream or batch efficiently and queue concurrent events safely.
- Chat rate limiting becomes distributed; LLM rate quotas, timeouts and cost matter.

## Proposed production changes (not implemented)

1. PostgreSQL: transactional sequence allocation, unique constraints, durable outbox. Keep current snapshot; index (match_id, seq).
2. Exactly one simulator leader per match (lease/distributed lock); publish committed outbox events to Redis Pub/Sub.
3. Horizontally scaled WebSocket hubs. Subscribe before replay, buffer live events, replay DB up to high-water mark, deduplicate and drain buffered events in order.
4. Redis-backed atomic rate limiting and leaderboard cache; database remains authoritative.
5. Bound queues/backpressure; metrics on delivery latency, disconnects, missing sequences and retries. TLS and proper secrets.
6. Background LLM queue with immutable ball facts, strict schema, timeout, circuit breaker, fallback and cost controls. Never put LLM calls in the delivery transaction.

## Trade-offs

No standalone Redis/Postgres dependency means quick local setup and reproducible tests; it is not a claim of production scalability. Browser bearer token is stored in localStorage for simplicity; review XSS/CSRF exposure and stronger session design. This baseline prioritizes the mandatory contract and leaves integrations and deployment for you to finish and understand.
