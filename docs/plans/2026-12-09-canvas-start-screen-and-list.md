# Canvas: a start screen, a list of rows, Edit in the head and Export in the menu

## Goals
- **G1** The composer that makes a canvas stands on a screen of its own at `/canvas/new`, opened by the list's New, and beside the list at the split widths — as New chat and New session do.
- **G2** The Canvas list draws rows in sections, like the Chat and Code lists, instead of a grid of picture tiles.
- **G3** A canvas's Edit is a button in its header, left of the `…` menu, and no longer a row of the options sheet.
- **G4** Export is a row of the `…` menu, and no longer a row of the options sheet.

## Non-goals
- No change to what a canvas's page is, how a build runs, or the tools a canvas declares.
- No change to the Canvas marks (Pin, Archive, Delete) or to the options sheet's name block, marks, backup switch and tools.
- No new list pill, and no change to the three pills (All, Building, Archived) or the search.

## Change map
| Layer | Status | Goals | Tested at |
|---|---|---|---|
| Canvas list screen (`routes/canvas.tsx`) | changed | G1, G2, G3 | `scripts/test-canvas-rows.tsx`, `scripts/test-canvas-screen.tsx` |
| Canvas start screen (`routes/canvas.tsx`, `CanvasNew`) | new | G1 | `scripts/test-canvas-new.tsx` |
| Routes (`App.tsx`) | changed | G1 | `scripts/test-canvas-new.tsx` |
| Canvas pane rule (`lib/pane.ts`, `useCanvasPane`) | changed | G1 | `scripts/test-canvas-new.tsx` |
| Canvas list rule (`lib/canvas-list.ts`) | changed | G1, G2 | `scripts/test-canvas-list.mjs` (unit) |
| Canvas marks menu (`components/canvas-menu.tsx`) | changed | G4 | `scripts/test-canvas-menu.tsx` |
| Canvas options sheet (`components/canvas-consent.tsx`) | changed | G3, G4 | `scripts/test-canvas-consent.tsx` |
| Docs (`docs/agents/app-layout.md`, `docs/adr/0234-…`) | changed | G1–G4 | review |
| End-to-end flow (`scripts/e2e/canvas.mjs`) | affected | G1, G3, G4 | `pnpm e2e canvas` |

## Flows
### F1: A reader makes a canvas from the list (changed). Test: "the foot's New opens the screen that makes one"
```mermaid
sequenceDiagram
  actor User
  participant List as Canvas list
  participant Route as Routes
  participant Start as Canvas start screen
  participant Host as Canvas store
  User->>List: presses New
  rect rgb(255, 245, 200)
  List->>Route: navigates to /canvas/new
  Route->>Start: draws the start screen (item lane at split widths)
  end
  User->>Start: types in the chat's own field and sends
  Start->>Host: startCanvas(bot, prompt, files)
  Host-->>Start: the new canvas's record
  Start-->>User: the new canvas opens
```

### F2: A reader picks a canvas from the list (changed). Test: "a canvas is a row of the list, in name order"
```mermaid
sequenceDiagram
  actor User
  participant List as Canvas list
  participant Pane as Item lane
  User->>List: types in the search, presses a pill
  rect rgb(255, 245, 200)
  List-->>User: one flat list of rows by name, each with its bot's face
  end
  User->>List: presses a row
  List->>Pane: opens the canvas (a step on a phone)
```

### F3: A reader changes a canvas's page or saves it (changed). Test: "the head's Edit steps onto the chat"
```mermaid
sequenceDiagram
  actor User
  participant View as Canvas page
  participant Menu as Marks menu
  participant Sheet as Options sheet
  User->>View: presses Edit in the header
  rect rgb(255, 245, 200)
  View-->>User: the canvas's chat (no sheet, no row)
  end
  User->>Menu: opens …
  rect rgb(255, 245, 200)
  Menu-->>User: Pin, Archive, Export, Delete
  end
```

## Steps
1. **A start screen at `/canvas/new`, and the foot's New opens it.** Goals: G1. After: none. Layers: Canvas start screen, Routes, Canvas pane rule, Canvas list rule, Canvas list screen. Check: `pnpm test:component` on `scripts/test-canvas-new.tsx` — red before, green after; `scripts/test-canvas-create.tsx` mounts the create form at its own address. Done.
2. **The list draws rows, flat and in name order, instead of tiles.** Goals: G2. After: 1 (the list no longer draws the hero above its rows, which step 1 removes first). Layers: Canvas list screen, Canvas list rule. Check: `scripts/test-canvas-rows.tsx` and `scripts/test-canvas-list.mjs` — red before, green after. Done.
3. **Edit is a button in the head.** Goals: G3. After: 2. Layers: Canvas list screen, Canvas options sheet. Check: `scripts/test-canvas-screen.tsx` — red before, green after. Done.
4. **Export is a row of the `…` menu.** Goals: G4. After: 3. Layers: Canvas marks menu, Canvas options sheet. Check: `scripts/test-canvas-menu.tsx` and `scripts/test-canvas-consent.tsx` — red before, green after. Done.
5. **The docs say what the screens now do.** Goals: none (records steps 1–4). After: 4. Layers: Docs. Check: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm e2e canvas` after updating its step.

## Decisions
- **The list's rows are flat, in name order, under the pills.** Made by the user (Q1), because the pills are the list's own narrowing and a shelf is found by name rather than by the section a canvas's state would put it in; a pin is a mark on its row, not a band above the rest.
- **The start screen is an address, `/canvas/new`, not a sheet over the list.** Made by the agent: it is the third of the family New chat and New session belong to (ADR 0230), and the pane rule already keeps a list beside the screen it starts something on; a sheet would be a second way to start a canvas.
- **At the split widths `/canvas` with no canvas to open lands on the screen that makes one,** rather than drawing the composer inside the list. Made by the agent: the composer now has one home, and the lane is never blank.
- **Archived canvases keep their own pill.** Made by the agent: the pills are already the list's own narrowing, and moving archived into a second band would leave the Archived pill nothing to keep.
- **Edit shows only where the screen draws no chat beside the page (the phone page),** which is the rule the sheet's row already followed. Made by the agent: at a display's width the chat already stands beside the page.
- **Boundary: steps are cut by what the reader can see (a screen, the list, a head, a menu), not by component.** Made by the agent: every step's check is one component test file, where a component-cut step would need three files partly rewritten before anything could be seen; the other boundary would be "one step per file", which is bigger and checked by nothing.

## Risks
- The rows lose the picture a tile showed; the bot's face and the canvas's own mark stay as the row's mark, and the picture is one press away on the page.
- A canvas's `image` is still chosen in the mark picker and read by nothing in a list, which is a question for later rather than a break.
- `scripts/e2e/canvas.mjs` and the component tests that reach the tiles, the hero and the sheet's two rows all change in the same PR.

## Not now
- A thumbnail on a row's mark, from the canvas's `image`. Left out because `ItemRow`'s mark is a 40px disc and the picture would need a new row shape.
- Sections folded by pill, so Building is its own section. Left out because the pills already narrow the list.
