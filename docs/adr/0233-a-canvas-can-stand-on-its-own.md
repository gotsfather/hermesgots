# A canvas can stand on its own on the home screen

A canvas is something a reader uses, not just a document they keep: a tip calculator, a tracker, a
dashboard. Opening the app, then Canvas, then the canvas is three steps between a reader and the
thing they made. On Android, the app itself can offer a home-screen icon for anything it names.

**The Canvas `…` offers Add to Home Screen, and the open canvas becomes an icon of its own.** The
press pins one Android shortcut, labelled with the canvas's title and wearing the canvas's chosen
mark — its lucide icon or its emoji — or the frame every unmarked canvas draws, on the app launcher
icon's navy plate. A tap opens the canvas's page at `/canvas/<id>?standalone=1`, which stands as an
app of its own: no control back to the Canvas list, no drawer's door, and no back guard, so Android's
press leaves the app rather than walking into it.

The row exists only where the bridge carries the `HomeShortcut` plugin: the Android app, on a launcher
that supports pinned shortcuts. The web's install is the whole PWA and can carry one icon and one
start address, so the browser draws no row rather than one that could only fail.

The icon is drawn on the page as a PNG because Android cannot read the app's lucide set. That keeps
one rule for a mark: the row, the picker and the home-screen icon all read `canvas-marks.ts`, and the
frame is what a canvas with no mark wears everywhere. A launcher that refuses the pin, and an APK
from before the plugin, are the only refusals the app can honestly report; the pin dialog is
Android's own, so the app says nothing when the request is sent.

## Considered and rejected

- **A per-canvas web app manifest.** A browser could install a canvas as its own app from a manifest
  whose `start_url` and icon are the canvas's. But the manifest has to be a server route served with
  its own content type, Chrome decides when to offer the install, and the app's own menu cannot ask
  for it. The Android shortcut is the one path the app controls.
- **A shortcut to the canvas's chat.** A canvas is its page; the chat is how it changes. The icon
  should open the thing the reader made.
- **A success toast.** Android's launcher asks the reader to confirm the pin in its own dialog, and
  the app can only know that the request was sent, not that it was accepted. A toast would be the app
  guessing at the launcher's answer.
- **Unpinning from the canvas's menu.** A pinned shortcut belongs to the launcher: the reader removes
  it the way they remove any home-screen icon. A second row that claimed to do it would be a promise
  the app cannot keep on every launcher.

## Consequences

- `scripts/test-canvas-shortcut.mjs` holds the link, the path, the mark and the SVG as rules;
  `scripts/test-canvas-menu-android.tsx` stands in for the phone and reads the call it receives;
  `scripts/test-canvas-screen.tsx` proves the standalone page draws no way back.
- The native plugin is Kotlin and the app's gates cannot compile it: `lintDebug` and the APK build in
  CI are its first real compile.
- Pinning again after a rename or a re-mark updates the shortcut already on the home screen, since a
  shortcut's id is the canvas's (`canvas:<id>`).
- A canvas opened as its own app keeps the options sheet, so its name, mark, edit and delete remain
  reachable; only the app's navigation is gone.
