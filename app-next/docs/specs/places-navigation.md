# Unified bot places navigation proposal

The live bot hub presents one ordered catalog of destinations, with four one-tap shortcuts and a stable More entry on every width. There is no hidden gesture or horizontal swipe required. The Storybook screen demonstrates the same controls with sample data.

- **Live hub:** `BotHubScreen` in `src/screens/bot-hub.tsx`
- **Storybook screen:** `PlacesNavigationScreen` in `src/components/places-navigation-screen.tsx`
- **Stories:** `Redesign/Screens/Places navigation` in `src/components/redesign-screen-places-navigation.stories.tsx`

## Selected responsive navigation

Design direction: **compact expanded dock on phones, inline collapsible More on desktop sidebars, and compact anchored pop-up on the 80 px tablet rail**. On phone, shortcuts use a compact icon pill and `More` acts purely as a launcher (never highlighted as a destination tab). Browsing `More` surfaces places needing attention first with terse live status lines (`1 failing`, `3 need you`, `4 unread`). Editing uses instant one-tap pin/unpin (plus drag and arrow keys) with a bot-accented `Done` action and a `Reset` action to restore defaults, no explanatory copy, and the phone dock staying visible so shortcuts update live.

## Moments

- **Selected · Navigation** · `phone` · New in the app · phone
  The first four places from the bot's order sit in the bottom row with compact icon pills. More is always at the right when more than five are available; it aggregates attention from hidden places and acts strictly as a launcher.
- **Selected · More** · `selected-more` · New in the app · phone
  The non-modal expanded dock retains the four shortcuts and surfaces remaining destinations above them, ordered by attention with terse live status lines.
- **Selected · Edit** · `selected-edit` · New in the app · phone
  Inline pin/reorder panel above the live bottom dock: tap any place to pin or unpin it immediately, or drag/use arrows to reorder, then tap Done, or Reset to restore defaults.
- **A · Compact sheet** · `more` · New in the app · phone
  A compact bottom sheet titled More with remaining destinations, attention priority, terse status lines, and an Edit icon next to Close.
- **A · Compact sheet (edit)** · `edit` · New in the app · phone
  The same sheet transforms into an instant pin/reorder editor: pinned shortcuts at the top, remaining places below, with Reset and Done actions.
- **Coding bot** · `coding` · New in the app · phone
  Chat, Threads, Code, Projects, More. Switch bots using the existing face; the order stays separate.
- **Research bot** · `research` · New in the app · phone
  Research, Chat, Shelf, Threads, More, with Research selected.
- **Work bot** · `work` · New in the app · phone
  Chat, Code, Meetings, Threads, More, with Meetings selected.
- **Compact sidebar** · `sidebar` · New in the app · desktop
  The four pinned shortcuts and an inline More toggle in the desktop sidebar, with live lines on shortcuts and a compact attention summary on More.
- **Compact tablet rail** · `rail` · New in the app · tablet
  The same shortcuts and a More button on the 80 px rail. All destinations can be reached without crowding the rail.

- **Sidebar More pop-up** · `sidebar-more` · New in the app · desktop
  On desktop, More expands inline inside the sidebar rather than opening a floating pop-up, keeping live status lines visible.
- **Tablet More pop-up** · `rail-more` · New in the app · tablet
  On the narrow tablet rail, More opens as a compact anchored pop-up beside the rail.

- **B · Icon launcher** · `launcher` · New in the app · phone
  Three columns of icon tiles, each with a name, attention dot and terse status.
- **B · Icon launcher (edit)** · `launcher-edit` · New in the app · phone
  Icon tiles with pin indicators and drag handles, with the pinned row at the top.
- **C · Expanded dock** · `expanded-dock` · New in the app · desktop
  Comparison variant: a narrow single-column anchored pop-up on desktop.
- **C · Expanded dock (edit)** · `expanded-dock-edit` · New in the app · desktop
  Comparison variant: list-style desktop editor in an anchored pop-up.

## Rules

- Use the existing place IDs, icons, bot color, capabilities and live status lines. Always filter before splitting. Five or fewer places fit without an overflow button.
- On a phone, four shortcuts plus one More control preserve a 44 px minimum target with compact icon pills. More is a launcher, not a destination tab: it highlights only while open, and the destination heading says which overflow place is open.
- Browsing More sorts places needing attention first (failing, then waiting/unread) and shows terse live status lines without mutating the bot's saved order.
- Editing applies immediately via one-tap pin/unpin, drag, or arrow keys with a bot-accented Done button, a Reset action to restore the default arrangement, and no explanatory copy. On phone the bottom dock stays visible and updates live; on desktop the entire Places list transforms into the editor in place.
- The live hub uses the same layout on every destination home; nested screens keep their existing Back behavior and standalone canvases stay chrome-free. Places open real routes. The phone drawer shows threads and account actions, not a second destination list. Overflow preserves existing destinations even on hosts where a page explains that a capability is unavailable. The app saves overrides separately for each bot on this device; the former device-wide order seeds bots without an override. Reset affects only the current bot. Storybook uses sample data without writing device settings.
