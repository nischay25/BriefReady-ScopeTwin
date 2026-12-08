# Phase 7 safeguards

## API behavior

`POST /api/analyze` returns an `analysis_token` signed over the exact source, requirements, and decisions. Forward it unchanged with `POST /api/scope-twin`. Missing or invalid signatures return HTTP 409 `analysis_unverified`. Previously saved unsigned analyses may need to be re-run. The server still checks original wording, requirement and decision links, and verifies the proposed pair semantically. Use one shared high-entropy `BRIEFREADY_HANDOFF_SECRET` (at least 32 bytes) across instances for continuity. By default, a random per-process secret invalidates older tokens on restart.

| Setting | Default | Behavior |
| --- | --- | --- |
| `BRIEFREADY_MAX_BODY_BYTES` | 524288 | Maximum HTTP body size for either model-backed endpoint, including streamed bodies. HTTP 413 on overflow. |
| `BRIEFREADY_REQUESTS_PER_MINUTE` | 60 | Shared per-client IP rate limit across both endpoints. HTTP 429 with `Retry-After`. |
| `BRIEFREADY_MAX_CONCURRENT` | 4 | Concurrent model-route requests per backend process. HTTP 503 with `Retry-After` when full. |

Limits run before JSON parsing and apply to both model-backed routes, including requests that return without calling Gemini. The upload budget is 10 seconds. Health bypasses these limits. Upstream deadline responses and transport timeouts return HTTP 504 `model_timeout`. Other transport connection failures return HTTP 502 `model_connection_failed`. User-facing errors omit provider diagnostic bodies and retain the pasted text.

## Editing behavior

**Update brief from review** adds a section with the latest ranked questions and any attested ScopeTwin answer, directly tied to its decision and exact evidence. Repeated updates replace the app-generated section if it is still intact at the end of the draft. Manually edited text stays intact. A recorded choice does not promote hypothetical requirements or change the confirmed checklist. Re-analysis prompts before replacing edited draft text.

## Deployment limits

Request counters and concurrency are per process. Public staging needs an edge limit, correct trusted-proxy configuration, Gemini quota controls, and shared signing settings if it uses multiple workers. The signature is an integrity check, with no user identity or replay protection. Provider semantic accuracy and prompt-injection handling still require live evaluation with safe inputs. Deployments and pushes remain separate, explicitly authorized work.

## Verification

The Phase 7 run passed 60 backend tests and 15 Playwright tests. Frontend lint, production build, and Python dependency consistency checks passed. Both live backend checks and the live browser check skipped because Gemini was unconfigured or the live mode was disabled. The running local frontend and health routes returned HTTP 200. A proxied sample analysis returned HTTP 503 `model_not_configured`, and an unsigned ScopeTwin submission returned HTTP 409 `analysis_unverified`.
