# `@hermesgots/cli`

Run local coding agents behind the Gots host API without installing Hermes Agent. Link your machine to Gots with a QR code, chat with streaming replies and approvals, run coding sessions in isolated git worktrees, and schedule routines that keep running while the app is closed.

Currently supports **Claude Code** via `@anthropic-ai/claude-agent-sdk` (tested pairing: `claude` `2.1.358`, the version SDK `0.3.358` declares). **Codex** (`codex app-server`) is planned next.

## Requirements

- Node.js `>= 22.12.0`
- Linux or macOS
- `git` on `PATH`
- Claude Code installed and signed in (run `claude` once)
- An HTTPS reverse proxy (such as [Tailscale Serve](https://tailscale.com/kb/1242/tailscale-serve) or [Caddy](https://caddyserver.com/)) so the Gots web app and mobile apps can reach your machine over HTTPS

## Install

Run directly from GitHub without installing:

```bash
npx https://github.com/gotsfather/hermesgots --help
# or shorthand:
npx github:gotsfather/hermesgots --help
# or a specific branch before merge:
npx https://github.com/gotsfather/hermesgots#<branch> --help
```

On npm 12+, `allow-git` defaults to `none` (`EALLOWGIT`); add `--allow-git=root` to fetch from GitHub (for example, `npx --allow-git=root https://github.com/gotsfather/hermesgots --help`).

Install globally (recommended before `gots service install`, so the service does not point inside npm's `_npx` cache):

```bash
npm install -g @hermesgots/cli
# or from GitHub before npm publishing (add --allow-git=root on npm 12+):
npm install -g https://github.com/gotsfather/hermesgots
```

`gots --version` prints the version and its commit (`Gots CLI v0.1.0 · abc1234`), when it was built and where it was installed from. To update an installed gots later, run `gots update`. It installs the latest version, from GitHub until `@hermesgots/cli` is on npm and from npm after that, and restarts the background service if you installed one. `--from github --ref <branch>` installs a branch, and a copy run from a checkout is told to `git pull` instead.

From a local checkout:

```bash
cd cli
pnpm install && pnpm build
npm link
```

## Quick start

1. **Link your host** (replace the URL with the HTTPS address your phone or browser reaches):

   ```bash
   gots link --url https://my-machine.ts.net
   ```

   Pass `--origin <url>` (repeatable) if you open Gots from a custom origin. Default allowed origins are `https://app.hermesgots.dev`, `https://localhost`, and `tauri://localhost`.

   > The printed `gots://link?...` URL and QR code contain your host API key. Treat them like a password.

2. **Expose loopback port `8765` over HTTPS**:

   - Tailscale Serve:

     ```bash
     tailscale serve --bg http://127.0.0.1:8765
     ```

   - Or Caddy:

     ```caddyfile
     my-machine.example.com {
         reverse_proxy 127.0.0.1:8765
     }
     ```

3. **Run Gots as a background service** (or run `gots serve` in the foreground):

   ```bash
   gots service install
   ```

   The service saves the `PATH` of the shell you install from, so it finds `claude` and `git` the way that shell does. Run `gots service install` again after changing `PATH` or moving Node; reinstalling restarts the service on the new definition.

   - **Linux**: Installs `~/.config/systemd/user/gots.service` and (re)starts it. Systemd user services stop when you log out unless lingering is enabled. Gots never enables lingering silently; to keep it running after logout, run:

     ```bash
     sudo loginctl enable-linger "$USER"
     ```

   - **macOS**: Installs `~/Library/LaunchAgents/dev.hermesgots.cli.plist` with logs under `~/.gots/logs/`. `gots service stop` unloads the job (`launchctl bootout`), so launchd does not restart it until `gots service start`.

   Manage the service with `gots service start|stop|status|uninstall`. `status` reports a stopped or missing service as such rather than failing.

4. **Scan the QR code in Gots** (or enter the host address and key manually) and send your first message.

## Projects and worktrees

Only folders registered locally with `gots project add` are reachable by the app; the app cannot send arbitrary filesystem paths.

```bash
gots project add /path/to/repo --name "My App"
gots project add /path/to/api /path/to/web --name "Full Stack"
gots project list
gots project remove <project-id>
```

- Worktrees are created under `~/.gots/worktrees/<project>/<slug>/<repo>` on branches named `gots/<slug>`. Your main checkout is left untouched.
- Closing a session never passes `--force`; dirty or unpushed worktrees are kept on disk and reported in `kept`.
- `gots project remove` only removes the registration and never deletes files on disk.
- Supported worktree modes: `plan` (read-only guard denying writes and mutating shell commands), `accept_edits` (`acceptEdits`), and `auto` (Claude's guarded `auto` mode — never `bypassPermissions`).

## Diagnostics and keys

```bash
gots status   # host URL, loopback health, agents/versions, live runs, next routine (never prints keys)
gots doctor   # Node, agents, tested Claude version, Claude config, git, 0700/0600 permissions, health, HTTPS
gots logs     # the last 50 requests, then new ones as they arrive (--lines N, --no-follow)
gots key rotate
```

`gots logs` reads `~/.gots/logs/access.log`, where the service writes one line per request: the time, method, path, status and how long it took. Query strings, headers and bodies are never written, so keys stay out of it. The file rolls over to `access.log.1` at 5 MB.

Rotating keys replaces all profile API keys immediately; linked devices must link again.

## Routines behavior

- Accepts intervals (`30m`, `2h`), relative one-shots (`in 10m`), future ISO timestamps, and 5-field cron expressions in the host's time zone.
- Each run starts on a fresh session (`gots-cron-...`). Overlapping runs are skipped.
- If the machine sleeps or is restarted: a job missed by up to **2 hours** runs once; older misses are skipped and advance to the next future slot.
- Claims are recorded before starting so a restart never re-runs the same slot.
- Unanswered approvals in a routine are auto-denied after **1 hour**, recorded in both the run history and transcript.

## Skills

A Claude profile lists Claude Code's own skills in the app's Skills page and the composer's `/` menu, and opens each one's `SKILL.md`:

- your skills under `~/.claude/skills/<name>/SKILL.md` (or `$CLAUDE_CONFIG_DIR/skills`), and
- the skills of plugins installed at user scope and switched on in `~/.claude/settings.json` (`enabledPlugins`), named `<plugin>:<skill>`.

A project's own `.claude/skills` still load in its sessions, but aren't listed, since they belong to that project rather than to the profile. Skills are read-only here: switching one off or removing one is done in Claude Code.

## Storage and security

- All state lives under `~/.gots` (override with `GOTS_HOME`), directory mode `0700` and secret/config files mode `0600`.
- `gots serve` binds strictly to `127.0.0.1` (loopback only), checks `Host` headers against loopback and linked addresses, and enforces CORS on every response.
- Each profile uses a separate 256-bit Bearer key compared in constant time.
- Keys, prompts, replies, and full commands are never logged by diagnostics.
- **Note on agent sign-in terms:** Gots drives your existing local agent sign-in and never stores agent credentials. Review Anthropic's and OpenAI's terms before redistributing or running this in a multi-user or hosted context.

## Current limitations

- Codex adapter (`codex app-server`) is deferred and not yet implemented.
- Push notifications are not implemented yet (finished runs and waiting approvals appear when you open the app).
- Attachments are explicitly refused on `/v1/runs` and upload routes.
- GitHub PR state, AFK mode, repo cloning, canvases, research, meetings, rooms, and dictation are not included in this CLI host.
- Windows is not supported.
