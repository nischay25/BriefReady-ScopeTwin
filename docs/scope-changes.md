# Scope Change Analyzer

## Review a scope change

1. Analyze the agreed request, then open **Scope Changes** and select **Save confirmed baseline**. Version 1 requires a source-verified requirement or a client-attested workflow.
2. Analyze a revised request. After a baseline exists, a successful analysis saves or reuses a scope version. To capture the effect of a recorded client decision, select **Save current scope version**.
3. Choose the baseline and revised versions. Inspect the requirement counts, original quotations, proposed additions, and recorded technical changes. If a requirement has multiple matches, the comparison displays the candidates. You can pair them for the current comparison and clear that pairing to return to the automatic result.
4. Review any scope-expansion warnings before accepting more work. A source-verified change appears in the revised text. Client approval comes from a separately recorded attestation or deliverable approval.

## Architecture

- The existing Session Storage workspace has an optional version ledger. Each entry has a monotonic version number and timestamp, a copy of the original request and structured analysis, and the client attestations and selected component data in scope at capture time. Capture excludes editable draft text and the analysis handoff token. The live analysis, draft and checklist are independent of the saved snapshots. Selecting versions never changes workspace scope or calls Gemini.
- Version 1 remains the original baseline. The app keeps up to eight versions and applies a 600,000-character history budget. It evicts the oldest non-baseline versions as needed, or declines a snapshot that cannot fit alongside the baseline. Identical structured scope reuses an existing version even when items are reordered. Restore checks the envelope, references and source evidence. It drops invalid revised entries and declines a ledger with an invalid baseline. Clear Session removes the ledger.
- Requirement matching uses exact IDs first. The fallback pairs only mutually unique normalized wording or evidence within the same requirement type. Several plausible candidates produce an Uncertain match. A human-selected pairing stays within the displayed candidates and only affects the comparison. Changes in wording, classification, type, evidence or review notes produce a Modified result.
- Component comparisons reuse the category weights and normalized-name indexing from Scope Impact. The component inventory comes from selected ScopeTwin workflows. Relative points appear only for comparable matched requirement coverage with categorized, described components in both versions. Point changes describe the recorded inventory. Verified prerequisite links are shown for changed requirements on their respective sides. The app does not infer costs, durations, relationships, or project-wide complexity.

## Limits

Session Storage is tab-scoped. Storage failure may prevent the newest changes from surviving refresh, while the earlier stored session remains intact. Conservative matching can classify substantially rewritten requirements as added and removed. Independently generated comparisons may conflict and their component inventories can be incomplete. Pending deliverables remain separate from confirmed work, and scope expansion warnings require review.

ScopeTwin and Scope Impact surface potential conflicts among client-attested
comparisons, and the synchronized brief carries those warnings for client
review. The version comparator continues to use immutable snapshots. See the
development log for local live verification and provider limitations.
