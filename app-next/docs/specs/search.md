# Search, one field over everything your bots hold

One field finds a chat by what was said in it, a meeting by a minute of it, or a place by its name,
across every bot at once. It lies over the page it was opened on, so closing it leaves you where you
were.

This is a proposal for the owner's review: the field, the row that narrows and every state, with
three ways to lay out what was found. Take A, the list, is the one drawn in every moment; takes B and
C are drawn once each. Nothing here is wired to a host.

- **Screen:** `SearchScreen` in `src/components/search-screen.tsx`
- **Stories:** `Redesign/Screens/Search` in `src/components/redesign-screen-search.stories.tsx`

The rules every screen shares are in [DESIGN.md](../../DESIGN.md). This file holds what is
particular to this screen.

## Moments

Each moment is one Screens story. A line reads: the story's name in bold, the screen's
`start`, the moment's tag, then the device it was drawn on (no device means a phone). The note
under it is what the moment shows. `scripts/test-redesign-screens.tsx` reads this list, so a story
named, tagged or started unlike its line here fails the tests.

### Opening it

- **Before it opens** · `closed` · New in the app · phone
  The page search is opened from. The magnifier stays where every page has it: top right on a phone, in the sidebar’s foot and on the rail wider. Ctrl K or ⌘K opens it from anywhere with a keyboard.
- **Before it opens** · `closed` · New in the app · desktop
  The sidebar’s field at its foot, and Ctrl K from anywhere.
- **Before typing** · `before` · New in the app · phone
  What was open last, then the last few searches. On a phone the field stands at the foot, by the thumb and the keyboard, with the list just over it.
- **Before typing** · `before` · New in the app · tablet
  A card under the top edge, as tall as what it holds.
- **Before typing** · `before` · New in the app · desktop
  The same card, with Esc in the field.

### What it finds

- **Names, then inside** · `found` · Needs plugin work · phone
  Two groups. Names are titles, which the device knows, so they show at the first letter. Inside is what was said or written, with the words lit in the colour of the bot it belongs to. A row with several places found says how many. On a desktop the lit row has a look beside it: the message found, the one before and the one after.
- **Names, then inside** · `found` · Needs plugin work · tablet
  The list alone; a finger needs no lit row.
- **Names, then inside** · `found` · Needs plugin work · desktop
  The first row is lit, with a look at it beside the list.
- **Going somewhere** · `go` · New in the app · phone
  A place, a bot or a setting whose name matches stands first. Enter goes there.
- **Going somewhere** · `go` · New in the app · desktop
  Enter goes to the lit one.
- **With the keyboard** · `keys` · Needs plugin work · desktop
  The arrows move through every row and the look follows. Enter opens, Alt+1 to Alt+9 pick a bot, Backspace on an empty field drops the picks, Esc closes.
- **Opened from search** · `opened` · Needs plugin work · phone
  The chat opens at the message found, its words lit, with a bar over the box that steps through the others. Back returns to the search as it was left.
- **Opened from search** · `opened` · Needs plugin work · desktop
  The same bar over the box, in the chat’s column.

### Narrowing

- **One bot’s** · `bot` · Needs plugin work · phone
  Pressing a bot’s face keeps its things. Its number is how many were found. Pressing it again lets everyone back in.
- **One bot’s** · `bot` · Needs plugin work · desktop
  Alt and the bot’s number does the same.
- **One kind** · `kind` · Needs plugin work · phone
  Pressing a kind keeps that kind, and the faces’ numbers follow. Only kinds with something found have a chip.
- **One kind** · `kind` · Needs plugin work · desktop
  The look keeps to what is left in the list.
- **A single bot** · `one-bot` · Needs plugin work · phone
  With one bot, or in Spotlight on one bot’s hub, there are no faces to pick from and a row wears its kind.
- **Twenty bots** · `many-bots` · Needs plugin work · phone
  Only the bots that found something, or are still looking, stand in the row.
- **Twenty bots** · `many-bots` · Needs plugin work · desktop
  The faces keep to under half of the field’s row and scroll sideways there where they must.

### While hosts look

- **Hosts still looking** · `names` · Needs plugin work · phone
  Names are already there. Every face’s ring turns and Inside holds its place with a skeleton, so nothing found moves the rows above it.
- **Hosts still looking** · `names` · Needs plugin work · desktop
  The look shows what the device holds of a thing until its host answers.
- **One host answered** · `partial` · Needs plugin work · phone
  Each host answers on its own. The home server’s bots have their numbers while the laptop’s are still looking.
- **One host answered** · `partial` · Needs plugin work · desktop
  A skeleton row stands under what has come.

### Nothing, or not everything

- **Nothing found** · `none` · Needs plugin work · phone
  One line, and a bot to ask: it starts a thread with the words, where the bot can search its own sessions and try other words.
- **Nothing found** · `none` · Needs plugin work · desktop
  The card shrinks to the line and its button.
- **Nothing in what’s picked** · `none-narrowed` · Needs plugin work · phone
  Search everything drops the picks.
- **A host is offline** · `host-away` · Needs plugin work · phone
  Its bots’ faces go grey and still give names, from the lists this device keeps. One line at the end says what wasn’t looked through.
- **A host is offline** · `host-away` · Needs plugin work · desktop
  The line stands at the end of the list, never over it.
- **You’re offline** · `all-away` · New in the app · phone
  Names, and the words of chats this device has open copies of.
- **A host on an older plugin** · `old-plugin` · New in the app · phone
  Names only from that host, and the line says why.

### Other ways to lay it out

- **Take B, by day** · `by-day` · Needs plugin work · phone
  The same things on one timeline, newest first, under a strip of the last two weeks. A bar is as tall as what was found that day, and pressing it goes there.
- **Take B, by day** · `by-day` · Needs plugin work · desktop
  The narrower card: the timeline reads best as one column.
- **Take C, at a glance** · `at-a-glance` · Needs plugin work · phone
  Each thing drawn as itself: a bubble, a recording at its moment, a terminal, a verdict, a page.
- **Take C, at a glance** · `at-a-glance` · Needs plugin work · desktop
  Three columns.

## Rules

### The field

- One field for everything: things, places, bots and settings. It covers every bot in Lineup and
  the open bot in Spotlight.
- It lies over the page rather than replacing it. Back, Escape and a press outside close it, and
  Back from something it opened returns to it with its words and picks kept.
- A phone's fills the screen, with the field at the foot. A tablet's is a 640 px card, a desktop's a
  940 px card with the look beside the list.
- A place keeps no search of its own that this one covers. Pickers (a model, a repository, the
  Marketplace) keep theirs: they choose, they don't find.

### Matching

- Every word typed must start a word in the thing, whatever its case or accents: `heat pu` finds
  “Heat pump”. Hermes's index reads `heat pu*` the same way, so a row never leaves once its host
  answers.
- It matches words, not meaning. Asking a bot is the way to look by meaning.
- Names come first and never move once shown. Hosts only add under them.
- One thing is one row, however many places in it were found.

### Narrowing

- Bots, then kinds, in an order that never changes with the counts. One of each at most. A phone has
  them in one row over the field; wider, the faces stand in the field's row and the kinds under it.
- Each side counts what the other leaves, so no pick leads to an empty list.
- A turning ring on a face means its host is still looking, grey means it is offline.

### Where each thing is found, and what it needs

| Thing | By name | Inside |
| --- | --- | --- |
| Places, bots, settings | New in the app: the device knows them | |
| Chats, code sessions, rooms | New in the app: titles are device rows (`conversations`) | Needs plugin work: a route over the index Hermes already keeps |
| Meetings | New in the app: the kept list | Needs plugin work: the list carries no notes or transcript |
| Research | New in the app: the kept list | Needs plugin work: the list carries no findings |
| Shelf | New in the app: the kept list has title, summary, points and tags | New in the app: `GET shelf/search` answers items with the part found, and nothing calls it yet |
| Canvas | New in the app: the kept list | Future: a page's text isn't indexed |
| Routines, projects | New in the app: the kept lists | |

- **The plugin work is one route**, `GET search?q=`, asked of each bot by itself, since a bot's
  sessions are in its own profile's store. For chats, code and rooms it reads Hermes's own message
  search (`SessionDB.search_messages` in 0.22.5, the plugin's floor, and `store.search` in the
  storage interface that replaces it), which answers a snippet, the row, its time and the rows on
  either side. No index has to be built for them. Meetings and research need one in `gots.db`, as
  the shelf has.
- The route has to fold a hit in a compacted session back onto the chat it belongs to, and leave out
  subagents' sessions. Routines' sessions rank under chats, as Hermes's own `session_search` does.
- Offline, a chat this device keeps rows of can be looked through here (`sessionRows`), though only
  its kept pages.
- Opening at the message found needs its row's place: the app pages a transcript back from the
  newest row, 100 at a time, so an old message takes several reads until the host can page around a
  row.
- Asking a bot works today: it is a new thread, and Hermes gives its agents `session_search`.
- The last few searches are kept on this device and never synced.

### What changed from the first drawings

The canvas drew the ways in (the magnifier, the sidebar's field and its words “Search or go
anywhere”) and never what they open. The ways in stay. What is new, and why:

- A phone's search covered one bot. Lineup is the default layout now, so it covers every bot and
  narrows to one.
- It was to be a page. As a layer it keeps the page under it, which a quick look needs.
- The field moves to the foot on a phone, where the thumb is, and a short list stands just over it.
