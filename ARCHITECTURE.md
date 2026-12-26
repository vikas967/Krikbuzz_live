# Krikbuzz Live — Architecture

## High-level system

```mermaid
flowchart TD
  Browser["React web client"] -->|REST: auth, predictions, chat, ask| API["Express API"]
  Hub["Native WebSocket hub"] <-->|Ordered ball, chat and leaderboard events| Browser
  Sim["2s simulator / admin simulation"] --> Tx["Delivery transaction"]
  API --> DB[("SQLite: users, balls, state, predictions, chat")]
  Tx -->|Commit sequence, state, points| DB
  Tx -->|Broadcast after commit| Hub
  API --> Q["AI intent router and moderation"]
  Q <-->|Constrained prompt and output| Groq["Groq LLM"]
  Q --> Facts["Deterministic stats and validation"]
  Facts --> DB
  Groq -. Asynchronous startup generation .-> Bank["Validated commentary cache"]
  Bank --> Tx
  DB --- Disk["Railway volume /app/data"]
  Bank --- Disk
```

The frontend and API share one origin. A single Node.js process runs the simulator, the REST API and the match hub. SQLite in WAL mode stores committed data; the configured persistent volume holds the database and commentary cache. The Dockerfile builds the React client before starting the server.

## Data model

| Table | Core fields / constraints |
|---|---|
| users | id, unique email, name, password_hash, role (fan/admin) |
| match_state | id, aggregate state_json including cycle, innings, runs, wickets, legal balls and last seq |
| balls | match_id + seq primary key, cycle, innings, over_no, delivery payload JSON |
| predictions | unique match_id + cycle + user_id + innings + over_no; bucket, nullable points |
| chat | id, match_id, user_id, text, created_at; user/time index |

A sequence is allocated from the persistent match state. BEGIN IMMEDIATE ensures the ball, score and any completed-over prediction points are committed together before broadcasting. Sequence numbers never intentionally reset at innings or match transitions. Match ID is demo. Over numbers in the prediction API are one-based.

## Scorecard and simulator

- The automatic match generates a delivery every approximately two seconds.
- The simulation advances runs, wickets, batter selection and legal-ball count, with wides and no-balls excluded from legal balls.
- Overs are displayed as completed overs and remaining balls, not decimal fractions. Run rate = runs × 6 / legal balls.
- Innings end after 120 legal balls, 10 wickets or a successful chase (second innings); the next cycle restarts the match while retaining the global sequence.
- Cricket rules are simplified: free hits, byes/leg-byes and detailed run-out rules are not comprehensively modeled.

## Ordered replay and real-time fan-out

1. The browser fetches a current snapshot and recent balls.
2. It opens /ws?matchId=demo&since=<last accepted seq>.
3. The hub reads and sends committed rows after since in ascending sequence order.
4. It adds the connection to the live subscriber set in the same synchronous JavaScript execution turn. The simulator cannot interleave its commit between replay and registration on this single instance.
5. Future balls are broadcast only after committing their database records.
6. The client remembers its highest accepted seq, ignores duplicates, and reconnects after network failure. Chat and leaderboard state refresh separately.
7. The hub uses heartbeat/pong checks and disconnects excessively buffered sockets so clients can reconnect and replay.

Large backlog replay currently loads rows into memory and sends them synchronously. This is correct for the tested scale but not an optimal approach for millions of stored balls.

## Predictions and leaderboard

The server identifies the next unopened over. A first wide locks the over just like a legal delivery because the first delivery has begun. The unique database constraint rejects duplicate predictions. A completed over is scored by summing runs including extras: exact bucket receives 10 points, adjacent bucket receives 3, other receives 0. Only unscored predictions are updated within the same delivery transaction. Leaderboard aggregates the current match cycle. A partial final over currently remains unscored; this is a documented limitation.

## Authentication and chat

Passwords are bcrypt-hashed, and JWTs expire after 24 hours. Signup always creates fans; the server looks up roles in the database rather than trusting client claims. Admin simulation is protected.

Chat is stored and broadcast only after moderation and rate checks. The initial rate check is five stored messages per ten seconds. The service checks the rate again after the asynchronous moderation await to limit races. A local abuse filter rejects obvious abuse; with a provider key Groq classifies other messages as exactly ALLOW or BLOCK. Abuse returns HTTP 422; a malformed or unavailable provider returns HTTP 503. Without a provider key, local moderation is the fallback.

Further production security improvements include stronger auth throttling, limiting concurrent and total moderation/ask requests, CSP and an improved token-storage design.

## AI grounding and latency isolation

### Commentary

On startup, the service asynchronously loads or generates an outcome-based bank (dot, single, two, three, four, six, wicket, wide, no-ball) using Groq. It accepts only bounded phrases containing the required event word and allowed vocabulary, and caches valid phrases to disk. When a ball is generated, the actual result selects the cached phrase. Player name and extra/batting runs are added from the authoritative ball data. If no validated phrase exists, deterministic commentary is used. Each ball stores commentarySource to distinguish the two cases.

No outbound model request happens inside the delivery transaction, so the scoreboard and WebSocket stream do not wait on AI. The cache is a quota-efficient trade-off, not fresh generation for each delivery. The vocabulary validator reduces unsupported claims but is not a full semantic verifier.

### Ask the Match

Groq classifies a question into TOP_SCORER, SCORE, RUN_RATE, WICKETS, TARGET or UNKNOWN. Only allowlisted labels are accepted. The actual answer is created by deterministic code querying/calculating from stored match state and balls. No generated SQL or model-generated numeric statistics are executed or displayed. Unknown or unsupported intent is refused. If the provider is unavailable, the deterministic keyword-based fallback answers supported requests. The scope is intentionally narrow; complex or ambiguous questions are unsupported.

### Moderation

The chat input is passed as untrusted data to a bounded classification prompt. Only exact ALLOW/BLOCK responses are accepted. The local filter runs first, and provider failures return an error rather than broadcasting unmoderated chat. The provider timeout is eight seconds. Model quotas, prompt injection resistance, and adversarial moderation need broader tests at production scale.

## What breaks first at 100,000 fans?

At one delivery every two seconds, 100,000 fans require approximately 50,000 outgoing ball messages per second on average, excluding pings, chat and leaderboard traffic. The single Node process, machine memory, socket limits and outbound bandwidth become bottlenecks. SQLite is single-writer and the synchronous database/replay workload can delay the JavaScript event loop. A long-running demo grows to tens of thousands of deliveries per day, and repeatedly replaying all history becomes expensive.

A production architecture would use:

- PostgreSQL and a transactional outbox for durable ball storage, indexed sequences and unique predictions.
- A single elected simulator leader per match.
- Redis Pub/Sub or a durable event bus to distribute committed events to horizontally scaled WebSocket hubs.
- Replay high-water mark, live-event buffering and deduplication to avoid gaps across instances.
- Atomic distributed rate limits, cached leaderboard, observability and bounded client queues.
- Background AI workers, budgets, quotas, validation and an explicit fallback strategy.
- Persistent storage capacity monitoring, backups and an adequate hosting plan.

These multi-instance improvements are a design proposal, not implemented in this release.

## Deployment trade-offs

The Railway single-instance Docker deployment uses a volume mounted at /app/data; this avoids the complexity of a separate database while demonstrating persistence locally and providing a durable mount target. The trial's credit and disk limits may be inadequate for uninterrupted availability until 31 January. The 50-client public test verified a short sample, not a sustained production-scale performance guarantee.
