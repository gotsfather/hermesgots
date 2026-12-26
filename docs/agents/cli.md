# Gots CLI

Guidance for changing `cli/` (`@hermesgots/cli`), the standalone local host service that runs Claude Code (and later Codex) behind the subset of Hermes and Gots plugin routes used by `app-next/`.

Paths below are relative to `cli/` unless prefixed with `app-next/` or `docs/`. The root `AGENTS.md` is where a run starts.

## Architecture

- **`src/main.ts`**: CLI entry point (`link`, `serve`, `service`, `project`, `status`, `doctor`, `key rotate`).
- **`src/api/{app,security,serve}.ts`**: Hono HTTP server bound strictly to `127.0.0.1`, constant-time per-profile Bearer auth, DNS rebinding `Host` guard, CORS on every response (including errors, 404s, SSE), and startup/shutdown lifecycle.
- **`src/agents/{types,claude,fake}.ts`**: Shared `Agent` interface. `ClaudeAgent` wraps `@anthropic-ai/claude-agent-sdk` (pinned exact version), enforces plan-mode write denials and session-only suggestion rewriting, translates `AskUserQuestion` to sequential `clarify` prompts, and translates `TodoWrite` to `todo_list` rows. `CodexAgent` (Task 5) is deferred.
- **`src/runs/{store,supervisor,queue}.ts`**: Per-profile append-only JSONL run event log and session transcripts, write-before-send SSE replay (`last_seq`), crash recovery (`run.interrupted`), message queueing/steering, and optional `approvalTimeoutMs` auto-denial (1h for routines).
- **`src/git/git.ts` & `src/projects/store.ts`**: Local project registry (one `~/.gots/projects.json` every profile reads, written under `projects.lock` so `gots project` and the service take turns), sanitized git worktree management (`workspaces.json` per profile, unique `gots/<slug>` branches started from `origin/<base>` after a best-effort fetch, `GIT_*` stripping, a failed multi-repo start undone), worktree modes (`plan`, `accept_edits`, `auto`; an unknown mode is a 400), plans filed under the worktree's git-excluded `plans/` with `plan_pending` set when a plan-mode turn ends, and safe async closing (`closes.json`, never `--force`; refused while a turn runs; an ignored file keeps a worktree, an ignored folder doesn't; a partial close drops only the removed repositories).
- **`src/routines/{schedule,scheduler}.ts`**: `croner`-backed DST-aware scheduling (intervals, one-shots, 5-field cron), atomic `jobs.json`, claim-before-start crash recovery, overlap skip, and 2h missed-run window.
- **`src/service/manager.ts`**: Linux systemd user unit (`gots.service`) and macOS launchd plist (`dev.hermesgots.cli.plist`), both carrying `GOTS_HOME` and the installing shell's `PATH`. Install reloads and restarts (systemd `daemon-reload`, `enable`, `restart`; launchd `bootout` then `bootstrap gui/<uid>`) so a reinstall applies; macOS stop is `bootout` because `launchctl stop` on a `KeepAlive` job restarts it; `status` reports a stopped unit (`is-active` exit 3, failing `launchctl print`) as an answer, not an error. Never invokes `loginctl`.
- **`src/api/access-log.ts` & `src/diagnostics/logs.ts`**: The request log behind `gots logs`: an outermost middleware appends one JSON line per request (time, method, path without its query, status, milliseconds; never headers or bodies) to `~/.gots/logs/access.log` (`0600`, rolled to `access.log.1` at 5 MB), and the command prints the last lines and follows new ones through a rollover.
- **`src/skills/catalog.ts`**: Read-only Claude Code skill catalog for the plugin's `GET P/skills` (list) and `GET P/skills/<name>` (one skill's row with its `SKILL.md` as `content`), in the plugin's envelope (`{ object: "list" | "skill", data }`) and `app-next/src/lib/skills-host.ts`'s row shape. It reads the user's skills (`$CLAUDE_CONFIG_DIR` or `~/.claude`, `skills/<name>/SKILL.md`) and the skills of user-scope plugins that `settings.json`'s `enabledPlugins` switches on (`plugins/installed_plugins.json`, `<plugin>/skills/` plus manifest `skills` paths kept inside the plugin), named `<plugin>:<skill>` with the plugin as category. A skill is found by its listed name, never by a path; a `SKILL.md` that is missing, unreadable or over 1 MB stays in the list with a `loadError`. Every row is `enabled: true, switchable: false`, since Claude Code has no per-skill switch; a project's `.claude/skills` aren't listed, since they belong to its worktree.
- **`src/update/update.ts`**: `gots update`. It installs from npm when `npm view @hermesgots/cli` answers, else by `npm pack github:gotsfather/hermesgots[#ref]` into a temporary folder and `npm install -g` of that file (a git URL can't be installed with `-g` directly, since npm's nested build doesn't get dev dependencies). Then it restarts an installed service (`systemctl --user restart`, `launchctl kickstart -k`), unless the service's definition points at another copy, where it says to run `gots service install`. A copy run from a checkout is told to pull and build instead.
- **`src/diagnostics/{status,doctor}.ts`**: Read-only health, agent version pairing (`TESTED_CLAUDE_VERSION`, the Claude Code version the pinned SDK declares, bumped with it), Claude config presence (a found `~/.claude.json` is reported as found, never as signed in), `git`, permission (`0700`/`0600`), and HTTPS reachability checks.
- **`scripts/`**: `root-prepare.mjs` is the repository root's `prepare` (builds the CLI for `npx <repo-url>`, a no-op on Netlify); `check-release-version.mjs` is the release workflow's check that a `cli-v<version>` tag, `package.json` and `CLI_VERSION` agree.

## Contract and tests

- `app-next/` parsers are the contract authority. Only `.mjs` tests under `cli/test/` import `app-next/src/` parsers directly (`cli/src/` must never import from `app-next/`).
- Features advertised on `/api/plugins/gots/info`: `sync_host`, `profiles_list`, `chats`, `read_sync`, `draft_text`, `projects`, `closes`, `cron_runs`, `routine_edit`, and on a Claude profile only `skills` and `skills_view` (plus `runtime: "claude" | "codex"`). A Codex profile's skills routes answer 501.
- Default-profile-only routes: `GET P/profiles` and all `P/sync/*` routes.
- Run gates from `cli/`: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm format:check`. Always remove `cli/tsconfig.tsbuildinfo` before committing.

## Related docs

- `cli/README.md`: user install and operations guide.
- `docs/adr/0344-gots-cli-serves-local-agents-over-the-hermes-contract.md`: design rationale.
- `docs/agents/linking-bots.md`: how both Hermes and Gots CLI hosts link to `app-next/`.
