# Unified bot places navigation proposal

The ten destinations are currently divided between the bottom row and the sidebar's pinned five. This proposal makes them one ordered catalog, with four one-tap shortcuts and a stable More entry on every width; it never relies on a hidden gesture or a horizontal swipe. It is a Storybook navigation prototype, not an app migration.

- **Screen:** `PlacesNavigationScreen` in `src/components/places-navigation-screen.tsx`
- **Stories:** `Redesign/Screens/Places navigation` in `src/components/redesign-screen-places-navigation.stories.tsx`

## Selected responsive navigation

Design review decision: **C on phones (including portrait tablets), A on wide tablet rails and desktop sidebars**. More on phone expands from the dock, without dimming the page; on wider displays it opens the two-column anchored overflow. The editor follows the same presentation and saves the same bot-specific order. The primary stories `phone`, `selected-more` and `selected-edit` automatically select the appropriate layout for the viewport. The earlier variants remain as comparison stories only.

## Moments

- **Selected · Navigation** · `phone` · New in the app · phone
  The first four places from the bot's order are in the bottom row. More is always at the right when more than five are available; it aggregates attention from hidden places.
- **Selected · More** · `selected-more` · New in the app · phone
  The chosen non-modal expanded dock retains the four shortcuts and opens the remaining destinations above them.
- **Selected · Edit** · `selected-edit` · New in the app · phone
  The chosen inline edit panel replaces the shortcut row; the user reorders and saves or cancels.
- **A · Compact sheet** · `more` · New in the app · phone
  A compact bottom sheet titled More, without a bot-name subtitle, with the remaining six one-line destinations, attention dots, and an Edit icon next to Close. The content stays underneath; selecting any destination dismisses the sheet and opens it directly.
- **A · Compact sheet (edit)** · `edit` · New in the app · phone
  The same sheet transforms into a tile editor: shortcuts are revealed at the top and the More destinations below. Drag any tile to reorder or tap two places to swap; arrow keys move the focused tile. Save changes just this bot; Cancel discards.
- **Coding bot** · `coding` · New in the app · phone
  Chat, Threads, Code, Projects, More. Switch bots using the existing face; the order stays separate.
- **Research bot** · `research` · New in the app · phone
  Research, Chat, Shelf, Threads, More, with Research selected.
- **Work bot** · `work` · New in the app · phone
  Chat, Code, Meetings, Threads, More, with Meetings selected.
- **Compact sidebar** · `sidebar` · New in the app · desktop
  The same four shortcuts and More in the sidebar, with live lines on shortcuts. Threads and account controls remain.
- **Compact tablet rail** · `rail` · New in the app · tablet
  The same shortcuts and a More button on the rail. All destinations can be reached without crowding the rail.

- **Sidebar More pop-up** · `sidebar-more` · New in the app · desktop
  The overflow opens beside the sidebar rather than filling it.
- **Tablet More pop-up** · `rail-more` · New in the app · tablet
  The same compact overflow is anchored next to the tablet rail.

- **B · Icon launcher** · `launcher` · New in the app · phone
  Three columns of icon tiles, each with a one-line name and attention dot.
- **B · Icon launcher (edit)** · `launcher-edit` · New in the app · phone
  Icon tiles with grip handles and the shortcut row at the top.
- **C · Expanded dock** · `expanded-dock` · New in the app · desktop
  The alternative not selected for desktops: a narrow single-column anchored pop-up.
- **C · Expanded dock (edit)** · `expanded-dock-edit` · New in the app · desktop
  The alternative list-style desktop editor, with shortcut tiles above the remaining rows.

## Rules

- Use the existing place IDs, icons, bot color, capabilities and live status lines. Do not hard-code a second list of names. A host may expose fewer places; always filter before splitting. Five or fewer places fit without an overflow button. Additional places extend the scrollable overflow rather than shrinking targets.
- On a phone, four shortcuts plus one More control preserve a 44 px minimum target. The two-column sheet uses one-line icon/label rows and attention dots, not status subtitles. No duplicate destinations or hidden horizontal swipes. More stays labeled More and uses the active tint if a destination it holds is open; the destination heading says which. The menu remains for pinned/recent threads and account controls.
- The edit icon is explicit beside Close, in the menu for the no-overflow case, and in the anchored wide popup. Tap two tiles to swap or use arrow keys as alternatives to dragging. Saving never changes a different bot. The first four in the saved full order are shortcuts; wider devices render the same shortcuts and anchored overflow. A production integration would need to seed each bot from the existing device order, preserve unavailable IDs and append newly added ones; this proposal keeps the orders in local Storybook state only.
- Navigation remains on every place's home. Nested detail pages continue to use their existing back behavior. No feature routing, host writes, settings migration or persistence is attempted by this prototype.

## Alternatives for design review

- **A · Compact sheet**: existing baseline, two-column icon/label rows. Focused modal on phone, two-column anchored pop-up on wide devices.
- **B · Icon launcher** · `launcher`, `launcher-edit`: three-column grid of larger icon tiles with one-line labels and attention dots. The edit mode uses the same visual vocabulary, with the four shortcuts at the top and the remaining icon tiles below. On larger displays the launcher opens beside the sidebar or rail.
- **C · Expanded dock** · `expanded-dock`, `expanded-dock-edit`: More expands a non-modal panel immediately above the phone's shortcut row, keeping the rest of the screen and shortcuts visible without a dimmed backdrop. Tap More again or Close to collapse it. Editing replaces the shortcuts with the shared reorder panel, so only one set of shortcuts is shown. The composer hides while expanded to preserve screen space and returns on close. On wide devices More opens a narrower, single-column pop-up; editing uses a wider panel to accommodate the four shortcuts.

All three share the same per-bot order, edit/save/cancel behavior, one-line labels, unread dots, capability filtering and destination navigation. These are comparison stories, not production variants or a settings feature.
