# BriefReady + ScopeTwin

Team Omni is building this project for CodeAstra India 2026 Round 2. The deadline is December 7, 2026 at 11:59 PM IST.

## Product requirements

- Accept pasted client requests and preserve the original wording, including whitespace and line breaks, separately from editable brief content.
- Classify requirements as Confirmed, Unclear, or Missing. Confirmed requirements need supporting evidence. Unclear requirements expose ambiguity. Missing requirements identify information absent from the request.
- Validate evidence quotations against the original request on the server. Keep exact, nonempty quotes and surface unsupported claims for review. Preserve the source when the user edits a brief.
- Generate a deliverables checklist and clarification questions. Allow the user to edit and copy the resulting brief.

## Approved innovations

- ScopeTwin compares plausible functional interpretations in side-by-side visual simulations. Each interpretation should identify its assumptions and show the resulting workflow.
- Scope Impact Analyzer compares interpretations by affected technical component, proposed change, relative complexity, and rationale.
- Minimum Question Engine greedily selects questions by the total weight of unresolved decisions they newly cover. Recompute marginal coverage after each selection, use stable tie breaking, and stop when no positive coverage remains or the question budget is reached.

## Architecture

- Use React, TypeScript, Vite, Tailwind CSS, and shadcn/ui in the frontend. Use browser Session Storage for tab-scoped draft state.
- Use Python, FastAPI, Pydantic, and JSON in the backend. Keep API routes, data contracts, and future analysis logic separate. Use the Google GenAI SDK for Gemini in a server-side integration. Keep credentials in server-side environment variables.
- Maintain the shared contract in backend/app/schemas.py. Export docs/brief.schema.json and generate frontend TypeScript types from it. Keep IDs stable for linking requirements, decisions, questions, deliverables, and assumptions.
- Use relative /api URLs. Vite proxies them to FastAPI locally. When deployment is authorized, configure Vercel to forward /api to Render so the frontend can keep using same-origin requests.
- Use Pytest for backend tests and GitHub for version control. Run the frontend build and check the health endpoint through Vite when changing local connectivity.

## Phase boundaries

Phase 1 establishes the workspace, applications, health check, shared schemas, and documentation. Introduce shadcn/ui components and Session Storage when building the brief editor. Product workflows and Gemini calls belong to later phases. Do not hardcode API keys or add authentication, databases, RAG, or multiple AI agents. Preserve existing files. Obtain permission before pushing to GitHub or deploying to Vercel or Render. Record significant AI assistance and report observed verification results.
