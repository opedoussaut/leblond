<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# LEBLOND — notes for coding agents

The master specification is the LEBLOND build brief (kept in the LeBlond Claude project).
Non-negotiables, in short:

- Never fake an integration or a "Connected" state. Provider status comes from `lib/integrations/wearables/status.ts`.
- Native gym grades are always stored as-is. Font normalisation is a separate, optional estimate with confidence + source (`lib/grading`).
- Analytics are pure functions in `lib/analytics` with unit tests. No formulas in JSX. Patrick never computes metrics.
- Patrick receives a bounded, structured context from `lib/coach/context.ts`, never raw DB dumps.
- Personal data is private by default: every user table has RLS. Wearable tokens are encrypted and never readable by the client.
- No secrets, no real beta-tester emails, no real climbing history in the repo.
- User-facing strings live in `lib/i18n` (fr default, en).
- Before finishing: `npm run lint && npm run typecheck && npm test && npm run build` and `npm run test:db` (needs Postgres).

## Continuity

- At the start of a session read `PROJECT_STATE.md`; update it at meaningful milestones (merged PR, release, test run, decision, blocker).
- These instructions are shared by every coding agent (Claude Code, Codex). Claude-only extensions live in `CLAUDE.md`.
