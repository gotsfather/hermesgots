# Unified bot places navigation proposal

The ten destinations are currently divided between the bottom row and the sidebar's pinned five. This proposal makes them one ordered catalog, with four one-tap shortcuts and a stable More entry on a phone; it never relies on a hidden gesture or a horizontal swipe. It is a Storybook navigation prototype, not an app migration.

- **Screen:** `PlacesNavigationScreen` in `src/components/places-navigation-screen.tsx`
- **Stories:** `Redesign/Screens/Places navigation` in `src/components/redesign-screen-places-navigation.stories.tsx`

## Moments

- **Four shortcuts and More** · `phone` · New in the app · phone
  The first four places from the bot's order are in the bottom row. More is always at the right when more than five are available; it aggregates attention from hidden places.
- **More places** · `more` · New in the app · phone
  A bottom sheet with the remaining six labeled destinations, their live lines and an explicit Edit places action. The content stays underneath; selecting any destination dismisses the sheet and opens it directly.
- **Edit places for this bot** · `edit` · New in the app · phone
  The first four shortcuts appear above the remaining places. Pin brings a hidden destination into the fourth shortcut slot. Up/down moves any destination; Done saves just the current sample bot's order, Cancel discards.
- **Coding bot** · `coding` · New in the app · phone
  Chat, Threads, Code, Projects, More. Switch bots using the existing face; the order stays separate.
- **Research bot** · `research` · New in the app · phone
  Research, Chat, Shelf, Threads, More, with Research selected.
- **Work bot** · `work` · New in the app · phone
  Chat, Code, Meetings, Threads, More, with Meetings selected.
- **All places in the sidebar** · `sidebar` · New in the app · desktop
  All ten destinations in the same order under the bot card, with live lines. The former Workshop row is removed; threads and account actions remain.
- **All places on the rail** · `rail` · New in the app · tablet
  A compact rail shows the same ten places; the destinations scroll if the window is short, leaving bot switching and account actions available.

## Rules

- Use the existing place IDs, icons, bot color, capabilities and live status lines. Do not hard-code a second list of names. A host may expose fewer places; always filter before splitting. Five or fewer places fit without an overflow button. Additional places extend the scrollable sheet/list rather than shrinking targets.
- On a phone, four shortcuts plus one More control preserve a 44 px minimum target. The two-column sheet places the remaining destinations near the thumb. No duplicate destinations or hidden horizontal swipes. More stays labeled More and uses the active tint if a destination it holds is open; the destination heading says which. The menu remains for pinned/recent threads and account controls.
- The edit affordance is explicit at the bottom of the sheet, in the menu, and in the wide sidebar/rail. Up/down and Pin are alternatives to dragging. Saving never changes a different bot. The first four in the saved full order are shortcuts; wider devices render the same order as one list. A production integration would need to seed each bot from the existing device order, preserve unavailable IDs and append newly added ones; this proposal keeps the orders in local Storybook state only.
- Navigation remains on every place's home. Nested detail pages continue to use their existing back behavior. No feature routing, host writes, settings migration or persistence is attempted by this prototype.
