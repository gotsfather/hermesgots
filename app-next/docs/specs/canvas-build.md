# Canvas build and edit, as a storyboard

A proposal, read in order: a first build from the ask to version 1, then a change to a canvas
that has a page, then History. Nothing in the live Canvas place changes until it is agreed. Where
this board and the Canvas board ([canvas.md](canvas.md)) disagree, this one is the proposal.

- **Screen:** `CanvasBuildBoard` in `src/components/canvas-build-board.tsx`
- **Stories:** `Redesign/Screens/Canvas build` in `src/components/redesign-screen-canvas-build.stories.tsx`

The rules every screen shares are in [DESIGN.md](../../DESIGN.md).

## Moments

Each moment is one Screens story, in the order a reader meets them.

### The first build

- **1 Ask for it** · `ask` · Works today · phone
  The start box on Canvas, words typed. Send makes the canvas at once.
- **2 It opens at once** · `first-plan` · New in the app · phone
  The canvas opens on its first build: what you asked, the steps, and a faint page where it will be.
- **3 The plan waits** · `first-wait` · New in the app · phone
  Only when the bot asks for an OK. Approve or Stop in place; typing changes the plan.
- **4 It builds** · `first-build` · New in the app · phone
  The step working now says what it is doing and for how long.
- **5 It checks** · `first-check` · New in the app · phone
  Checked on phone and tablet, light and dark, before anything goes live.
- **6 Version 1** · `first-live` · New in the app · phone
  The page lands, named by the bot. The strip says what it made; the box is ready for a change.
- **7 It didn't build** · `first-failed` · New in the app · phone
  The host's reason, with Try again and Edit the ask. No empty page that says nothing.
- **8 Left while it builds** · `away` · Works today · phone
  Its card on Canvas says where the build is, so leaving costs nothing.

### A change

- **9 A canvas** · `page` · New in the app · phone
  The page with the box under it. No Change it button to find.
- **10 Say what to change** · `typing` · Works today · phone
  Type, or point at a part first; the part is outlined and named in the box.
- **11 The change runs** · `changing` · New in the app · phone
  The page stays live. The strip shows your words, the step and Stop; more words join the change.
- **12 Its plan waits** · `change-wait` · New in the app · phone
  The strip opens into the plan, over the page, with Approve and Stop.
- **13 Version 5** · `change-live` · New in the app · phone
  The page swaps in place. The strip says what changed, with Undo, then folds away.
- **14 It didn't go through** · `change-failed` · New in the app · phone
  Still version 4, the reason in a line, and Try again.
- **15 History** · `history` · New in the app · phone
  What was asked and what each build made, oldest first, with Go back on each version.

### On a desktop

- **16 First build, desktop** · `desktop-first` · New in the app · desktop
  The build where the page will be, History open beside it.
- **17 A change, desktop** · `desktop-changing` · New in the app · desktop
  Page, strip and box in the middle; History beside it ends on the build working now.

## Rules

### One place to ask

- The box sits under the page on every size. A phone no longer covers the page to change it.
- While a build is open, what you type joins it, as the host already takes it.
- The header's Change it becomes History.

### The strip

- It stands over the box while a build is open, and for a few seconds after it ends.
- Working: the step's words, what you asked, three bars for plan, build and check, and Stop.
- A plan that waits opens the strip into the plan; a phone keeps the page above it.
- Ended: the new version with Undo, or Not changed with the reason and Try again, or Stopped.
- Tapping it opens History at that build.

### The first build

- The canvas opens at once on its build. Its title is New canvas until the bot names it.
- What you asked, then the steps or the plan, then a faint outline of a page.
- A failure says why, with Try again and Edit the ask.

### History

- Oldest first, as a chat reads: your words as bubbles, then a version, a failure or a stop.
- Go back on every version but the live one. Going back makes a new version.
- Beside the page from a tablet up, a sheet on a phone.

### What this needs, honestly

- Works today on the host: builds, plans and their OK, steps, versions, going back, failures and
  their reason, a request joining an open build.
- Needs app work: the strip, the box under the page, History, the first build in place of the page,
  and reading builds at the fast pace from the moment a change is sent.
- Needs plugin work: how long a step has run and the check's progress (2 of 4) are not on a build's
  row today; the bot naming a new canvas from its first build.
