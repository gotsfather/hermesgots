# A Gallery update is a version

A canvas installed from the Gallery (ADR 0180) records where it came from on its record
(`canvases.source`, schema v90): the store's root, the entry's slug, the version it took and the
commit those bytes were checked at. A canvas imported from a file or written by its bot has none,
and no Gallery can update it.

`GET canvases/{id}/update` answers from the index the list already keeps: the version installed,
whether the store still lists the slug, and — where the store's version is newer — that version and
the plugin it needs. `POST canvases/{id}/update` reads the index afresh, fetches the newer package at
its pinned commit through the install's own checks, and writes its page and tools as the canvas's
next version. Nothing else of the canvas moves: its title, picture, data, memory and tests stay the
reader's.

An update is a version rather than a reinstall, so the page it replaced stays kept under it and
Undo takes it back (ADR 0177). It is refused while a build is open, as a restore is, since the build
was seeded with the page it is changing. It turns the foreign mark back on even for a canvas the
reader trusted, because the code it now runs is code nobody here has read (ADR 0178). The record's
source is compared under the write lock with the one the caller read, so two updates can't both
land. On a canvas whose requests are builds the update is a line in the lane, as a restore is
(`canvas_builds.updated_to`).

## Consequences

- The app asks once each time the installed version changes, and offers Update on a notice over the
  page; a version needing a newer plugin is named with nothing to press.
- The host never updates a canvas on its own: a store's new code reaches a bot only when its reader
  presses Update.
- A store that renames a slug leaves its installed copies with no update, which the check answers as
  `listed: false`.
