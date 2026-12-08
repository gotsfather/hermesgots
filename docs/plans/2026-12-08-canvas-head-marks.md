# A canvas's head carries its marks, its build and its way back

## Goals

- **G1** One menu on the head. The canvas's marks — Pin, Archive and Delete — are drawn from one
  component on both of its screens, the page and the edit chat, and one confirmation asks about the
  delete wherever it is reached.
- **G2** The split's back. Where the Canvas list stands beside the item, picking another canvas
  replaces the one before it and the head draws no leading control; on a phone the page still leads
  back to the list, and back from the lane is the list's own.
- **G3** The line says one state at a time: the host being away, then a plan waiting for the reader's
  OK in the warning ink, then a build with its spinner, then the bot's name, the version and a slow
  read's Syncing.
- **G4** The words name the screen a control goes to: *Back to Canvas*, *Back to the page*, and
  *Edit canvas* in the options sheet.

## Non-goals

- The bot's name and the version stay in the line; dropping them is PR 2's.
- No context ring, and no floating *Make a change* control.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| UI — `src/components/canvas-menu.tsx` | new | G1 | `scripts/test-canvas-menu.tsx` |
| UI — `src/routes/canvas.tsx` (`CanvasHead`, `CanvasView`, `CanvasEdit`) | changed | G1, G2, G3, G4 | `scripts/test-canvas-screen.tsx`, e2e `canvas` |
| UI — `src/components/canvas-consent.tsx` (`CanvasOptions`) | changed | G4 | `scripts/test-canvas-consent.tsx` |
| UI — `CanvasTile` / `CanvasList` in `src/routes/canvas.tsx` | changed | G2 | `scripts/test-canvas-tiles.tsx` |
| Pane rule — `src/lib/pane.ts` (`useCanvasPane`) | affected | G2 | `scripts/test-canvas-tiles.tsx`, e2e `canvas` |
| Record — `docs/adr/0130-*.md`, `docs/agents/app-layout.md`, `docs/e2e-flow-audit.md` | changed | G1, G2 | `scripts/test-e2e-registry.mjs` |

## Flows

### F1: a reader deletes a canvas from either screen (changed). Test: "the menu on a canvas's head asks once, wherever it stands"

```mermaid
sequenceDiagram
  actor Reader
  participant Head as CanvasHead
  participant Menu as CanvasMenu
  participant Host as the canvas's host
  Reader->>Head: …
  Menu-->>Reader: Pin, Archive, Delete
  Reader->>Menu: Delete
  Menu-->>Reader: Delete <title>?
  rect rgb(255, 245, 200)
  Reader->>Menu: Delete
  Menu->>Host: DELETE /canvases/<id>
  end
  Host-->>Menu: deleted
  rect rgb(255, 245, 200)
  Menu-->>Reader: Canvas deleted. — and the list is where they land
  end
```

### F2: a reader switches canvases in the lane (changed). Test: e2e `canvas`, the split's leg

```mermaid
sequenceDiagram
  actor Reader
  participant List as Canvas lane
  participant Address as the address bar
  participant Page as CanvasView
  Reader->>List: press another tile
  rect rgb(255, 245, 200)
  List->>Address: replace /canvas/<id> — no rung is added
  Address-->>Page: the new canvas, no leading control beside the list
  end
  Reader->>Page: Android back
  Page-->>Reader: the list's own back — the app's exit, never the canvas before
```

### F3: the page reaches its chat (changed). Test: "the options sheet offers Edit canvas, and the page head no longer flips"

```mermaid
sequenceDiagram
  actor Reader
  participant Page as CanvasView
  participant Sheet as CanvasOptions
  participant Chat as CanvasEdit
  Reader->>Page: press the title block
  Page-->>Sheet: Options
  Reader->>Sheet: Edit canvas
  Sheet->>Chat: push /canvas/<id>/edit
  Chat-->>Reader: Back to the page
```

## Steps

1. **The head's marks and the sheet's door.** Extract `CanvasMenu` (the `BarMenu` with Pin, Archive and
   Delete, its `ConfirmDestructive` and the delete's sentence) and draw it in `CanvasHead`'s actions on
   both screens. Take the page's pencil off the head and put *Edit canvas* in `CanvasOptions`, which
   pushes the edit address with `pageBehind` exactly as the pencil did — so the chat is still one press
   away, from the door it now shares with the rest of the canvas's options. Amend ADR 0130's "the
   page's head carries no menu" note. Goals: G1, G4. After: none. Layers: the menu (new), `CanvasHead`,
   `CanvasOptions`, `CanvasEdit`. Check: `scripts/test-canvas-menu.tsx` — red on a page head with no
   menu, green with one; and `scripts/test-canvas-screen.tsx`'s page-head case, red on the pencil it no
   longer draws.

2. **The split's back.** `CanvasTile`'s `Link` takes `replace`, `CanvasList` passes it where a pane
   stands, and `CanvasView` asks `useCanvasPane` rather than `depth()` for whether a leading control is
   drawn — no lane beside, *Back to Canvas*; lane beside, none. The edit screen's way back to the page
   says *Back to the page*. Goals: G2, G4. After: 1. Layers: `CanvasTile`, `CanvasList`, `CanvasView`,
   `CanvasHead`. Check: `scripts/test-canvas-tiles.tsx` — red, the lane's press is a PUSH; green, a
   REPLACE — and the e2e `canvas` flow's split leg at 1280, red with *Back to Canvas* beside the lane.

3. **The line.** `CanvasHead` decides the line in one order: away, then a waiting plan's *Waiting for
   your OK* in `text-warning-ink`, then *Building…* with a `Spinner`, then the bot's name, its version
   and Syncing. Goals: G3. After: 1. Layers: `CanvasHead`. Check: `scripts/test-canvas-screen.tsx`,
   red on a head that says the bot's name while its plan waits; green on the warning ink and the one
   state.

4. **The record.** ADR 0130's amendment says what the two heads now carry, `docs/agents/app-layout.md`
   says where the menu lives, and the `canvas` flow's audit row gains the split's leg. Goals: G1, G2.
   After: 1, 2, 3. Layers: the record. Check: `scripts/test-e2e-registry.mjs` passes with the row.

## Decisions

- **One component owns the menu, its question and its sentence.** Made by the agent: the boundary could
  as well have stopped at the `BarMenu` rows and left the confirm on each screen, but then two screens
  keep the same `deleting` state and the same toast, and one of them drifts. KISS and YAGNI both point
  at the narrower surface: three props.
- **The page's pencil goes, and *Edit canvas* takes its place.** Made by the agent: the request names
  *Edit canvas* in the options sheet and no longer names an Edit control in the head, and ADR 0130's
  one-door rule is what put the page's title on the options in the first place. Keeping both would be
  two doors to one screen.
- **A phone's page always leads to the list.** Made by the agent: the request asks for the leading
  control to be a function of the lane (`useCanvasPane`), not of history depth, and ADR 0130's tiers
  already make back a rung of list → page → chat. The app's own entry on a phone therefore leads to the
  list rather than to the drawer.
- **The line keeps the bot's name and the version.** Made by the agent, because the request says PR 2
  drops them; this PR only puts the build states ahead of them.

## Risks

- The page's head loses the pencil, so a reader who learned that control finds the chat under the
  options sheet instead. The e2e flow's own press is updated with it.
- At 1280 the head draws no leading control, and a canvas opened cold there has no rung behind it: back
  leaves the app, which is the list's back too.
- A canvas opened from a pinned sidebar row on a phone now leads to the list rather than to the drawer.

## Not now

- Dropping the bot's name and the version from the line, from PR 2 of the same request.
- A context ring, and a floating *Make a change* control, both declined by the request.
