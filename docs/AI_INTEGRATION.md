# Exercise: connect a real LLM safely

This starter intentionally does not send requests to an LLM. It implements local deterministic fallback in server/ai.js. You must write and test the real adapter and document its behavior before claiming AI support. Choose one provider and verify its current documentation, rate limits and costs.

## Where to connect

- Put the API key only in .env (server-side GROQ_API_KEY); put the selected model in GROQ_MODEL. The endpoint/model should come from the provider's docs.
- Build a function that sends a structured JSON payload, sets a bounded timeout, handles HTTP failures, and returns a validated object.
- Start commentary work only **after** the ball transaction has committed and the ball has been broadcast. Add a new DB update keyed by match_id + seq and send a distinct WS event such as {type:"commentary",seq,text}. The client should merge the commentary by seq, not interpret it as another ball. Do not delay delivery or score.
- When no model response arrives, preserve the deterministic fallback. Do not call the fallback AI-generated.

## Grounded commentary

Input: exact stored delivery fields (batter, legal, batRuns, extraRuns, wicket, score), not untrusted chat or speculation. Ask for one short line, do not let the model add player identity, speed, location or any number not in the input. Prefer model-chosen phrasing from a verified set or validate every fact before accepting. Never invent ball telemetry.

## Grounded Ask the match

Convert user intent to a small allowlist of stats queries (top scorer, run rate, wickets, target, score; expand safely). Never execute generated SQL. Compute requested facts deterministically from stored balls; pass only those facts to an LLM for wording. Validate any numeric output against the exact authoritative facts; if invalid, use the deterministic answer. Unknown intent or insufficient data => explicit refusal. Tests should include prompt injection, fabricated numbers, ambiguous innings and ties.

## Moderation

A server-side classifier should return an allow/block decision according to a clear abuse policy, not free-form prose. Treat chat text as untrusted data. Validate the decision; block abuse with HTTP 422 before persisting/broadcasting. Set a timeout and define a conservative failure policy; keep rate limiting before expensive calls. The local regex is not adequate for production and will miss abusive language.

## Verification

- Add tests with mocked provider responses: valid, invalid, timeout, malformed JSON, invented stat and prompt injection.
- Add authenticated integration tests with a real key locally (do not commit it).
- Measure ball fan-out when the AI is deliberately slow; confirm scores and delivery are unaffected.
- Test the provider's sustained quota at one commentary per 2–3 seconds. Budget if needed.
- Log model and timing/accept/reject reasons without logging secret or personal data.
