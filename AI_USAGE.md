# AI Assistance Log

## Scope and attribution

This project was developed with AI assistance. This log is intended to transparently document which parts were generated or guided by ChatGPT and which actions the project operator carried out. It does not claim independent authorship of AI-generated code.

| Stage | AI assistance | Project operator actions |
|---|---|---|
| Initial starter | ChatGPT generated the project structure, React UI, Express API, SQLite schema, simulation, authentication, WebSocket replay, predictions, chat fallback, tests and initial docs. | Downloaded and installed the starter, configured local environment, ran it and reviewed the UI. |
| AI integration | ChatGPT proposed and supplied example code for Groq HTTP adapter, allowlisted question intent routing, moderation and cached commentary, plus troubleshooting instructions. | Created Groq key privately, edited project files locally following the guidance, configured model and ran provider smoke tests. |
| QA | ChatGPT ran the initial isolated local suite and WebSocket harness and later executed public HTTP/realtime smoke tests. | Executed the final local automated tests and 50-client load harness; manually exercised chat and Ask the Match. |
| Deployment | ChatGPT explained Dockerfile, environment configuration, persistent volume and hosting limitations. | Created and pushed public repository, configured Railway runtime variables, deployed website, generated public domain and reported attaching volume. |
| Documentation | ChatGPT drafted updated README, architecture, test report, AI documentation and this log using observed code and test results. | Reviews and commits the final documentation; must verify and understand the implementation before submission. |

## AI features inside the application

- Groq API, openai/gpt-oss-20b, with an eight-second request timeout.
- Startup generation of constrained outcome-based commentary templates; validated cache is combined with stored ball facts. Missing/invalid output falls back to deterministic commentary. No per-ball fresh LLM call.
- Allowlisted question classification with deterministic retrieval/calculation of authoritative match statistics. Unsupported questions are refused.
- Local abuse filter plus Groq ALLOW/BLOCK moderation when configured. Invalid responses or provider failure can return HTTP 503 on chat.
- Provider keys and signing secrets belong only in private .env or deployment environment variables.

## Verification and limitations

Real provider connectivity was manually demonstrated in the local development environment. The public ball API returned commentarySource=ai-template during the short deployment check. Automated tests cover the local deterministic fallback rather than live model accuracy; comprehensive model, prompt-injection and moderation adversarial tests are not complete. See TEST_REPORT.md for actual measured results.

Redis multi-instance scaling, AI innings summaries and bonus features have not been implemented. The project operator is responsible for validating the competition's authorship and AI-use rules and providing an accurate account of their own contributions.
