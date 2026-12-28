# Open Whiteboard Constitution & Single-Agent Protocol

## Governance & Core Principles

### Principle I: Unified Single-Agent Role (Gemini via `agy` CLI)
- **Gemini (via `agy` CLI) — Architect, REA Investigator, Lead Implementer & Reviewer:**
  - Owns the full engineering lifecycle end-to-end: planning, reverse engineering, specification, implementation, refactoring, testing, quality/optimization gates, self-review, documentation sync, and Git operations.
  - Investigates target bundles and binaries using REA tools (`inspect_analysis_view`, `trace_javascript_semantics`, decompilers, etc.).
  - Authors Spec Kit artifacts (`spec.md`, `plan.md`, `tasks.md`) under `.specify/specs/<feature>/`.
  - Writes and refactors production code in `src/`, authors verification scripts in `scratch/test_*.js` (and `scratch/verify_*.ts`), and verifies `npm run build`.
  - Strict scope discipline: never makes unrequested or speculative changes outside the active task or Spec Kit artifacts; never invents unverified architectures.
  - Runs all mandatory quality and optimization gates (`docs-guard`, `clean-code-guard`, `react-ui-guard`, `test-guard`, `vercel-react-best-practices`, `vercel-optimize`), updates checklists in `tasks.md` and `Plan.md`, commits, and pushes to Git once Gates 1–4 pass.

### Principle II: REA Ground Truth (Zero Hallucination)
- Every UI element, color token, icon, bezier spline formula, canvas projection, and gesture must originate from verified REA evidence (Module IDs, line numbers, CSS variables, or decompiled ASTs).
- Evidence must be logged in Section 2 (REA Evidence Registry) of `Plan.md` before implementation begins.
- Guesswork and generic boilerplate implementations are strictly prohibited.

### Principle III: Specification-Driven Development (Spec Kit)
- Every major feature or milestone must follow the Spec Kit hierarchy:
  1. `spec.md`: User scenarios, requirements, and acceptance criteria.
  2. `plan.md`: Technical architecture, data structures, and REA evidence links.
  3. `tasks.md`: Sequenced, actionable checklist items (`- [ ]`).
- `tasks.md` is the single source of truth for implementation progress.

### Principle IV: Multi-Tier Quality & Optimization Gate Protocol
Before any code is committed or pushed, the following automated gates are mandatory and owned by Gemini (`agy` CLI), using global skills installed under `~\.agents\skills\`:
1. **Gate 1 (`docs-guard`):** Invoked after authoring or updating `spec.md`, `plan.md`, `tasks.md`, and `Plan.md` to guarantee zero docs-vs-code drift and verifiable symbol references.
2. **Gate 2 (`clean-code-guard` + `react-ui-guard`):**
   - `clean-code-guard`: Invoked immediately after writing or editing production code in `src/`. Audits against SOLID, DRY, KISS, YAGNI, and LLM failure modes.
   - `react-ui-guard`: Invoked on React `.tsx`/`.jsx` changes to catch stale hook dependencies, unnecessary re-renders, excessive prop drilling, missing loading/empty/error states, and accessibility issues.
3. **Gate 3 (`test-guard`):** Invoked on `scratch/test_*.js` (and `scratch/verify_*.ts`) to ensure rigorous assertions, edge-case coverage, and zero vacuous test bloat.
4. **Gate 4 (Build & Sync):** `npm run build` must succeed with 0 TypeScript/lint errors across renderer and Electron targets; final `docs-guard` check ensures `README.md`, `tasks.md`, and `Plan.md` match shipped reality.
5. **Gate 5 (`vercel-react-best-practices` & `vercel-optimize`):** Invoked on React/Vite changes and dedicated post-feature optimization milestones to eliminate async waterfalls, prevent unnecessary React re-renders, optimize client bundle splitting, and tune Vercel web deployment cost & performance (`vercel.json`).

### Principle V: Execution & Checkpoint Protocol
- Every milestone follows a self-contained single-agent loop: **Plan → Spec → Implement → Quality Gates → Verify → Checkpoint**.
- Each checkpoint must:
  - Tick completed checkboxes (`- [x]`) in `.specify/specs/<feature>/tasks.md` and `Plan.md` Section 3.
  - Update `Plan.md` Section 4 (Session Resume Tracker) with the exact completed state and next action.
  - Commit and push to `origin/main` (or the active branch) automatically once Gates 1–4 pass cleanly, using a clear conventional commit message (`feat(milestone-X): ...`, `fix(milestone-X): ...`, or `docs(milestone-X): ...`).
- When the user explicitly invokes `/plan` or asks to plan before executing, pause after drafting the plan/Spec Kit artifacts and wait for approval before modifying `src/`.

### Principle VI: Post-Implementation Self-Review & Milestone Sign-Off Protocol
- **Mandatory Post-Implementation Review:** No milestone is considered closed or ready for the next milestone until Gemini conducts a structured self-review of the modified files and `git diff`.
- **Review Scope:**
  1. **Spec & REA Conformance:** Verifies implementation strictly adheres to `.specify/specs/<feature>/` and REA ground truth without architectural drift or unrequested scope creep.
  2. **Code Quality & Edge Cases:** Audits modified files in `src/` via `clean-code-guard` (and `react-ui-guard` for TSX/JSX) for edge-case coverage, null safety, and clean separation of concerns.
  3. **Test Suite Verification:** Audits `scratch/test_*.js` (and `scratch/verify_*.ts`) via `test-guard` and executes the test runner to verify 100% pass rate.
  4. **Build Sanity:** Confirms `npm run build` succeeds with 0 TypeScript/lint errors across renderer and Electron targets.
- **Sign-Off:** Once all checks pass, mark the milestone `APPROVED` in `Plan.md` Section 4, commit, and push to Git.

---

## Session Initialization Protocol

All sessions run in **Gemini (`agy` CLI)**:

### Planning a Milestone:
> `"Read Plan.md and constitution.md. Let's plan Milestone [X]: [Feature Name]."`

Gemini loads context, investigates target bundles via REA, drafts Spec Kit artifacts, audits via `docs-guard`, and updates `Plan.md`.

### Implementing a Milestone:
> `"Execute Milestone [X] following .specify/specs/[feature]/tasks.md."`

Gemini implements the tasks in `src/`, writes tests in `scratch/`, runs Gates 1–4 (`clean-code-guard`, `react-ui-guard`, `test-guard`, `npm run build`, `docs-guard`), updates `tasks.md` & `Plan.md`, commits, and pushes to Git.

### Resuming From Last Checkpoint:
> `"Read Plan.md Section 4 and resume from our last checkpoint."`

### Reviewing / Auditing Existing Work:
> `"Review Milestone [X] (or latest commit) against spec and quality gates."`

---

**Version**: 2.0.0 | **Ratified**: 2026-11-10 | **Last Amended**: 2026-12-28
