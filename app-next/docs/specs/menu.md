# The menu and the sidebar, in full

Built on the Deck sidebar from the first round. On a tablet or desktop it opens on the bot card, the five places with what each is doing, then this bot's threads as Pinned and Today — no search row at the top. Threads, Projects, Code, Routines and Rooms are pinned at the bottom, above one bar: Settings, a search field, and a plus. On a phone the drawer is the same sidebar minus the page row’s five places, which stay in the row under the box, with the same foot. The ten places are one arrangement of two rows: the first five are the page row and the last five the sidebar row. Every frame says what the app does today and what is new.

- **Screen:** `MenuScreen` in `src/components/menu-screen.tsx`
- **Stories:** `Redesign/Screens/Menu and sidebar` in `src/components/redesign-screen-menu.stories.tsx`

The rules every screen shares are in [DESIGN.md](../../DESIGN.md). This file holds what is
particular to this screen.

## Moments

Each moment is one Screens story. A line reads: the story's name in bold, the screen's
`start`, the moment's tag, then the bots it draws and the device it was drawn on where they
matter (no device means a phone). The note under it is what the moment shows.
`scripts/test-redesign-screens.tsx` reads this list, so a story named, tagged or started
unlike its line here fails the tests.

### On a phone

- **The menu button** · `closed` · Works today · phone
  Today’s drawer button, in the floating header from Detail 1. The five places stay in the row under the box.
- **The menu** · `open` · New in the app · phone
  The sidebar minus the places: the bot card, Pinned and Today with this bot’s threads, then Threads, Projects, Code, Routines and Rooms pinned at the bottom, above one bar: Settings, a search field, and a plus.
- **Edit the places** · `edit` · New in the app · phone
  Hold the row under the box: the five places jiggle in their rounded boxes and slide up as the sidebar’s five boxes slide in from the bottom below a centered separator three quarters of the width, a little dimmer to show they are hidden from the home page. Drag a place or use the arrow keys to move any of the ten between the two rows; the first five are the page row and the last five the sidebar row, and a tap outside or Escape closes the editor and saves the order.
- **Settings** · `settings` · Works today · phone
  The gear opens Settings as a screen of its own: **This device** first with hosts and their bots, Appearance, Dictation and Notifications, then an **Account** group holding Account and Community while signed in, with a Back button to the hub.
- **Settings signed out** · `signin` · Works today · phone
  Signed out, the same list has **This device** then a **Sign in** card saying what signing in enables with a button per provider, and a **Frequently Asked Questions** card with three questions; no Account row and no Community.

### On a desktop

- **The sidebar** · `full` · New in the app · desktop
  Docked at 320 px, as today. The five places show what each is doing, and Today lists this bot’s threads by what you do next, with Idle for today’s finished threads and Done for what was resolved or archived today.

### The pinned five, and when the bot is offline

- **Threads, Projects, Code, Routines and Rooms on the rail** · `workshop` · New in the app · tablet
  The square at the bottom opens Threads, Projects, Code, Routines and Rooms. The red dot for a failing routine is today’s.
- **The bot is offline** · `offline` · New in the app · desktop
  The card goes grey with today’s Offline line. Work that was moving shows as paused until it’s back.

### Switching bots

- **Other bots need you** · `others` · New in the app · desktop
  A blue count on the card says how many other bots wait on you. Today’s Waiting for input section already gathers them.
- **Roster from the card** · `roster` · New in the app · desktop
  Clicking the card opens Roster: who needs you, then recent bots with today’s Alt+1 to Alt+3.

### On a tablet

- **The rail** · `rail` · New in the app · tablet
  Today’s 80 px rail, with the places named under their icons. New: a tablet always shows it, with Workshop's square, the plus, Search and Settings stacked at its foot.
- **Hover a place** · `peek` · Works today · tablet
  Today’s peek: after 350 ms a card shows what the place holds.

### Later

- **A super agent** · `desktop-super` · Future · desktop
  Everyone on the card, and each thread wears the face of the bot doing it. The host can’t combine bots’ hubs yet.
- **The same, on a phone** · `phone-super` · Future · phone
  Work from every bot, pinned first and newest next, each row with its bot’s face.

## Rules

The board's own measures and rules for this screen, as the canvas wrote them.

### Sizes

- Drawer: 320 px, never more than 85% of the screen, sliding over a dimmed chat, as today. It slides in from the left in 300 ms and out in 200 ms, and its bot card starts 12 px under the status bar.
- Anchored menus (the … dropdown, the + menu and the composer's `/` and `@` menu) expand along y from the anchor edge with `clip-path`, not scale, keeping their shadow visible; a wide centred card fades. Both enter in 200 ms and leave in 150 ms on the M3 emphasized curves, and under reduced motion they fade briefly.
- Docked sidebar: 320 px. Rail: 80 px. Both are today’s sizes.
- Bot card: 56 px with a 44 px Coin. Places: 44 px rows. Threads: 48 px rows. The foot's Settings and plus are 44 px squares, and its search field is 44 px tall.
- A tablet shows the rail and a desktop the full sidebar. Neither has a button to fold or unfold it.
- A place in the sidebar row draws its title and one-line subtitle in the top bar, Back on the left and Search on the right; a longer subtitle is cut with an ellipsis. A place in the page row draws the floating header with its hamburger, face and Search, and the row of five places under the box. The first five places of the arrangement are the page row and the last five the sidebar row, and a place takes its row’s header and chrome wherever it is moved. Every place home uses the Workshop pages’ compact title: a 22px semibold title with a muted 12px subtitle line, drawn in the top bar on a phone when the place is in the sidebar row and in the body otherwise. The page draws that bar itself, so one title is on screen.
- Rail peeks: in after 350 ms on hover or focus, 75 ms to appear, as today.

### Top to bottom

- The bot card. Click or tap it for Roster, which opens straight to who needs you and recent bots.
- The page row’s five places, each with one live line: a count, Reading, Record, 4 unread.
- A place with unread finished runs shows `N unread` with the blue dot on its sidebar and drawer tile, and the dot alone on its rail or page-row tile; the phone’s Menu button counts this bot’s waits and unread finished runs together.
- Pinned, then a Today heading over the groups of what you do next; Idle holds today’s finished threads and Done holds what was resolved or archived today, the recent five with Show more. There is no `All threads` row: the Threads tile opens that page.
- Threads, Projects, Code, Routines and Rooms, pinned at the bottom with no heading as five tiles in one row, above a hairline. Then one row: Settings on the left, a search field reading Search in the middle, and a plus on the right offering New thread or New code session, one line each. Below 1024 px it raises a bottom sheet headed New over the whole screen, in front of the drawer. On the tablet rail (1024–1279 px) it opens a 260 px panel beside the rail, bottom-aligned like the Workshop menu above it. From 1280 px it opens a dropdown above the plus. New thread opens its blank thread page; New code session opens the blank `/bot/:bot/code/new` page with its project picker and its project's repositories to toggle. Both draw the bot's coin and line with only a Back button at the top left and no title or menu header; the first send creates the thread's header, the coin flying into it.

### What’s already in the app

- The drawer, the docked sidebar, the 80 px rail and its 350 ms peek. On the rail Search is an icon, stacked between the plus and Settings at the bottom.
- Waiting for input across every bot, Offline on a bot, the red dot on a failing routine.
- Chat, Canvas, Research and Meetings screens, rooms, projects, code sessions and routines.
- Alt+1 to Alt+9 for bots, and Settings exactly as it is.
- Research reports its stage (scope, brief, reading), which the ring and the Reading line show.

### What changes

- Nine feature rows become ten places in two rows: the page row’s five and the sidebar row’s five pinned tiles.
- The bot card replaces the Gots wordmark and the Bots section; Roster takes the bot list.
- Today’s Waiting for input becomes the blue count and the Needs you group.
- Search in the foot is new: it opens the search page.
- Rooms get a row; today they only show in the Home tree.

### Many bots

- The sidebar never lists bots, so 3 or 30 bots keep it the same length.
- Roster opens from the card: Needs you, three recent bots with Alt keys, then All bots with search.
- The blue count on the card is the only place other bots show, so it stays calm.
- A bot switched off in Settings › Hosts is in no list, as today.
- The ten places are arranged on this device from the hold on the phone’s row: the first five are the page row and the last five the sidebar row. The editor jiggles the ten rounded boxes, slides the dimmer sidebar row in from the bottom below a centered separator 75% of the width and saves when a tap lands outside the rows. The order is stored in this device’s settings, not synced; each place’s header follows the row it is in (the hamburger on the page row, Back on the sidebar row).

### What this needs, honestly

- Works today: the drawer, sizes, rail, peek, Settings, waits, offline and the routine dot.
- New in the app: the bot card and its Roster, the five places with live lines, Pinned and Today here with Threads as a page and tile, the five pinned tiles, search in the foot, the tablet always on the rail.
- Needs plugin work: nothing in this detail.
- Future: a super agent that joins bots’ hubs. The host can’t do that yet.
- No new plugin route is needed for anything shown here.

### Settings, notifications and shares in this build

- The gear opens Settings as a screen of its own on every width; a section's Back returns to its list, the list's Back returns to Main chat, and the browser's back follows the same visited steps. Opening any sidebar control — a place, thread, All threads, Workshop item, Search, Settings or a new thread — resets the in-app branch to Main chat before opening the destination; drilling inside a page pushes over its opener. Tabs and bot switches replace their entry rather than adding a step.
- An open sheet, drawer, menu or dialog takes a history entry and sits on the shared overlay back stack, so a scrim press, Escape, browser back or Android back closes the frontmost overlay before the page steps anywhere. At the app's first entry Android back arms the exit with a toast and the next press within two seconds minimizes the app. On Android 14+ the predictive back gesture drags the open bottom sheet or side drawer with the finger and settles it on cancel or commit.
- Settings has **This device** first (hosts with their bots, Appearance, Notifications, and Dictation on Android, where the Bubble floats over apps; hosts come with the bot's profile and settings). Signed out, a **Sign in** card follows with what an account enables (**Native Push Notifications** and the **Community Leaderboard**, the second carrying a link icon that opens the board), a button per enabled provider, and a **Frequently Asked Questions** card answering three questions (why sign in, whether data is synced, what happens on sign out); there is no separate Account page signed out, and its address opens this list. Signed in, an **Account** group holds Account (profile and sign out) and Community (joining starts off here, and a link icon in its header opens the board). Five quick taps on its version reveal a Developer group at the end whose Dictation group holds the Smart Cleanup switch (ADR 0279, off by default). Its foot carries this build's version and build time, as today's app does.
- Notifications is today's page: the switch, Delivery only for a signed-in APK offering Firebase and ntfy, a Notification Categories row, a test notification for Firebase, and the bots list on ntfy. Tapping Notification Categories opens the phone's own settings on Firebase, and the app's own Notification Categories page on ntfy and the web — one card per feature group (Threads, Code, Routines, Research, and Meetings when on) with a setting toggle per category. Firebase is offered only while signed in: a signed-out Android build offers ntfy alone with no Delivery selector, and signing out resets the choice to ntfy, turns Firebase off, unregisters its keys and removes the device's push record. Each bot's ntfy target is set on its profile's ntfy page; with ntfy on, the bot list says where each one stands — one card headed by each host where more than one host serves bots, and one Bots on ntfy card where a single host does.
- A notification's tap, a tray button and today's links (`/c/…`, `/s/…`, `/routines/…`) open the matching screen of the bot's hub.
- A share from another app opens Share with: the bots, then a new thread with the shared words and files ready to send. A file the box can't take is said, not dropped.
- Settings and Share with have no Screens story in this build, on purpose: they are today's pages in the new frame, and the Settings moment above draws the list. Settings gets its own spec and stories with the bot's settings.
