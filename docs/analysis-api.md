# Phase 2 analysis API

`GET /api/health` remains a local process health check. `POST /api/analyze` takes a JSON object with one `original_request` string and returns the existing [Brief contract](brief.schema.json). The backend preserves the source verbatim, including whitespace and line endings. It rejects blank requests, non-string values, extra fields, and requests longer than 12,000 characters.

## Evidence Lock

1. The backend sends source text as JSON data to the server-side Gemini SDK with a separate extraction instruction and a Pydantic-derived response schema. Candidates identify a deliverable, feature, constraint, deadline, or responsibility.
2. The backend requires every proposed quote on a stated candidate to be nonblank and an exact substring of the unchanged source. Missing fields must have an empty quote list.
3. A second structured call independently checks whether the supplied quotes support the claim and whether the full request makes it vague or contradictory. The backend validates one assessment per eligible candidate and rejects incomplete or malformed responses.
4. The backend builds the brief. Only explicit, semantically supported deliverables become checklist entries. Literal quotes alone never confirm a claim. Ambiguities and conflicts retain exact evidence. Unsupported, uncertain, and invalidly quoted candidates appear as Missing review items with a neutral description and a separately labeled unverified `review_candidate`. `review_reason` distinguishes these from a genuine missing field. Irrelevant material is omitted. Unresolved decisions use `To be confirmed.` and each clarification question links to a decision ID.

The backend derives IDs from validated content so reordering equivalent output preserves links. Deliverables link to verified requirement IDs, decisions link to their requirements, and questions link to decisions. The new requirement fields are optional in the shared schema so existing Phase 1 briefs still validate.

### Requirement relationships

An optional `relationships` array records `requires`, `missing_prerequisite`, and `contradicts` links. Dependency edges point from the dependent requirement to its prerequisite. A contradiction carries either `supported` or `potential` certainty. The existing verification call proposes links between assessed candidates. The server accepts up to 24, validates the final IDs and exact, owned quotations, and removes duplicates. A Missing target has no quote of its own. An unsupported relationship does not invalidate otherwise valid analysis.

A supported contradiction keeps both sides open for client review and removes conflicting deliverables from the confirmed checklist. A potential conflict opens a clarification decision while preserving the initial classifications. Conflicts and missing prerequisites reference the associated open decision. Legacy briefs may omit the array. The ScopeTwin handoff still signs the original text, requirements and decisions using the existing signature format.

## Provider failures

Adaptive follow-ups use the existing signed [ScopeTwin endpoint](scope-twin.md#round-3-adaptive-clarification).
Client-confirmed scope is a browser-side projection. It does not modify what
`POST /api/analyze` verified against the original request.

Errors return `{"detail":{"code":"…","message":"…"}}`. Validation and provider errors omit the source, key, and raw model response.

| HTTP | Code | When |
| --- | --- | --- |
| 422 | `invalid_request` | Invalid JSON input or source text |
| 408 | `request_upload_timeout` | Incoming upload deadline exceeded |
| 409 | `analysis_unverified` | ScopeTwin handoff has no valid signature |
| 413 | `request_too_large` | HTTP body exceeds the backend limit |
| 429 | `request_rate_limited` | Local per-client limit across model routes |
| 429 | `model_quota` | Gemini quota or rate limit |
| 502 | `invalid_model_output` | Invalid structured response, unfinished candidate, or incomplete verification |
| 502 | `model_request_rejected` | Gemini rejected the request, for example because the model ID or schema is unsupported |
| 502 | `model_unavailable` | Gemini upstream failure |
| 502 | `model_connection_failed` | Gemini connection could not be established or was interrupted |
| 503 | `model_not_configured` | Backend key or model environment variable is absent |
| 503 | `model_credentials` | Gemini rejected credentials or permissions |
| 503 | `request_busy` | Local model-route concurrency is full |
| 504 | `model_timeout` | Gemini request exceeded its timeout |

The SDK allows up to two attempts for transient provider errors, with a 12-second transport timeout and a 26-second overall deadline for each structured call. Quota errors fail immediately. A successful structured call validates that the configured model accepts that schema for the request. Provider failures produce an explicit API error.

## Limitations

- Gemini can miss ambiguity, contradictions, or prompt injection. The verifier shares the configured model with the extractor and can repeat its mistakes. Treat briefs as drafts for human review.
- Content-based IDs are stable for equivalent extracted content. Changing the source, selected quotes, or generated description can change IDs.
- The backend creates an initial clarification question per unresolved decision and assigns equal initial decision weights. The browser [prioritizes questions](decision-tools.md) by unresolved decision coverage and allows local weight overrides. Questions may carry optional `conditional_decision_ids` alongside direct `decision_ids`. The optional [ScopeTwin endpoint](scope-twin.md) returns hypothetical comparisons separately from the original analysis.

## Development verification

On December 5, 2026, the Phase 1 baseline passed all three backend tests and the frontend build. The Phase 2 run passed 32 tests with two dependency deprecation warnings. The mocked checks exercised both structured calls through the official SDK, Evidence Lock, API validation, quota handling, retries, and timeouts. The live test skipped because the backend process had neither a configured Gemini key nor model ID. The regenerated TypeScript contract, frontend build and lint, and Python dependency check all passed.
## Analysis language

Analysis accepts optional `output_language` values `en`, `hi`, `te`,
`ta`, and `auto`. The response records the resolved output language and
detected source language. Automatic selection checks supported Indic
scripts and falls back to English. The original request and locked evidence
stay verbatim. A question can include a separate `source_prompt` when a
supported source language differs and source evidence exists.

Send the analysis response's resolved `output_language` back with every
ScopeTwin request. ScopeTwin accepts only concrete languages. The signature
binds non-English locale values. Existing English handoffs continue to
verify with the default language and the same signing key.
