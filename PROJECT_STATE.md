# LEBLOND project state

Snapshot verified on 2026-12-06 against `origin/develop` at `e11c251` and `origin/main` at `4648725`.

## Product

LEBLOND logs climbing and training sessions, keeps each gym's native grades, and computes progression metrics for the climber and Patrick. See the [README](README.md) and [roadmap](docs/roadmap.md).

## Current work

- Training player focus mode (feature branch): single-player fullscreen/viewport fallback, screen wake lock with explicit status, FR/EN labels, safety controls retained. Full CI validation pending; production not changed.

- `develop` includes the 24-week Mobility Level 1 roadmap and private weekly reviews. See [#232](https://github.com/opedoussaut/leblond/pull/232) and [#233](https://github.com/opedoussaut/leblond/pull/233).
- The exercise media update and Mobility Level 1 continuation content were in review at the snapshot date. See [#231](https://github.com/opedoussaut/leblond/pull/231) and [#235](https://github.com/opedoussaut/leblond/pull/235).
- `main` is the release branch. The latest release merge at the snapshot date was [#229](https://github.com/opedoussaut/leblond/pull/229).

## Resuming work

1. Read [AGENTS.md](AGENTS.md) and check `git status --short` and `git worktree list` for existing work.
2. Fetch `origin` and compare the affected branch and PR before resuming. Base new feature branches on `origin/develop`.
3. Record relevant validation and blockers in the PR or handoff. Keep this snapshot current when the development or release status changes.
