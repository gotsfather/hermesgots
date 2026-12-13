# A bot's own page names it, and its host stands under the name

**Amends [ADR 0149](0149-a-bot-is-named-in-a-list-by-its-own-name.md)** in what a *page* calls a bot,
not what a list does: 0149's rule and its host ladder stand wherever a label is a row of a list.
**Amended 2026-12:** the bot's own screens — its Main bar, its Sidechats bar, its settings screens, the
composer's bot pill — and a host page's rows follow the page, and the picker keeps the label.

Every host seals its default profile **Hermes** (`plugin/link.py`), so a device with two linked hosts
holds two bots of one name, and every label reads `Hermes (domain)`, `Hermes (example)`. That is the
price 0149 chose for telling two rows apart. On a bot's own page it is the wrong price: the page exists
to say who a bot is, and nothing on it else says where the bot lives. The reader arrived from a host's
page, whose bar named the host, or from a chat whose bar named the bot.

**So the profile — the screen at a bot's own address, and the drawer it opens as — draws the bot's bare
name in the words the page itself says**, and puts the host under the name where a namesake makes it
worth saying:

- **The name is bare** in the page's title, in the words the face announces, in the tab bar's
  `aria-label`, in the sentence a page with no threads says, and in the drawer's own name. It is what
  the host sealed, or `Bot` where it sealed nothing — the same name 0149 gives a bot, without its
  host.
- **The host stands under the name**, in the muted line the page already spends on the bot's state:
  `domain · Online`. It shows only where another bot of that name answers at a different host, and it
  is 0148's ladder measured against those namesakes — the test `botLabel` makes, read as a line
  instead of a suffix. A bot nothing shares a name with carries none.
- **The bot's own screens follow the page.** Its Main bar, the Sidechats bar beside it, its door and its
  settings screens — the list a phone pushes and the pane a laptop draws beside it — read the bare name,
  for the page's reason: each is a screen about one bot, reached from a list or a host's page that
  already said which.
- **A host's page names its bots bare too**, since its bar is the host: `hermes.domain.test` over a
  row reading `Hermes` says once what a suffix would say twice. It is ADR 0249's argument for Home,
  one screen over.
- **A list keeps 0149**, and so does a control that picks between bots: a row, a chip, a card and a
  `BotPicker` — its pill and the rows it opens — hold a label and no heading, so `Hermes (domain)` is
  still how two of them are told apart there. Choosing between two `Hermes` is the one press where the
  host is the whole answer, and the pill that opens the choice is where the reader reads it.
- **The page's own `Delete bot` confirmation keeps the label** — `Delete Hermes (domain)?` — because
  it is the last thing asked before a bot and its chats go, and the page behind it, reading `Hermes`
  twice over, gives the reader nothing to check the answer against. It is a dialog over the page, not
  a word in it.

## Consequences

- A page whose bot nobody shares a name with reads exactly as it did: one name, one state line.
- A page whose bot has a namesake reads `Hermes` with `domain` under it, where a list reads
  `Hermes (domain)`: one fact, two spellings, the same ladder and the same peer set.
- Two bots of one name on one host read alike on their pages and carry no line, as they read alike in
  every list, since no host tells those two apart.
- The host line is read against every bot on the device, enabled or not, as the labels are — so a page
  and a picker never disagree about whether this bot needs one.
- A bot of a shared name reads bare in its page, its bar and its settings, and with its host in the
  picker and the delete confirmation one press away: one fact, two spellings, and the reader meets
  both within a screen.
- The picker is where a device with two `Hermes` bots is told apart, so a bar that reads bare beside
  it is no loss: the press that moves between them is the one that says which is which.

## Alternatives considered

- **Keeping the suffix in the title.** What the request was against: the page's own name, spent on an
  address, above a state line that has room for it.
- **Never showing the host on the page.** Two `Hermes` pages would then be indistinguishable, and the
  page is the one place that could say which is which.
- **Showing the host on every page.** A device with one host — the app's ordinary case — would carry a
  line nobody needs, against 0149's own rule that a name nobody shares reads bare.
- **The bot's full address instead of the ladder's name.** `hermes.domain.com:8642` is a setting, and
  the settings pages are where the app says it.
- **Drawing the host in the page's bar.** The bar is titled with nothing on this page: it holds a back
  and a menu, and a title there would name the page twice.
