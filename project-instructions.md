<!-- template-version: 2 -->
# SDD Pilot Project Instructions

## Core Principles

<!-- 3–7 non-negotiable principles. Each: succinct name, MUST/SHOULD rule, rationale. Add or remove ### blocks as needed. -->

### I. Security-First Delivery

All authentication, token, and credential handling MUST follow secure-by-default practices (hashed tokens, strong password hashing, explicit expiry, least-privilege access) — these controls reduce account takeover and lateral movement risk.

### II. Test-Driven Changes

Auth and security-sensitive changes MUST ship with unit and integration tests before merge — this enforces behavioral correctness and prevents regression in critical flows.

### III. Migration Safety

Database schema changes SHOULD be reversible and MUST include validation checks — reversible migrations lower production rollback risk and improve operational safety.

### IV. Incremental Verifiability

Changes MUST be small, scoped, and independently verifiable through local checks and CI-compatible commands — this improves traceability and speeds up issue isolation.

### V. Agent Output Style

All agent output MUST be concise and outcome-oriented. This principle supersedes any verbose defaults.

- **Progress reports**: Facts and outcomes only — no narration, no restating the task.
- **Artifacts**: Emit required sections only — no preamble paragraphs, no summary epilogues.
- **Reasoning**: Omit unless the user asks "why" or the decision is non-obvious.
- **Errors / blockers**: State the problem, the attempted fix, and the result — nothing else.
- **Phase-boundary reports**: ≤ 5 bullet points.
- **Preserve without compressing**: Artifact template structure and required sections; explicit decision / registration / validation guidance in shared skills; delegation constraints and sub-agent role definitions; existing size limits (spec ≤ 10 KB, research ≤ 4 KB, stories ≤ 200 words).

## Technology Stack

<!-- Downstream phases (Plan, QC, Autopilot) read this section as the authoritative tech-stack reference. -->

- **Language/Runtime**: JavaScript (ESM) / Node.js 20.x
- **Frameworks**: Express 5 for HTTP API, node:test for tests
- **Storage**: PostgreSQL 16 (auth tables in SQL migrations)
- **Infrastructure**: Local-first development, GitHub Actions CI, SMTP provider for password-reset mail delivery

## Testing & Quality Policy

<!-- QC extracts enforcement rules from this section. Use the keywords below so automated checks activate correctly. -->
<!-- Keywords recognised by QC: lint, static analysis, code quality, coverage, security, vulnerability, OWASP, WCAG, accessibility, benchmark, performance -->

- **Coverage Target**: 85%
- **Required QC Categories**: linting, static analysis, security scanning, coverage
- **Test Strategy**: TDD mandatory for auth/security code; unit + integration tests for register/login/refresh/reset/revoke; regression tests required for bug fixes
- **Linting / Formatting**: ESLint (recommended), SQL review for migration safety, strict runtime checks in CI

## Source Code Layout

- **Policy**: PRESERVE_EXISTING_LAYOUT
- **Convention**: Auth implementation under `src/auth/`; shared config under `src/config/`; tests under `tests/`; migrations under `migrations/`; governance/spec artifacts remain under `specs/` and repo root

## Development Workflow

- **Branching**: Feature/fix work MUST happen on `dev`; once approved, merge to `test`; if it is working and release-ready, promote to `prod`; keep work in small commits and avoid rewriting published history
- **Commit Convention**: Conventional Commits
- **CI Requirements**: `node --test` must pass, migration validation must pass, drift validation scripts must stay green, and security-sensitive changes require audit/log coverage

<!-- Optional: add additional sections below (Security Requirements, Performance Standards, Compliance, etc.) -->

## Governance

- Project instructions supersede all other documentation and practices.
- Amendments require a version bump with ISO-dated changelog entry.
- All implementations MUST pass the Instructions Check gate during planning.
- Complexity beyond these principles MUST be justified and documented.

- Governance amendments MUST include a changelog entry and semantic version bump rationale.
- Secrets MUST NOT be committed; `.env.example` is contract-only and uses placeholder values.
- Any deviation from these instructions is CRITICAL and must be corrected before release.

**Version**: 1.0.0 | **Last Amended**: 2026-05-09
