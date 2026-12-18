# The Previewer, a file beside the chat

Tap a file and it opens beside what you were doing: a panel on the right from a tablet up, a sheet
that leaves the top of the screen showing on a phone. Pictures open on the chat's or the folder's
other files, with Details one tab away. Notes open on Read, and Write edits the markdown where the
host can save it. Ask about this sends the file back to the bot with your question. A command
from a reply's work opens in the same frame, whole (see [chat.md](chat.md)).

- **Screen:** `PreviewerScreen` in `src/components/previewer-screen.tsx`
- **Stories:** `Redesign/Screens/Previewer` in `src/components/redesign-screen-previewer.stories.tsx`

The rules every screen shares are in [DESIGN.md](../../DESIGN.md). This file holds what is
particular to this screen.

## Moments

Each moment is one Screens story. A line reads: the story's name in bold, the screen's
`start`, the moment's tag, then the device it was drawn on (no device means a phone). The note
under it is what the moment shows. `scripts/test-redesign-screens.tsx` reads this list, so a story
named, tagged or started unlike its line here fails the tests.

### Pictures

- **A picture** · `image` · New in the app · phone
  The picture fills the sheet, with the chat's other files in a grid under it. Pinch or double tap
  zooms, and a zoomed picture drags. Tap one to open it here.
- **A picture** · `image` · New in the app · desktop
  The same, in a wider panel beside the chat, which stays as it was. The wheel or a trackpad pinch
  zooms at the pointer.
- **Details** · `details` · New in the app · phone
  The picture's shape, when and where; the second tab, after Same chat.

### Notes

- **A note** · `note` · New in the app · phone
  Read draws the markdown as a reply is drawn.
- **A note** · `note` · New in the app · tablet
  The same, in the panel. Ask about this sits at its foot.
- **Change a note** · `write` · Needs plugin work · phone
  Write shows the markdown, wrapped, since nothing on a phone scrolls sideways. Save and Undo count
  the lines changed.
- **Change a note** · `write` · Needs plugin work · desktop
  The panel widens, with line numbers and a live preview beside the markdown. Long lines scroll.
- **Soul, User and Memory** · `soul` · Works today · phone
  A bot's own files open on Write. Save keeps them on the host; Delete file starts one again.
- **Leave without saving** · `discard` · New in the app · phone
  Closing with changes asks “Discard changes?” first.

### Other files

- **A page** · `page` · Works today · phone
  A page the bot made runs locked down in the panel, as it does today.
- **Any other file** · `file` · Works today · phone
  A file the app can’t draw says so and offers Download.
- **Couldn’t open it** · `failed` · Works today · phone
  The host's own sentence, and Try again.
- **While it opens** · `loading` · Works today · phone
  A file while the host read is pending: skeleton rows in place of the picture or words, then the file fades in.

## Rules

The board's own measures and rules for this screen.

### Sizes

- Panel: 460 px from the right edge from a tablet up. A picture widens it to 720 px, at most 56% of
  the screen; writing on a desktop widens it to 880 px, at most 72% of the screen.
- Phone sheet: leaves 4.5rem of the screen showing at the top, with a handle and 28 px corners.
- Header: the file's icon, its name and one line under it (size and who made it, or “Edited · not
  saved”), then Previous file, Next file and Close, each 44 px.
- Buttons: 44 px, one line each.
- Picture: fills the room above its tabs, at least half the screen's height, drawn whole.

### Motion

- A picture's Details and Same chat tabs, a note's Read and Write tabs, and the Previous file and Next file arrows slide the old body out and the new body in side by side by the body's full width, in their direction with no fade, clipped to the body's box. Under reduced motion the slide becomes the brief 100 ms fade.
- A file while the host read is pending draws skeleton rows, then fades the file in. Under reduced motion the rows do not pulse and the file appears without a fade.

### Where it opens

- Chat: a file chip in your message, or a file a reply named with a `MEDIA:` tag. Same chat lists the files in this chat.
- Chat: a command in a reply's work opens whole in the same frame, titled Terminal, with Command and Output (see [chat.md](chat.md)). Only one of the two shows at a time: opening a command closes a file, and opening a file closes the command.
- Projects: Made lately and All files. Same folder lists the files in that piece of work.
- Code: a file in Made. Same folder lists the files in that library folder.
- Bot profile: Soul, User and Memory.
- Shelf: Read on a saved file opens it here when the app can draw it. A link, and a file it
  can't draw such as a PDF, opens in the browser.
- Canvas keeps its own full-size page.

### What this needs, honestly

- Works today: signed links to any file the host keeps (ten minutes each), notes and pages read
  from them, pages run locked down, Download, and saving Soul, User and Memory.
- Works today: Ask about this sends the file back by its path on the host, as the old app's
  attachments do.
- New in the app: the panel and sheet, Details, the Same chat and Same folder tabs, Read and Write
  tabs, line numbers, the lines changed count, the live preview and Discard changes.
- Needs plugin work: saving any other note. The host has no route that writes a file outside Soul,
  User and Memory, so Write shows only where Save works.
