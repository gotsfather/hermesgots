# Marketplace

One page under a bot's profile that adds skills, MCP servers and Hermes plugins to that bot. Skills come from Hermes's own optional skills and skills.sh, MCP servers from Hermes's plugin catalogue and the MCP Registry, and plugins from Hermes's plugin catalogue. A server the marketplace doesn't list can be added by hand. Custom skills are not drawn. Every frame says whether it works today, is new in the app, needs plugin work, or is for later.

- **Screen:** `MarketScreen` in `src/components/market-screen.tsx`
- **Stories:** `Redesign/Screens/Marketplace` in `src/components/redesign-screen-marketplace.stories.tsx`
- **Parts:** `src/components/market-parts.tsx`, over the mock catalogue in `src/components/market-data.ts`

The rules every screen shares are in [DESIGN.md](../../DESIGN.md). This file holds what is
particular to this screen.

## Moments

Each moment is one Screens story. A line reads: the story's name in bold, the screen's
`start`, the moment's tag, then the device it was drawn on where it matters (no device means a
phone). `scripts/test-redesign-screens.tsx` reads this list.

### Skills

- **Skills** · `skills` · Needs plugin work
  The bar with the bot it adds to, the Skills, MCP servers and Plugins tabs, a search field, then From Hermes (its optional skills, Official) and Popular on skills.sh (repo and installs). Each row ends in Add, or Added where the bot has it.
- **A skill** · `skill` · Needs plugin work
  The sheet: name, repo, Trusted, installs, what it does, skills.sh's security audits with a dot each, the head of its SKILL.md, and Add to Hermes.
- **Searching skills** · `search` · Needs plugin work
  Results for the words across Hermes and skills.sh, in one card.
- **Hermes's scan warns** · `scan` · Needs plugin work
  A community skill whose install scan found things: each finding with an amber dot, then Cancel and Add anyway.
- **Hermes's scan refuses** · `refused` · Needs plugin work
  A dangerous verdict: the host's own words in red and only Close, since Hermes never forces one.
- **Added** · `added` · Needs plugin work
  The row says Added and a toast says Added to Hermes.

### MCP servers

- **MCP servers** · `mcp` · Needs plugin work
  From Hermes (catalogue plugins that bring a server, with their tier and where they run), MCP Registry (remote, or on the host from npm), and Add your own server.
- **An MCP server** · `server` · Needs plugin work
  A Registry server's sheet: what it does, where it runs, what it asks for, and Add to Hermes.
- **What it asks for** · `needs` · Needs plugin work
  The values a server declares, a secret masked and never prefilled, over one Add.
- **Your own server** · `custom` · Needs plugin work
  Name, Reached by Address or Command, and for an address Signs in with Nothing, A key or Sign-in, over Add server.
- **No server matches** · `nomatch` · Needs plugin work
  Nothing matches the words, with Add your own server under it.

### Plugins

- **Plugins** · `plugins` · Needs plugin work
  Hermes plugins with a shelf pill: each row's maintainer, Official or Verified, and Add.
- **A plugin** · `plugin` · Needs plugin work
  Its sheet: what it does, what it brings (tools, a platform, servers, skills), the values it asks for, and the Hermes it needs.
- **Shelves** · `shelves` · Needs plugin work
  The catalogue's nine shelves and All shelves, the current one checked.

### Around it

- **Reading the marketplace** · `loading` · Needs plugin work
  Skeleton rows while the host answers.
- **Host can't add yet** · `nohost` · New in the app
  A plugin with none of the marketplace's routes: one sentence and no tabs. Every host is this one today.

## Measures

- The column is 672 px, as every page's reading column.
- A row is 64 px: a 40 px tile (a skill's spark, else the listing's first letter), the name with its tier, one muted 13 px line, and a 44 px Add target around a 32 px pill.
- Tabs are 44 px and fill the width on a phone; from 1024 px they hug their words.
- A sheet's one action is 48 px and full width, in the bot's colour.

## Sources

Checked against Hermes main `764e5cc` on 2026-12-23.

- **Skills from Hermes:** its optional skills (`optional-skills/`, 23 shelves), through the skills hub's `official` source.
- **Skills from skills.sh:** through the skills hub's `skills-sh` source (`tools/skills_hub_skillssh.py`), never from the app. skills.sh's documented API (`/api/v1/skills`) needs a Vercel OIDC token, which only a Vercel deployment holds. Hermes reads the open `/api/search` (name, repo, installs; no description), the home page's featured strip for the list with no words, and a skill's page for its weekly installs and audits. Trending and Hot are not drawn: only the token-gated API has them.
- **Trust:** the hub's own levels. `builtin` and `official` draw Official, `trusted` (such as `anthropics/skills`, `openai/skills`) draws Trusted, `community` draws nothing. Every hub install runs Hermes's scan; `--force` passes findings but never a `dangerous` verdict.
- **MCP servers from Hermes:** Hermes has no MCP catalogue of its own any more: `hermes_cli.mcp_catalog` is gone, which is why today's Add a server and the custom add no longer draw or work (the plugin gates `mcps_catalogue` and `mcps_add` on it, and `mcp/custom` loads it). Its servers now come as catalogue plugins that carry an `mcp.json`; adding one is a plugin install.
- **MCP Registry:** `registry.modelcontextprotocol.io/v0.1/servers`, unauthenticated and open to any origin, in preview with no uptime promise. It has no install counts or shelves, so it lists newest first and leans on search. A remote server is added by its address and headers, a package by its command and environment values.
- **Plugins:** Hermes's plugin catalogue (`plugin-catalog/`, live as `plugin-catalog.json`): 3,334 entries, tiers `official`, `verified` and `community`, nine shelves.

## Rules

- What is added lands on the bot named in the bar, on its own profile. Lineup adds to the bot whose profile opened the page.
- The plugin owes routes for all of it: skills hub search, inspect and install (with the scan's findings and a force), the plugin catalogue's list, entry and install, and a custom add rebuilt on `hermes_cli.mcp_config` rather than the gone catalogue module. The app reads none of the sources itself, so a host decides what it trusts.
- A skill is added from the marketplace and never written here: custom skills are later.
- Not drawn: ratings, reviews, and removing from here. A bot's Skills and Tools pages keep switching and removing.
