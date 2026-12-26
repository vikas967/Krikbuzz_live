# Krikbuzz Live

A real-time, mobile-first cricket match centre for an always-live simulated T20 match. It combines a React interface, an Express API, native WebSockets, persistent SQLite storage, predictive fan engagement and Groq-assisted match intelligence.

**Live demo:** https://krikbuzzlive-production-bc0a0da2.up.railway.app

**Repository:** https://github.com/vikas967/Krikbuzz_live

> This is a simulated cricket match with fictional players, not a real-world cricket data feed. The project was developed with AI assistance, documented in [AI_USAGE.md](AI_USAGE.md).

## Highlights

- Always-live demo match at approximately one delivery every two seconds.
- Sequenced ball storage, live scorecard, legal-ball overs, extras, wickets and run rate.
- Native WebSocket broadcasting and ordered replay after reconnect.
- JWT authentication, bcrypt password hashing and server-enforced fan/admin roles.
- Next-over predictions with duplicate protection, server-side locking, scoring and live leaderboard.
- Persistent fan chat, rate limiting and Groq-assisted moderation.
- Ask the Match: AI intent classification followed by deterministic calculation from stored match facts.
- Cached Groq-generated commentary templates selected from actual ball outcomes, with a deterministic fallback. AI generation never blocks the delivery transaction.
- Responsive React UI and a single deployed service serving frontend and backend.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript, Vite, CSS |
| Backend | Node.js 24+, Express |
| Realtime | Native WebSocket protocol using ws |
| Persistence | SQLite via node:sqlite, WAL mode |
| Security | JWT HS256, bcryptjs, server-side role checks |
| AI | Groq Chat Completions API, openai/gpt-oss-20b |
| Deployment | Dockerfile, Railway, mounted persistent storage |
| Testing | Node test runner, HTTP contract and WebSocket load tests |

## Quick start

Requirements: Node.js 24 or later, npm and Git.

Clone the repository or open the downloaded source folder.

```powershell
git clone https://github.com/vikas967/Krikbuzz_live.git
cd Krikbuzz_live
npm ci
npm run setup
npm run build
npm start
```

Open http://localhost:3000. The simulator and frontend start in the same process. The setup command generates a local JWT secret and development admin credentials and creates a private .env file without overwriting an existing one.

To enable the actual Groq integration, set GROQ_API_KEY and GROQ_MODEL in that private .env file, then restart. Without a key, deterministic Q&A, moderation fallback and commentary remain available. An invalid or unavailable provider can temporarily reject chat requests; ball delivery continues.

For separate frontend development, use two terminals:

```powershell
npm run dev
```

```powershell
npm run dev:client
```

Vite proxies /api and /ws to the backend on port 3000. The production build is served directly by Express.

## Environment

Copy .env.example or use npm run setup. Never commit .env, credentials or SQLite database files. Keep provider secrets on the backend; do not expose them through Vite variables.

| Variable | Description |
|---|---|
| HOST | 127.0.0.1 locally; 0.0.0.0 in the container |
| PORT | HTTP/WebSocket port, default 3000 |
| DATABASE_PATH | Local ./data/krikbuzz.sqlite; deployed /app/data/krikbuzz.sqlite |
| JWT_SECRET | Random secret of at least 32 characters |
| ADMIN_EMAIL, ADMIN_PASSWORD | Optional initial admin seed; use private strong credentials |
| SIM_INTERVAL_MS | Delivery interval, default 2000 |
| SIM_ENABLED | true by default; false disables the background simulator |
| GROQ_API_KEY | Optional Groq provider key; required for live AI functions |
| GROQ_MODEL | openai/gpt-oss-20b |
| DATABASE_URL, REDIS_URL | Reserved placeholders; PostgreSQL and Redis are not connected |
| VITE_API_URL, VITE_WS_URL | Optional separate frontend API and WS origins; leave unset for same-origin deployment |

## Test accounts

- Fan: register any new valid email and a password of at least eight characters from the website. A shared public account is not preseeded.
- Local admin: npm run setup prints a generated password for admin@local.test. Inspect your private .env locally if needed.
- Deployed admin: if required, set ADMIN_EMAIL and ADMIN_PASSWORD as private deployment variables. The API only grants admin access to seeded admin accounts. Do not disclose admin credentials in a public repository.

## API contract

Match id: **demo**. All POST bodies are JSON. Protected endpoints use the Authorization: Bearer <token> header. Over numbers in requests are one-based (1–20); innings are 1 or 2.

| Method and endpoint | Authentication | Input | Response |
|---|---|---|---|
| GET /api/health | None | — | {"status":"ok"} |
| POST /api/auth/signup | None | email, password, name | token, user |
| POST /api/auth/login | None | email, password | token, user |
| GET /api/matches | None | — | matches |
| GET /api/matches/:id/balls?since=0 | None | Last sequence | balls, ordered ascending |
| WS /ws?matchId=demo&since=0 | None | Last sequence | type:"ball", seq, ball fields |
| POST /api/matches/:id/predictions | Bearer | innings, over, bucket | prediction |
| GET /api/matches/:id/leaderboard | None | — | leaderboard |
| POST /api/matches/:id/chat | Bearer | text | message |
| GET /api/matches/:id/chat | None | — | messages |
| POST /api/matches/:id/ask | None | question | answer |
| POST /api/matches/:id/simulate | Admin bearer | optional outcome | ball |

Prediction buckets: 0-5, 6-10, 11+. Exact bucket earns 10 points and an adjacent bucket earns 3. A pick is locked as soon as the first delivery of its over begins, including a wide.

Additional WebSocket message types: chat and leaderboard. A ball payload includes commentarySource ("ai-template" or "rules-fallback") for transparency.

## API smoke tests (PowerShell)

```powershell
$base = 'https://krikbuzzlive-production-bc0a0da2.up.railway.app'
Invoke-RestMethod "$base/api/health"
Invoke-RestMethod "$base/api/matches"
Invoke-RestMethod "$base/api/matches/demo/balls?since=0"
Invoke-RestMethod "$base/api/matches/demo/leaderboard"
```

For a long-running match, use the latest known sequence instead of requesting the full history from zero.

## Testing

```powershell
npm run build
npm test
npm run test:load
```

The automated suite uses isolated databases and local ephemeral ports; it exercises the deterministic AI fallback when no provider key is set.

Observed verification on 26 December 2026:

| Check | Result |
|---|---|
| Production build | PASS |
| Local unit/contract tests | 11/11 passed |
| Local WebSocket test | 50 clients × 10 balls; 500/500 deliveries |
| Local maximum measured batch delivery | 25.1 ms |
| Local reconnect replay | 10 clients recovered three missed balls |
| Public HTTP health, matches, balls, leaderboard, HTML | PASS |
| Public WebSocket short test | 50 clients × 3 balls; 150/150 deliveries |
| Public maximum timestamp-to-receive delay | 197.4 ms (observed short test, not an SLA) |
| Public reconnect | Sequence 195 → 196, 197, 198, 199 in order |

See [TEST_REPORT.md](TEST_REPORT.md) for methodology, limits and unverified items.

## Feature status and known limitations

| Requirement | Status |
|---|---|
| M1 | Implemented: fan/admin auth, JWT, password hashing and admin checks |
| M2 | Implemented: sequenced demo, ball storage, score and legal-ball overs |
| M3 | Implemented: replay and fan-out; verified with local and short deployed 50-client tests |
| M4 | Implemented: prediction locks, uniqueness, completed-over scoring, live leaderboard. Partial final overs are not scored. |
| M5 | Implemented: chat and rate limit, local filter plus Groq classifier; fail-closed 503 on provider failures |
| M6 | Implemented in a quota-efficient form: cached AI-generated outcome templates plus fallback, and AI-assisted intent routing with backend facts. Not a fresh LLM generation on every ball. |
| M7 | Responsive UI with basic accessibility and error states; full automated cross-browser/a11y validation not completed |
| G1/G2 and bonus | Redis multi-instance scaling, innings AI summaries, PWA, push and voice not implemented |

Additional trade-offs: single Node process and SQLite writer; simulation simplifies some cricket rules; unbounded replay history must be optimized for long-running high-traffic deployment; localStorage bearer token and login/request throttling need further security hardening. The Groq free quota can affect Q&A and moderation, so provider availability is not guaranteed.

## Deployment

Dockerfile builds the React frontend and starts Express. The Railway service uses one instance, port 3000, and a volume mounted at /app/data for both SQLite and the commentary cache (configured by the project operator). Runtime secrets are supplied via Railway variables, not Git.

The trial and its 0.5 GB storage limit are not a guarantee of availability through 31 January. A continuous 2-second simulator produces approximately 43,200 records per day; monitor usage, database size, credit balance and service uptime. Arrange sufficient storage and an adequate hosting plan before relying on the locked submission URL. The persistent volume mounting configuration is operator-confirmed; production restart persistence has not been independently retested.

## Documentation

- [Architecture and scalability trade-offs](ARCHITECTURE.md)
- [AI integration and grounding](docs/AI_INTEGRATION.md)
- [Test report](TEST_REPORT.md)
- [Browser verification checklist](docs/VERIFY_UI.md)
- [AI assistance log](AI_USAGE.md)
