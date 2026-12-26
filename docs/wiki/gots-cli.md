# The gots CLI

The gots CLI lets Gots talk to Claude Code on your own computer, without installing Hermes. You chat with it from your phone, approve what it wants to do, run coding sessions in their own git worktrees, and set routines that keep running while the app is closed.

It's newer than the Hermes plugin and does less. If you want Research, Canvas, Meetings, Rooms or calls, use [Hermes](quick-start.md). If you already use Claude Code and want to reach it from your phone, the CLI is the quicker start.

## What you need

- **A Mac or Linux computer that stays on.** Windows isn't supported yet.
- **Node.js 22.12 or newer, and git.** [Get Node.js](https://nodejs.org/en/download) if `node --version` says something older.
- **Claude Code, signed in.** Run `claude` once in a terminal and sign in.
- **A way to reach the computer over HTTPS**, such as [Tailscale](https://tailscale.com). [Reach your host from anywhere](reach-your-host.md) explains the choices.

## Install

Paste this into a terminal:

```bash
curl -fsSL https://raw.githubusercontent.com/gotsfather/hermesgots/main/cli/install.sh | bash
```

It checks Node, npm and git, installs `gots`, and prints what to do next. You can run it again at any time, and it installs over what is there.

If npm says it can't write to its global folder, the script tells you how to point npm at a folder in your home directory. It never uses `sudo`.

## Set up

1. **Put it on HTTPS.** The service only listens on your own computer, at port 8765, so something has to carry your phone's requests to it. With Tailscale, a spare port leaves the rest of your machine alone:

   ```bash
   tailscale serve --bg --https=8443 http://127.0.0.1:8765
   ```

2. **Link it**, with the address your phone reaches:

   ```bash
   gots link --url https://my-machine.my-tailnet.ts.net:8443
   ```

   It prints a QR code. Scan it in Gots, or enter the address and key it shows. The code holds your key, so treat it like a password.

3. **Keep it running in the background:**

   ```bash
   gots service install
   ```

   On Linux, the service stops when you log out unless you run `sudo loginctl enable-linger "$USER"` once.

4. **Let it reach your projects.** The app can only open folders you add on the computer:

   ```bash
   gots project add ~/code/my-app
   ```

Then send your first message.

## Everyday commands

| Command | What it does |
| --- | --- |
| `gots --version` | The version and its commit, when it was built, and where it was installed from |
| `gots update` | Installs the newest version and restarts the service |
| `gots status` | The address, whether the service answers, the agents, live runs and the next routine |
| `gots doctor` | Checks Node, Claude Code, git, file permissions and HTTPS |
| `gots logs` | The service's recent requests, then new ones as they come in |
| `gots project add`, `list`, `remove` | The folders the app can reach |
| `gots service start`, `stop`, `status`, `uninstall` | The background service |
| `gots key rotate` | New keys for every bot; linked devices link again |

## What works

- Chat with streaming replies, Stop, steering, queued messages and a model picker for each message
- Approvals, Claude's questions, and its to-do list
- [Code](code.md) sessions in git worktrees, in plan, accept-edits or auto mode, with safe closing
- Projects, for the folders you added with `gots project add`
- [Routines](routines.md): run history, edit, pause, resume and run now
- Your Claude Code skills, listed in Skills and the `/` menu, read-only
- Read status and drafts, kept in step across your devices

## Not there yet

These work on a Hermes host but not yet on the CLI:

- **Notifications.** Nothing arrives when a reply lands or a run waits for you. You see it when you open the app.
- **Photos and files.** Sending one is refused, and tapping a file the bot names opens nothing.
- **Codex.** If Codex is installed, `gots link` adds a Codex bot, but it can't run yet, so every message to it fails.
- **Research, Canvas, Meetings and Shelf.** They say to update the Gots plugin, which doesn't apply here. Rooms and Marketplace stay empty.
- **A routine's answer as a message.** Answers stay in the routine's run history.
- **The thinking level.** The composer has no thinking chip; the model picker works.
- **Projects on GitHub.** No to-dos lane, pull request status or Merge on sessions.
- **Helper cards.** Subagents don't show as cards in the chat.
- **Read aloud, calls and dictation on the host.** Claude Code has no voice.
- **The plugin version.** The host's page always says an update is available. Use `gots update` and ignore it.
- **Windows.**

## Remove it

```bash
gots service uninstall
npm uninstall -g @hermesgots/cli
```

Your settings and history stay in `~/.gots`. Delete that folder too if you want them gone.
