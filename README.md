# BriefReady + ScopeTwin

## Language preferences

Open **Language** in the header to switch the whole interface and analysis to
English, Hindi, Telugu, or Tamil. One setting controls both labels and analysis.
Changing the language translates the request text and, if a brief is open,
analyzes it again in the new language. An edited draft and recorded decisions
are replaced by the new analysis; saved scope versions stay. When you click
**Analyze request** with Hindi, Telugu, or Tamil selected, the app translates the
request first and then analyzes it. The choice is stored in this browser.
Evidence uses the wording that was analyzed, and technical component names stay
canonical. ScopeTwin uses the language from the signed analysis. The API still
accepts `auto` to detect the source language.

Team Omni · CodeAstra India 2026 Round 2 · December 7, 2026 at 11:59 PM IST

BriefReady turns ambiguous client requests into evidence-backed draft briefs. The frontend supports request intake, evidence review, confirmed deliverables, clarification questions, and draft editing. For consequential ambiguities, ScopeTwin compares hypothetical workflows, the Scope Impact Analyzer compares technical components, and the Minimum Question Engine prioritizes open decisions.

See the [AI assistance record](docs/ai-assistance.md) for how Team Omni used Codex and Freebuff.

## Hosting

- [Public website on Vercel](https://briefready-scopetwin.vercel.app/)
- [Backend health on Render](https://briefready-scopetwin-us-api.onrender.com/api/health)

The [Oregon Render Blueprint](render-oregon.yaml) defines a Free Python web service from
`main` and uses `/api/health` for health checks. Enter `GEMINI_API_KEY` and
`GEMINI_MODEL` in Render. The Blueprint generates a persistent signing secret
so analysis handoffs remain valid across instance restarts.

Use `frontend` as the Vercel project root, select Vite, and set Node.js to
24.x. The [production rewrite](frontend/vercel.json) forwards `/api/*` to the
[Oregon Render backend](https://briefready-scopetwin-us-api.onrender.com/api/health).
This keeps browser requests same-origin, so FastAPI does not require CORS
headers for the hosted frontend. Gemini credentials belong only in Render.
On the free tier, Render can take about a minute to wake after inactivity.

## Local setup

Use Python 3.11 or later and Node.js 24 with npm. Run these PowerShell commands from the repository root.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt
npm.cmd --prefix frontend ci
``

Start FastAPI in one terminal.

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

Start Vite in another terminal.

```powershell
npm.cmd --prefix frontend run dev
```

Open [http://localhost:5173/](http://localhost:5173/) or the URL printed by Vite. The page reports whether FastAPI responds through the Vite proxy. The proxy defaults to `http://127.0.0.1:8000`. An ignored root `.env` can override `BRIEFREADY_API_TARGET`. The health endpoint works without Gemini credentials.

## Configure Gemini

Choose an available model ID from the [Gemini structured output documentation](https://ai.google.dev/gemini-api/docs/structured-output). Set `GEMINI_API_KEY` and `GEMINI_MODEL` in the ignored project-root `.env`, or set both in the PowerShell terminal where you will start FastAPI. Process settings take precedence. Restart FastAPI after changes. To use the masked PowerShell option:

```powershell
$env:GEMINI_MODEL = Read-Host 'Gemini model ID'
$geminiSecret = Read-Host 'Gemini API key' -AsSecureString
$env:GEMINI_API_KEY = [System.Net.NetworkCredential]::new('', $geminiSecret).Password
Remove-Variable geminiSecret
```

Keep credentials in the backend process environment or the hosting provider's secret settings. Leave the corresponding example value blank. The API sends request text to Gemini, so use content you have permission to share with the provider.

## Analyze a request

`POST /api/analyze` accepts JSON with an `original_request` string of 1–12,000 characters containing at least one non-whitespace character. Send a synthetic request like this after starting FastAPI.

```powershell
$body = @{ original_request = 'Deliver a venue guide as a PDF. The client will provide the photos.' } | ConvertTo-Json
Invoke-RestMethod -Uri 'http://localhost:8000/api/analyze' -Method Post -ContentType 'application/json' -Body $body
```

See the [analysis API contract and Evidence Lock design](docs/analysis-api.md) for response fields, error codes, and limitations. FastAPI serves interactive OpenAPI documentation at `/docs`.

## Try the browser workflow

1. Configure Gemini and start both servers. Select **Use example** or paste a nonconfidential request, then select **Analyze request**.
2. Compare the original wording with the classifications and evidence quotations. Toggle any confirmed deliverable. Open deliverables stay in a separate list.
3. Use **Copy questions** to copy the backend's clarification questions. Edit the project brief and use **Copy brief**. Edited copies are labeled as user-edited drafts.
4. Reload the same tab to verify that the request, review, checklist, and draft persist. **Reset draft** restores the generated text. **Clear session** removes everything saved by BriefReady in that tab.

The analysis opens in a workspace with a persistent sidebar: Overview, Requirements, ScopeTwin, Scope Impact, Client Questions and Final Brief. One section is shown at a time while the others stay mounted, so checklist ticks, draft edits, ScopeTwin choices and question weights survive both navigation and a refresh of the same tab. Switching sections never calls Gemini. Inside the sidebar, the arrow keys and Home/End move between sections; on tablet and phone widths the same navigation becomes a sticky horizontal bar.

For ScopeTwin, analyze a request such as “Build a class booking site. We have not decided if bookings are confirmed immediately or reviewed by staff first. Do not accept online payments.” Choose **Compare possible workflows** in the review. Compare the hypothetical screens, workflows, and deliverables. Select your assessment and, after checking with the client, enter their clarification or a reference, check the explicit confirmation box, and record it. [ScopeTwin API and limitations](docs/scope-twin.md)

After ScopeTwin returns a pair, the **Scope Impact Analyzer** summarises both readings with proportional complexity bars, names the components that move the score, and explains the trade-off in plain language before the expandable component table. Common, added and removed components are colour-coded and counted, the table groups them by category, and links return to the matching ScopeTwin interpretation or the ranked clarification question. In **Clarification questions**, use **Adjust decision importance** to rerank the list. Recording that the client explicitly chose A or B removes the resolved decision from the ranking. You can copy a question or the complete ranked list. [Scoring and ranking details](docs/decision-tools.md)

Use **Update brief from review** to add the current prioritized questions and any recorded clarification with its decision ID and exact evidence. The update preserves manual edits. Re-analysis asks before replacing an edited draft. Analyses saved before Phase 7 may need re-analysis before opening a new ScopeTwin comparison. [Phase 7 safeguards](docs/stabilization.md)

If Gemini is missing or fails, the form shows the error and keeps your text for retry. The app stores workspace data in Session Storage. Reanalyzing successfully replaces the review, draft, and checklist with the new result.

## Checks and schema generation

```powershell
Push-Location backend
..\.venv\Scripts\python.exe -m pytest
Pop-Location
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend run lint
```

The default Pytest run uses mocked Gemini responses and transport. Run the opt-in live test from the same terminal as your Gemini settings. It sends a short synthetic request and consumes Gemini quota.

```powershell
$env:RUN_LIVE_GEMINI = '1'
Push-Location backend
..\.venv\Scripts\python.exe -m pytest tests/test_analysis.py -k live -rs
Pop-Location
Remove-Item Env:RUN_LIVE_GEMINI
```

The browser suite uses mocked API fixtures by default and includes deterministic impact and question algorithm tests. It starts its own Vite server on port 4173. Use installed Edge, or install Playwright Chromium with `npx playwright install chromium` and omit the channel variable.

```powershell
$env:PLAYWRIGHT_CHANNEL = 'msedge'
npm.cmd --prefix frontend test
```

To run the live browser test, configure Gemini in the FastAPI process, start both servers on ports 8000 and 5173, and run the following. This test goes through Vite and FastAPI to Gemini.

```powershell
$env:RUN_LIVE_GEMINI = '1'
npm.cmd --prefix frontend test -- --grep 'live Gemini'
Remove-Item Env:RUN_LIVE_GEMINI
```

After editing the shared Pydantic models, regenerate both artifacts.

```powershell
.\.venv\Scripts\python.exe backend/export_schema.py
npm.cmd --prefix frontend run generate:schema
```

### Phase 3 verification

On December 5, 2026, the backend suite passed 32 tests with two existing dependency warnings. The six mocked Playwright tests passed in Edge, including the desktop and 320 px layouts. Frontend lint and the production build passed. A separate browser smoke check reached the running FastAPI backend through Vite and verified the missing-Gemini-configuration error and retry state. The live Gemini tests skipped because the backend had no key or model configured.

### Phase 9 verification

On December 7, 2026, the Scope Impact Analyzer was refined without changing `compareImpacts`, the category weights, the backend or the API contract. Frontend lint reported no warnings and the production build passed. The mocked Playwright suite passed 15 tests and skipped the live test; the ScopeTwin workflow test now expands the detailed disclosure before checking its column headings. The panel was inspected at 1440 px and 390 px: the table aligned at desktop width, stacked into cards on mobile, and the 390 px viewport reported no horizontal overflow.

### Phase 8 verification

On December 7, 2026, the backend suite passed 64 tests with two skipped live tests and two pre-existing dependency warnings. The mocked Playwright suite passed 15 tests and skipped the live test. Frontend lint reported no warnings, and the production build passed. The existing layout assertions still cover the 1440 px two-column review view, the 320 px stacked view and `document.scrollWidth === 320`.

With the configured Gemini credentials, the live browser test through Vite and FastAPI passed, including verbatim evidence and the generated draft. The live backend analysis and ScopeTwin tests failed once during an upstream `502 model_unavailable` period and passed on retry. The intake, overview and ScopeTwin views were also inspected visually at 1440 px and 540 px without clipping or horizontal overflow.

See [project requirements and architectural decisions](AGENTS.md), [AI assistance](docs/ai-assistance.md) and the [development log](docs/development-log.md).
