# Canvas, a board of widgets over the pages a bot makes

Ask for a page and your bot builds it, checks it and keeps it current. Any canvas can have a widget.
Canvas opens on a board of your widgets from every bot, then every canvas, with a start box at the
bottom offering Page and Widget. A canvas opens full
size, with its changes beside it on a wide screen and over it on a phone. The same widgets sit on
the Android home screen.

- **Screen:** `CanvasScreen` in `src/components/canvas-screen.tsx`
- **Stories:** `Redesign/Screens/Canvas` in `src/components/redesign-screen-canvas.stories.tsx`

The rules every screen shares are in [DESIGN.md](../../DESIGN.md). This file holds what is
particular to this screen.

## Moments

Each moment is one Screens story. A line reads: the story's name in bold, the screen's
`start`, the moment's tag, then the device it was drawn on (no device means a phone). The note
under it is what the moment shows. `scripts/test-redesign-screens.tsx` reads this list, so a story
named, tagged or started unlike its line here fails the tests.

### On a phone

- **Canvas** · `home` · New in the app · phone
  Your board of live widgets, then every canvas, with the bottom box offering Page and Widget and a + sheet of ideas and files.
- **No canvases yet** · `empty` · New in the app · phone
  The home keeps its board and Canvases sections, each with one line in place of its tiles or cards, and the start box at the foot.
- **A canvas** · `page` · Works today · phone
  The page the bot wrote, full screen. Change it or open its widget.
- **Standalone** · `standalone` · Works today · phone
  Opened from its home-screen shortcut, the page is the whole screen: no head, no list, edge to edge.
- **Its widget** · `widget` · Works today · phone
  The widget on a 4×4 home screen grid drawn in lines: drag its corner and it snaps to 2×2, 4×2 or 4×4. Refresh as a stepper under it, then its actions as list rows.
- **Upgrade a widget** · `widgetlegacy` · Works today · phone
  A legacy HTML widget can keep its gateway PNG refresh or request a new local layout.
- **Local layout needed** · `widgetmissing` · Works today · phone
  Without gateway raster support, a local layout is needed for Android background refresh.
- **On the home screen** · `homescreen` · Works today · phone
  The same widgets on Android. Tap one to open the canvas.

### Make and change

- **The plan waits** · `plan` · Works today · phone
  Approve or Stop. Typing changes the plan.
- **Point at a part** · `point` · Works today · phone
  Tap a part of the page, then say what to change.
- **Options** · `options` · Works today · phone
  The … menu: widget, pin, settings, home screen, archive, delete.
- **Settings** · `settings` · Works today · phone
  Mark, wiki backup, tools it may use, export.

### Widgets

- **New widget, from the board** · `newwidget` · New in the app · phone
  Say what it shows. It goes on a new canvas or one without a widget.
- **A canvas without a widget** · `makewidget` · Works today · phone
  One box. The bot adds it and checks it like any change.
- **Arrange the board** · `edit` · New in the app · phone
  Take widgets off, step through the sizes the widget supports.
- **Choose a widget** · `picker` · Works today · phone
  Android’s picker when you add a Gots Canvas widget.

### On a desktop

- **Canvas** · `home` · New in the app · desktop
  Board, then canvases. The start box sits at the foot with Page and Widget, and the + sheet holds ideas and files.
- **Change it** · `changes` · Works today · desktop
  Page beside its changes: the box, the build, versions to go back to.
- **Reading the canvases** · `loading` · Works today · desktop
  Canvas waits on its host read when there is no saved board: skeleton cards then the content fades in.
- **Saved board while reading** · `cachedloading` · Works today · desktop
  The device-owned board stays visible with saved data while the host list loads; creation waits.
- **Saved board while away** · `cachedaway` · Works today · desktop
  The saved board stays visible with a host-away message, without a creation box.

### On a tablet

- **While it builds** · `building` · Works today · tablet
  Plan, build, check on phone and tablet, then one new version.
- **Its widget** · `widget` · Works today · tablet
  The same local layout has an Android home screen pin action; gateway fallback is available for older widgets.

### Shared canvases and every bot

- **From the Gallery** · `foreign` · Works today · desktop
  Locked down until you trust it. A newer Gallery version shows with Update; one that needs a newer
  plugin says which.
- **Every bot’s canvases** · `everyone` · New in the app · desktop
  Picked in the Roster. Faces show whose canvas it is.

## Rules

The board's own measures and rules for this screen, as the canvas wrote them.

### Sizes

- Widget tiles: 170 px a step, so 2×2 is 170 × 170, 4×2 is 356 × 170 and 4×4 is 356 × 356.
- The widget sheet's grid: 4 × 4 cells of 77 px with 16 px gaps, so two cells are one 170 px step;
  it scales down to fit a phone sheet.
- Board columns: 2 on a phone, 4 on a tablet, 5 on a desktop.
- Changes beside a page: 380 px. On a phone they cover the page.

### Where Canvas lives

- Stays one of the places, after Threads.
- Opens on the board, then the canvases.
- A canvas opens full size. Changes sit beside it, or full screen on a phone.
- Opened from its home-screen shortcut, a canvas stands on its own: no head, no list lane, no
  Places dock, edge to edge, and a back press arms the exit rather than stepping into the app.
- Its header: back, the mark and title, then Widget and Change it, which are icons below a desktop
  (a phone leaves Widget to the menu), and the … menu.
- Pinned canvases come first in the list.

### The widget sheet

- The widget stands on a home screen's grid, drawn as hairlines down the middle of the gaps between
  cells, at the top left, drawn at its size.
- Drag the corner: a frame follows the finger and the widget snaps to the nearest of 2×2, 4×2 and
  4×4, drawn at that size as it goes. There is no tall 2×4. A tap on a cell sizes it to the smallest
  size that reaches it, and the corner, 44 px whatever the grid's scale, takes the arrow keys.
- No size label: the grid says it. A size the widget isn't made for is drawn faded inside a dashed
  frame, with Not made yet over the grid and a line saying to ask for it in Change it.
- Light or dark is one icon button over the grid. Under a divider, Refresh is a stepped slider from
  15 min at one end to By hand at the other, the pace named in the accent colour. Under another, the
  actions as Material 3 list rows with icons: Add to home screen, Enable local background refresh
  (only for a legacy HTML widget, greyed while a build runs), Refresh now and Remove widget, the last
  in the destructive colour. No buttons pinned at the foot.

### The board

- Your widgets from every bot, in one grid.
- Sizes 2×2, 4×2 and 4×4, as the widget allows.
- Edit: take one off, move it one place earlier, or step through its sizes. Plus adds a new one.
- Prefer local widgets drawn from the versioned layout; HTML-only widgets use the sandbox locally where possible and keep the original gateway PNG fallback.

### What widgets do today

- One widget per canvas, written by the bot.
- The app draws layout v1 from saved canvas documents in light and dark. Android renders the same layout into a bitmap; HTML-only widgets retain host-rasterized background refresh.
- Refresh every 15 minutes to a day, or by hand. Local launcher widgets can redraw the last cached snapshot without connectivity; Android schedules background work inexactly. Saved/partial data is marked and no new host data is invented.
- Read-only data and allowed tools only. Tap opens the canvas.
- Android home screen only.

### Making and changing

- Each ask is one build: plan, build, check, publish.
- The plan is the bot’s own words, a sentence or two, and it can wait for your OK.
- Checked on phone and tablet sizes, light and dark.
- The start box makes the canvas directly, on an empty home too: there is no New canvas sheet.
- The start box takes files: a picked or pasted file uploads under the canvas's own chat before the canvas is created, under the ten-file and 9 MB caps, and the first turn's body names each file with its host path.
- Every change is a version. Going back makes a new one.

### Motion

- Opening a card is a forward page change: the detail slides in from the right while the board fades, and Back slides it out to the right.
- Back from a canvas uses the backward slide.
- Canvas while its host read is pending draws skeleton cards, and a canvas waiting on its page draws skeleton rows; the content fades in when it lands. Under reduced motion the rows do not pulse and the content appears without a fade.

### What this needs, honestly

- Works today: making, its files on a new canvas, changing, the plan and its OK, pointing, versions, widgets and their
  pictures, the libraries a page can ask for, tools a page may use, the Gallery, import and export,
  wiki backup, pin and archive.
- New in the app: the board, its layout and sizes, New widget, the new page chrome and every
  bot’s canvases in one list (drawn, not reachable yet).
- App-only for now: the board is kept on this device, so another phone or computer has its own.
- Not in the new app yet: a canvas needs its host, since the new app keeps no copy to use
  offline. Every bot's canvases in one list is drawn here but has no way in
  yet, since the new app's Roster doesn't open it.
- Needs plugin work: more than one widget per canvas, and widgets you can tap into, like a tick
  or a toggle.
- Future: alerts when a widget’s value crosses a line.

### Open choices, and what the app does until you pick

- One board for all your devices, or one per device? One per device for now.
- Does the board show every bot, or only the current one? Every bot.
- More than one widget per canvas? One, as the host keeps today.
- Does Plus make a new canvas or pick one? Plus is New widget, which offers both.
