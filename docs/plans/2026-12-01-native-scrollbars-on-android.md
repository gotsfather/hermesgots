# The Android app keeps Android's scrollbars, and a row of pills has none

## Goals

- **G1** On the Android app, the scrollbar is the platform's: the app draws no rail of its own, a
  screen's right gutter is the screen's, and the bar appears as Android draws bars.
- **G2** A row of pills — the sideways chip strips, and the sidebar's stacked pill rows — never
  shows a scrollbar, in any engine.

## Non-goals

- The web's own bar: the ink mixed to 18% and 35%, the 800ms quiet, the WebKit twin. It stays
  exactly as it is on the web.
- A bar on content that really scrolls — a code block, a table, a strip of media tiles — which
  keeps whichever bar its platform draws.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| Stylesheet (`app/src/index.css`) | changed | G1, G2 | `app/scripts/test-native-scrollbars.tsx` |
| Platform (`app/src/lib/platform.ts`) | changed | G1 | `app/scripts/test-native-scrollbars.tsx` |
| Startup (`app/src/main.tsx`) | changed | G1 | `app/scripts/test-native-scrollbars.tsx` |
| UI strips (`chip.tsx`, `conversation-list.tsx`, `chat.tsx`, `chat-body.tsx`, `question-card.tsx`, `repos.tsx`, `meetings.tsx`, `research.tsx`) | changed | G2 | `app/scripts/test-native-scrollbars.tsx`, which mounts `ChipRow` and the sidebar; the other strips are the headed probe's and the reviews' check |
| Decision record (`docs/adr/0184-…`) | new | G1 | — |

## Flows

### F1: the Android app scrolls a screen (changed)

```mermaid
sequenceDiagram
  actor Reader
  participant Startup as Startup (main.tsx)
  participant Platform as Platform
  participant CSS as Stylesheet
  Reader->>Startup: opens the app
  rect rgb(255, 245, 200)
  Startup->>Platform: is this the native app?
  Platform-->>Startup: yes, on Android
  Startup->>CSS: marks <html data-native>
  end
  Reader->>CSS: scrolls a list
  CSS-->>Reader: the platform's own bar, and no rail in the gutter
```

Test: "a native boot marks the document, and a browser leaves it unmarked".

### F2: a reader scrolls a row of pills (changed)

```mermaid
sequenceDiagram
  actor Reader
  participant Strip as UI strip
  Reader->>Strip: swipes the filter chips sideways
  rect rgb(255, 245, 200)
  Strip-->>Reader: the row moves, and no bar is drawn under it
  end
```

Test: "a strip of pills wears the one word that hides its bar in every engine", and "the sidebar's
stacked pill rows draw no bar".

## Steps

1. **The regression test: the marker, and the strips that forget their bar.** Prepares: 2, 3.
   Layers: stylesheet, platform, startup, UI strips. Check:
   `cd app && node --max-old-space-size=1536 --test --test-force-exit --import ./scripts/component-hooks.mjs scripts/test-native-scrollbars.tsx`
   — red first: the module had no `markNativeScrollbars`, and the chip row and the sidebar's nav
   carried no `no-scrollbar`. Done.
2. **The Android app stops drawing its own rail.** Goals: G1. After: 1. Layers: stylesheet,
   platform, startup. Check: the same command, with the marker's test green; the headed probe reads
   a 10px rail on a list scroller with no mark, and the platform's own bar once the mark stands.
   Done.
3. **A row of pills says `no-scrollbar`, in the one word the tree already imports.** Goals: G2.
   After: 1. Layers: UI strips, stylesheet. Check: the same command, all three tests green; the
   headed probe reads 0 under a chip strip, and the built stylesheet carries both of the utility's
   rules. Done.
4. **Record the decision.** Goals: G1. After: 2. Layers: decision record. Check: `pnpm lint`,
   `pnpm typecheck`, `pnpm test` and `pnpm build` pass, and the ADR is linked from the stylesheet's
   comment. Done.

## Decisions

- **Native means no authored scrollbar at all.** Made by the agent: the app's rail is the web's
  (ADR 0166 sized a gutter on it), and Android draws its own overlay bars, so the Android build
  gets the platform's and the web keeps the drawn one. The alternative — keeping the rail on
  Android and only recolouring it — is what the app does today, and is the bug.
- **The marker is `data-native` on `<html>`, set before the first render.** Made by the agent:
  React's first paint already needs the app, and a data attribute is what the stylesheet can read
  without a second class vocabulary (the tree already uses `data-scroll-idle` this way).
- **The sidebar's stacked rows count as pills.** Made by the agent: its nav is a vertical stack of
  rounded rows and it is the one vertical scroller a phone reader meets as chrome.
- **`no-scrollbar` rather than a rule of our own.** Made by the agent: shadcn's stylesheet is
  already imported and defines it with both the standard property and the WebKit twin
  (`node_modules/shadcn/dist/tailwind.css:88`), so the tree gains no second vocabulary.
- **The scroll-quiet listener does not start on the native app.** Made by the agent: there is no
  drawn bar for it to take away, and the platform fades its own.

## Risks

- **The Android WebView is not runnable here.** What was measured is Chromium's classic path in
  this image: a list scroller draws the app's 10px rail with no mark, and with the mark the
  platform's own bar decides — 15px classic there, where Android's is an overlay bar taking no
  width. The bet is that overlay width, so the device check is the thread's gutter: `THREAD_GUTTER`
  is 16px less the bar's width, and `pnpm e2e card-widths` is the flow that measures a reply's text
  against its header with the scrollbar balanced. Run it at a phone's width on the APK before merge.
- **The pill strips' opt-out is only as good as the engine.** `scrollbar-width` reached Chromium
  121; an older WebView ignores it and draws the app's 8px rail instead (measured: 8 for the
  shipped class list, 0 with `no-scrollbar`). The fix makes that engine-independent.
- **The sidebar loses its bar on the desktop web too**, since a strip has one look. If a long
  sidebar needs the bar back, it is a second class on that one element.
- **The marker lands in the first script**, before React renders, so no frame is painted with the
  web's rail; a crash before that line would leave the rail on screen with the crash card.
- **Three component tests failed in the full run and pass alone** (`test-bubble-bot.tsx`'s write
  test and `test-canvas-page.tsx`'s two table reads), so they are the suite's own load, not this
  change: each passes in its own process with the change applied.

## Not now

- The composer's strip of attachment tiles, which is content rather than chrome, from this hunt.
- `-ms-overflow-style`, which `no-scrollbar` also carries and nothing in the tree targets.
