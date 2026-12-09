# A canvas can be pinned to the Android home screen as its own app

## Goals

- **G1** The Canvas `…` menu offers **Add to Home Screen** in the Android app.
- **G2** The press pins the open canvas to the Android home screen, labelled with the canvas's title
  and wearing the canvas's chosen mark — its lucide icon or emoji — or the app's default canvas mark
  (the frame) where the canvas has none.
- **G3** A tap on that shortcut opens the canvas's page directly, as an app of its own: no control
  back to the Canvas list, and no drawer door either.

## Non-goals

- The web/PWA build. A browser's install is the whole app and cannot carry a canvas's mark, so the
  row is Android's alone.
- Unpinning or removing a shortcut from inside the app (Android's launcher owns that).
- A per-canvas WebAPK manifest or a second APK.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| Shortcut rules — `src/lib/canvas-shortcut.ts` | new | G2, G3 | `scripts/test-canvas-shortcut.mjs` |
| Android bridge — `android/.../HomeShortcutPlugin.kt`, `MainActivity.java`, `AndroidManifest.xml` | new | G2 | `scripts/test-canvas-menu-android.tsx` (the call it receives) |
| Menu — `src/components/canvas-menu.tsx` | changed | G1 | `scripts/test-canvas-menu-android.tsx`, `scripts/test-canvas-menu.tsx` |
| Screen — `src/routes/canvas.tsx` | changed | G3 | `scripts/test-canvas-screen.tsx` |
| Header — `src/components/chat/chat-header.tsx` | changed | G3 | `scripts/test-canvas-screen.tsx` |
| Link handler — `src/main.tsx`, `src/components/canvas-shortcut-links.tsx` | changed | G3 | the rules' unit test |
| Record — `docs/adr/0233-a-canvas-can-stand-on-its-own.md`, `docs/agents/app-layout.md` | new / changed | G1, G2, G3 | `pnpm lint`, `pnpm typecheck` |

## Flows

### F1: a reader pins a canvas (new). Test: "the menu pins the open canvas with its mark"

```mermaid
sequenceDiagram
  actor Reader
  participant Menu as CanvasMenu
  participant Rules as canvas-shortcut
  participant Phone as HomeShortcut
  Reader->>Menu: …
  Menu-->>Reader: Add to Home Screen, Pin, Archive / Delete
  rect rgb(255, 245, 200)
  Reader->>Menu: Add to Home Screen
  Menu->>Rules: pin the canvas (id, title, mark)
  Rules->>Rules: draw the mark on the app's plate
  Rules->>Phone: pin({ id, label, icon })
  Phone-->>Reader: Android's own Add to Home screen? dialog
  end
```

### F2: a tap opens the canvas as its own app (new). Test: "a canvas opened as its own app draws no way back"

```mermaid
sequenceDiagram
  actor Reader
  participant Phone as Android launcher
  participant Link as CanvasShortcutLinks
  participant Screen as CanvasView
  Reader->>Phone: tap the canvas's shortcut
  Phone->>Link: gots://canvas?id=<canvas>
  rect rgb(255, 245, 200)
  Link->>Screen: /canvas/<canvas>?standalone=1
  Screen-->>Reader: the page, no back control and no drawer door
  end
```

## Steps

1. **The shortcut's rules.** `src/lib/canvas-shortcut.ts` holds the link a canvas pins
   (`gots://canvas?id=`), the path a link opens (`/canvas/<id>?standalone=1`, or nothing for a link
   that isn't a canvas's), which mark an icon draws (emoji, a lucide name the app carries, else
   `frame`), and the SVG a mark is rasterised from. `src/components/canvas-shortcut-links.tsx` adds
   `CanvasShortcutLinks`, mounted beside `PushLinks` in `main.tsx`, which turns the link into that
   path. Goals: G2, G3. After: none. Layers: the rules, `main.tsx`. Check:
   `scripts/test-canvas-shortcut.mjs` — red on an unknown link, green on the canvas path and default
   mark. Done.

2. **The pin, and the row that asks for it.** `HomeShortcutPlugin.kt` pins a shortcut through
   `ShortcutManagerCompat.requestPinShortcut` with the label, the intent and the PNG the page draws;
   `MainActivity` registers it, the manifest takes `gots://canvas`, and `canvas-shortcut.ts` draws the
   plate and calls it. `CanvasMenu` gains an `above` row, shown only where
   `isNative() && Capacitor.isPluginAvailable("HomeShortcut")`. Goals: G1, G2. After: 1. Layers: the
   bridge, the menu, the rules. Check: `scripts/test-canvas-menu-android.tsx` — red with no row, green
   on the row, its call's `{ id, label }`; `scripts/test-canvas-menu.tsx` — the row is absent on the
   web. Done.

3. **An app of its own.** `CanvasView` and `CanvasEdit` read the `standalone` search param: the page
   draws no leading control and no drawer door, the edit screen keeps neither way back, and the
   no-page redirect carries the flag to the edit address. Goals: G3. After: 1. Layers: the screen, the
   header. Check: `scripts/test-canvas-screen.tsx` — red with a *Back to Canvas* at
   `/canvas/c1?standalone=1`, green with none and with the app's own back press. Done.

4. **The record.** The ADR says why the shortcut is Android's and what standalone changes;
   `docs/agents/app-layout.md` names `canvas-shortcut.ts` and the menu's new row. Goals: G1, G2, G3.
   After: 1, 2, 3. Layers: the record. Check: `pnpm lint` and `pnpm typecheck` pass with the docs in
   place. Done.

## Decisions

- **The shortcut opens the page with no back control, as its own app.** Made by the user (Q1), who
  chose "an app of its own" over the page as it is today.
- **A native pinned shortcut, not a browser install.** Made by the agent: an installed PWA carries
  one app icon and one start address, so a canvas's own icon and address can only be an Android
  pinned shortcut. The row is hidden wherever the bridge carries no such plugin (the web, and an APK
  from before this change).
- **The icon is drawn on the page and handed over as a PNG.** Made by the agent: Android cannot read
  the app's lucide SVG set, and drawing the plate here reuses the canvas's own mark rules, so one
  rule decides the row's mark, the picker's and the shortcut's.
- **The plate is the app icon's navy, with the mark in light ink.** Made by the agent: the app's
  launcher icon is a dark navy plate, and a canvas's mark takes the same family whatever theme the
  app is in (a home-screen icon does not follow the app's theme).
- **No success toast.** Made by the agent: Android's launcher shows its own Add to Home screen?
  dialog, and the app can only know the request was sent, not that the reader confirmed it; a
  refusal is the only thing the app can honestly say.

## Risks

- The native plugin cannot be compiled in this container (no Android SDK). The app's checks cover
  the JS bridge, the rules and the screens; the APK's `lintDebug`/assemble is the first real
  compile, in CI.
- A launcher that refuses pinned shortcuts shows the row and then a refusal, since the plugin can
  only answer at the press.
- An installed shortcut keeps its label and icon as they were pinned; renaming or re-marking the
  canvas and pinning again updates it, since the shortcut's id is the canvas's.

## Not now

- Removing a shortcut from the menu (the launcher owns pinned shortcuts).
- A shortcut for a canvas's chat or the app's home screen.
- A web/PWA per-canvas install, from the browser's own menu.
