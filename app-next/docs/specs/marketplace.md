# Marketplace

Where skills, MCP servers and Hermes plugins are found, read and added to a bot. It is a place of its own, last in the menu until someone moves it, and a bot's Skills and Tools pages open it. It adds to the bot whose page it was opened from, which Add names; in Lineup a chip by the title says which bot that is and changes it. A server no source lists can be added by hand; custom skills are later. Browsing and reading are pages. Only a short step is a sheet. Every frame says whether it works today, is new in the app, needs plugin work, or is for later.

- **Live:** `useMarketRun` in `src/screens/market-place.tsx` and `lineup-market.tsx`, over the plugin's `/market` routes (`src/lib/market-host.ts`)
- **Drawn:** `MarketScreen` in `src/components/market-screen.tsx`, over mock listings
- **Stories:** `Redesign/Screens/Marketplace` in `src/components/redesign-screen-marketplace.stories.tsx`
- **Parts:** `market-parts.tsx` (browsing), `market-pages.tsx` (reading, what's added) and `market-sheets.tsx` (the short steps) in `src/components/`, over the mock listings in `market-data.ts` and the brand marks in `market-marks.ts`

The rules every screen shares are in [DESIGN.md](../../DESIGN.md). This file holds what is
particular to this screen.

## Moments

Each moment is one Screens story. A line reads: the story's name in bold, the screen's
`start`, the moment's tag, then the device it was drawn on where it matters (no device means a
phone). `scripts/test-redesign-screens.tsx` reads this list.

### Discover

- **Discover** · `discover` · Works today
  A page of its own: the menu, the title and how many things the bot has stand in the phone's header, with no face and no app search there. Under it the four tabs, Hermes's own plugins as pictures (one on a phone, two, then three), then shelves named by use that mix skills, servers and plugins. Search floats at the foot.
- **Discover** · `discover` · Works today · tablet
  The rail stays, search stands beside the title, and pictures and rows take two columns.
- **Discover** · `discover` · Works today · desktop
  The sidebar stays, with three pictures and three columns of rows.
- **Skills** · `skills` · Works today
  Popular (skills.sh, by installs), then Hermes's own shelves.
- **MCP servers** · `mcp` · Works today
  Shelves of servers, the plugins that carry one, and Add your own server at the end.
- **Plugins** · `plugins` · Works today
  The catalogue's shelves.
- **A shelf** · `shelf` · Works today
  A shelf's name opens the whole of it.
- **A shelf** · `shelf` · Works today · desktop
  Back stands beside the shelf's name, over three columns.
- **Searching** · `search` · Works today
  On Discover the words look through every kind, and each row says which it is. On a kind's own tab they stay in that kind.
- **Searching** · `search` · Works today · desktop
  The words are in the field beside the title and results take three columns.
- **Nothing matches** · `nomatch` · Works today
  One sentence, and Add your own server under it on MCP and Discover.
- **Reading the marketplace** · `loading` · Works today
  Skeleton rows while the host answers.
- **Host can't add yet** · `nohost` · Works today
  A plugin with none of the marketplace's routes: one sentence, no tabs and no search.

### Reading one

- **A skill** · `skill` · Works today
  A full page: picture, name, publisher, what it does, then its SKILL.md. A phone puts installs, audits and files in a strip under the name and the full lists after the words, with Add floating at the foot.
- **A skill** · `skill` · Works today · tablet
  The words and the facts beside them, with Add by the name.
- **A skill** · `skill` · Works today · desktop
  The same page at its full 960 px.
- **An MCP server** · `server` · Works today
  Who publishes it, its address and what it signs in with. A server's tools are not known until it is added, so none are drawn.
- **An MCP server** · `server` · Works today · desktop
  The facts stand beside what it does.
- **A plugin** · `plugin` · Works today
  Opens on the catalogue's picture, then its README, tools and what it asks for.
- **A plugin** · `plugin` · Works today · desktop
  The picture heads the words, with the facts beside it.

### Adding

- **Adding** · `adding` · Works today
  The button says Adding… while the host scans and installs.
- **Added** · `added` · Works today
  The button says who has it, and a toast says Added to Hermes.
- **What it asks for** · `key` · Works today
  A sheet with the values the listing declares. A secret is masked and never prefilled; Add waits for the ones it must have.
- **What it asks for** · `key` · Works today · desktop
  The sheet is a 520 px card over the page.
- **Signing in** · `signin` · Works today
  A server that signs you in names the site it opens.
- **Hermes's scan warns** · `scan` · Works today
  What the scan found and the file it is in, then Don't add and Add anyway.
- **Hermes's scan refuses** · `refused` · Works today
  A dangerous verdict has only Close, since Hermes never forces one.
- **A plugin asks for more** · `asks` · Works today
  After it is added: what a plugin wants past its own tools, as Hermes words it, then Not now and Allow.
- **Your own server** · `custom` · Works today
  One field takes an address or a command. An address asks how it signs in.
- **Your own server** · `custom` · Works today · desktop
  The sheet is a 520 px card over the page.
- **Your own command** · `command` · Works today
  The same sheet with a command in it asks for the values it runs with instead.

### What the bot has

- **What's added** · `yours` · Works today
  A server waiting on a sign-in first, then skills, servers and plugins, each with a switch.
- **What's added** · `yours` · Works today · desktop
  The same list in one 672 px column.
- **Nothing added** · `empty` · Works today
  One sentence, and Add your own server.

## Measures

- Rows stand on the page with no card, border or rule. A row is two lines and 60 px: a 44 px picture, the name, one line of what it does, and a 44 px Add target round a 36 px circle. Where kinds mix, the kind follows the name in small muted words. Under its cover a listing has no other picture, there or on its page, and what it does may take two lines, so three in all. Publisher and installs are on the listing's page, never on a row.
- Rows take columns by the width they have, not the device: one, two from 640 px, three from 1000 px. A shelf shows four rows in one column and six in more.
- A phone's header is the menu, the title at 32 px and the count alone; a wide screen's pill has pictures too. The header scrolls with the page.
- The page is up to 1080 px wide. A listing's page is up to 960 px: words up to 672 px beside a 240 px rail. What's added is a 672 px column.
- A picture is 44 px in a row, 64 px at the top of a phone's page and 80 px on a wide one. Covers are 2:1, as the catalogue draws them.

## Pictures

No source has a picture for everything, so a listing takes the first of these it has:

1. The brand's mark, from the same simple-icons set the provider marks use, on the brand's own colour.
2. The icon a server gives the MCP Registry (39% of the first 2,500 have one).
3. The GitHub picture of the repository's owner.
4. A glyph chosen from its tags or shelf, on a tint.

The host fetches 2 and 3, so the reader's phone never calls a stranger's server. A plugin's `image` is a 2:1 cover and not an icon (1,106 of 3,328 have one).

## Sources

Checked against Hermes main `764e5cc` on 2026-12-23.

- **Skills:** Hermes's own optional skills (`optional-skills/`, 23 shelves), and skills.sh. Hermes has retired skills.sh: it refuses to search or install from it by name (`tools/skills_hub_search.py`). So the Gots plugin reads skills.sh itself for the names, repositories and install counts, and installs the skill from its GitHub repository through Hermes's `github` source, scan included. skills.sh's documented API needs a Vercel token; the open `/api/search` gives no description, so the words come from the skill's own file.
- **MCP servers:** the official MCP Registry (`registry.modelcontextprotocol.io/v0.1/servers`), in preview, with no install counts, shelves or tools. Hermes's own MCP catalogue is gone (`hermes_cli.mcp_catalog`), which is why Add a server vanished; its servers now come inside catalogue plugins.
- **Plugins:** Hermes's plugin catalogue (`plugin-catalog/`): about 3,300 entries in nine shelves, official, verified or community.
- **Shelves named by use** ("Start here", "Make something") and MCP's shelves come from no source. Gots keeps a short list of its own for them.
- **The tick** is Hermes's own word: `official` and `trusted` for skills, `official` and `verified` for plugins. The Registry proves who owns a server's name and nothing about the server, so a server wears no tick.

## Rules

- The host does the adding (`plugin/market.py`, ADR 0317). An add keeps going when the app closes, and a server left mid sign-in, or a plugin whose question went unanswered, waits first on What's added.
- A tab shows only where the host can add its kind, and a source that didn't answer costs its own shelves and nothing else.
- What the bot has is removed from its own page, as quiet words under everything else, and asks first.
- Plugins Hermes puts on every install aren't counted as added.
- Signing in to a server ends at `/mcp/callback/<server>`. The Mac app can't take that address back, so it says to sign in from the web or a phone.
- Hermes's scan runs on every skill from outside. Add anyway passes a warning, never a dangerous verdict.
- Not drawn: ratings, reviews, and custom skills. Updating what is added is later.
