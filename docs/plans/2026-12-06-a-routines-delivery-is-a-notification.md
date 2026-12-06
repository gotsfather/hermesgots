# A routine's delivery is a notification, and its runs are the routines section's

## Goals

- **G1** A routine whose delivery is Gots pushes one notification and nothing more: no chat record, nothing written into a transcript. Hermes's own rules still decide whether anything is sent — `[SILENT]`, `deliver: local`, `failure_deliver`, `cron.delivery.notify` — and a routine delivering anywhere else pushes nothing here.
- **G2** Routine runs never appear in a chat: no row in the Chat list, a bot's list, the sidebar, a search, a badge or the pins.
- **G3** Tapping the notification opens that run's screen, and every run in a routine's history opens from the routines section — the bars on its card and the agenda's rows — whatever that routine delivers to.

## Non-goals

- Hermes's cron store is not rewritten: a job stored as `deliver: gots:main`, or one an older plugin stored with a chat id, keeps delivering, and its answer still reaches the app.
- The routines section's list, pills, counts, marks, agenda layout and the routine editor are unchanged.
- `routine_failed` — a run that failed, told by the ledger poller — keeps its behaviour, its switch and its tap onto `/routines`.
- A routine message an older plugin wrote *inside* an existing chat keeps folding as the bot's own (ADR 0081's rows).
- Rows an older plugin published stay in the stores; the app draws none of them.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| The Gots delivery platform (`plugin/platform_gots.py`) | changed | G1 | `plugin/tests/test_platform_gots.py` |
| The push kinds, their words and their admission (`plugin/notice.py`, `plugin/push.py`) | changed | G1 | `plugin/tests/test_push.py`, `test_push_kinds.py`, `test_push_read.py`, `test_ntfy.py` |
| The chat list's rules, rows and switch (`app/src/lib/chat-list.ts`, `lib/chat-rows.ts`, `components/chat/chat-list.tsx`, `chat/list-menu.tsx`, `routes/chats.tsx`, `lib/db.ts`) | changed | G2 | `app/scripts/test-lists-as-chat.mjs`, `test-chat-list.mjs`, `test-chats.tsx`, `test-appearance-switch.tsx`, `test-sidebar-unread.tsx` |
| The run screen (`app/src/routes/routine-run.tsx`; `components/chat/routine-chat.tsx` deleted; `routes/chat.tsx`'s old address) | new, deleted | G3 | `app/scripts/test-routine-run.tsx` |
| The routines section's way into a run (`app/src/routes/routines.tsx`, `components/routine-section.tsx`, `routine-agenda.tsx`, `lib/cron.ts`, `lib/agenda.ts`, `lib/bot-tabs.ts`) | changed | G3 | `app/scripts/test-routines-page.tsx` |
| Where a tap lands (`app/src/lib/push-kinds.ts`, `public/push-sw.js`, `netlify/lib/fcm.ts`) | changed | G1, G3 | `app/scripts/test-push-kinds.mjs` |
| The browser flows (`app/scripts/e2e/routine-run.mjs` new, `routine-message.mjs` deleted, `chat.mjs`, `bot-list.mjs`) | new, changed | G2, G3 | `pnpm e2e routine-run`, `pnpm e2e chat`, `pnpm e2e bot-list` |
| The docs and the decision (`docs/agents/sync.md`, `docs/adr/0209-a-routines-delivery-is-a-notification.md`, `docs/e2e-flow-audit.md`) | changed | G1, G2, G3 | — |

## Flows

### F1: A routine's run delivers to Gots (new). Test: "a delivery pushes and publishes no row"

```mermaid
sequenceDiagram
  participant Scheduler as Hermes's cron scheduler
  participant Platform as The Gots delivery platform
  participant Push as The push kinds
  participant Device as The device
  Scheduler->>Platform: send(ref, wrapped answer, { job_id, notify })
  Platform->>Platform: strip the wrapper, read the job and the run's session
  Platform->>Push: notify("routine_message", run, title=routine, body=first line)
  Push->>Device: one notice — no chat, no tray read
```

### F2: A tap opens the run (new). Test: `pushPath` unit case and `pnpm e2e routine-run`

```mermaid
sequenceDiagram
  actor User
  participant Notification as The notification
  participant App as The app's router
  participant Run as The run screen
  participant Reads as The routines reads door
  participant Host as The bot's host
  Notification->>App: tap → /routines/run/<run>
  App->>Run: open
  rect rgb(255, 245, 200)
  Run->>Reads: ask every bot for its jobs and runs
  Reads->>Host: /api/jobs and cron/runs per bot
  end
  Reads-->>Run: the bot and the job that ran
  Run->>Host: read the run's session
  Host-->>Run: the transcript
  Run-->>User: the run, read-only
```

### F3: The routines section opens a run (changed). Test: `test-routines-page.tsx`

```mermaid
sequenceDiagram
  actor User
  participant Section as The routines screen
  participant Run as The run screen
  User->>Section: press a run's bar
  rect rgb(255, 245, 200)
  Section->>Run: push /routines/run/<run>
  end
  Run-->>User: the run, read-only
```

## Steps

1. **A delivery is a push and no row.** The platform strips the wrapper, attributes the delivery to its job and the run's session, and sends one notice named by the routine with the answer's first line; nothing is written to `chats`, and the queue an older plugin left is dropped rather than published. Goals: G1. After: none. Layers: the Gots delivery platform. Check: `python3 -m unittest plugin.tests.test_platform_gots -v` — red on today's plugin (no push carries a title, and a row is written), green after.
2. **The kind is a routine's, not a chat's.** `routine_message` stops being a session kind — so `push.notify` no longer needs a chat record to admit it, no tray read is minted, and its words say what happened. Goals: G1. After: 1. Layers: the push kinds. Check: `python3 -m unittest plugin.tests.test_push_read plugin.tests.test_push_kinds plugin.tests.test_ntfy plugin.tests.test_push -v`, red then green.
3. **Chats never draw a run.** A record an older plugin published is no row of any list, and the runs switch and its pill go with the rule. Goals: G2. After: none. Layers: the chat list's rules, rows and switch. Check: `node --test scripts/test-lists-as-chat.mjs`, then `node --test --import ./scripts/component-hooks.mjs scripts/test-chats.tsx` — red then green.
4. **A run has a screen of its own.** `/routines/run/<run>` finds the bot and the job that ran through the routines door, draws the run's transcript read-only, says a failed run's error under the bar, and an old `/c/routine-…` address lands on it. Goals: G3. After: 3. Layers: the run screen. Check: `node --test --import ./scripts/component-hooks.mjs scripts/test-routine-run.tsx`, red then green.
5. **The section and the tap open the run.** Every bar and every agenda row opens the run's screen, `pushPath` and the service worker send a routine's tap there, and the run screen answers its push. Goals: G1, G3. After: 4. Layers: the routines section's way into a run, where a tap lands. Check: `node --test --import ./scripts/component-hooks.mjs scripts/test-routines-page.tsx scripts/test-routine-run.tsx`, `node --test scripts/test-push-kinds.mjs`, then `pnpm e2e routine-run`.
6. **The decision and the docs.** The ADR records what a Gots delivery now is, `docs/agents/sync.md` says the same, the e2e audit's rows move with the flows. Goals: G1, G2, G3. After: 1, 2, 3, 4, 5. Layers: the docs and the decision. Check: `node scripts/test-e2e-registry.mjs` (a flow without an audit row fails).
7. **The whole suite, once.** Goals: G1, G2, G3. After: 6. Layers: all. Check: `pnpm lint && pnpm typecheck && pnpm test && pnpm build`, and `pnpm e2e chat`, `pnpm e2e bot-list`.

## Decisions

- **A run is opened by its own session, read from Hermes's ledger, rather than by a chat record.** Made by the agent: the ledger already names every run of every job whatever it delivers to, which is what G3 asks and what a published row can never say for a `local` or `telegram` routine; one read serves the section, the bars and the tap.
- **One address for the run screen, resolved rather than addressed.** Made by the agent: a notification cannot name the bot — the plugin knows the bot's character, not the device's profile id — so `/routines/run/<run>` asks every bot which of them ran it. The other boundary, a bot's own path plus a second resolved path, is two addresses and two rules for one screen; this is one read and one address.
- **A run's status stays on the run's screen.** Made by the agent: the bar used to open the row when a delivery published one and draw a summary inline when it did not; with every bar opening the screen, the failed run's error and how long it took are the screen's to say rather than a summary the reader only sees for some runs.
- **Rows an older plugin published are hidden, not deleted.** Made by the agent: the device may hold a run whose ledger entry has aged out, and an old `/c/routine-…` link is a way back to it; hiding them is one rule in one place, deleting them is data lost on a device that cannot get it back.
- **`routine_message` stops being a session kind.** Made by the agent: a session kind is one the app has a chat for, and with no chat record there is nothing to admit it against, nothing to mute by thread, and no chat to mark read.
- **This session decides its own gates.** Made by the agent: the request states the behaviour exactly — a delivery is a notification, never a row, and every run stays reachable from the routines section — and the plan is read with the pull request.

## Risks

- A routine's notification no longer carries a Mark as read: with no chat record there is nothing to hold read, so the button goes for this kind and the run is answered by its tap and by the screen that opens.
- A run older than the ledger's newest runs of its job is not on the routines screen, as before; its old `/c/routine-…` address is the way back to it.
- Hermes's `per_job` bound still caps the ledger read, so a routine that runs many times a day shows the newest of them.

## Not now

- Pushing a routine's notification through the registry's conversation grouping on Android — a routine's notice is not a chat's, so it stands as its own entry.
- A routine's own notification settings row ("notify only on failure") — Hermes's `cron.delivery.notify` is the switch, and it is the host's.
