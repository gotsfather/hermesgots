---
status: accepted
---

# A keystroke in `app-next` draws the composer, not the bot's hub

`BotHubFor` (`app-next/src/screens/bot-hub.tsx`) calls every place's hook on every render: chat, threads,
projects, code, routines, meetings, research, canvas, shelf, profile and settings. Chat's words were
`useState` in `useChatPlace`, so each key ran all of them again. On a CPU slowed 4x that was about 22 ms
of work per key, over a 16 ms frame.

**So the words being typed live in a `Draft` (`app-next/src/lib/draft.ts`), outside React state.**
`DraftComposer` reads the words and draws the box. The hub holds the `Draft`, reads it when it sends, and
subscribes through `useDraftWith` only to values picked from the words that change what it draws: the
`/` or `@` token a pick menu opens on, and whether words wait to go while the bot works. A key that
changes neither draws nothing above the box. The mic's take writes into the same `Draft`.
`useThreadStart` takes one too, so `useVoiceTake` has one way to read and write words.

**`scripts/test-hub-keystrokes.tsx` holds the hub to it.** It counts the commits in which `BotHubFor` ran,
read from React's own hook lists through the DevTools hook (`scripts/component-renders.mjs`), not from
timing. Four keys must draw the box four times and the hub not at all. A `/` must draw the hub, which
proves the counter counts.

This doesn't make the hub draw less for anything else. A change to hub state (the drawer, Roster, search)
still runs all eleven places. Giving each place its own component is the next step.
