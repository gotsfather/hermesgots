# Marketplace

A source-agnostic design proposal, not a live place. The catalogue, credentials, installed entries
and actions are illustrative Storybook fixtures. No registry, install endpoints or external services
are selected by this board.

## Moments

- **Spotlight discover** · `discover` · Needs plugin work
  Start here, then grouped skills, MCP servers and Hermes plugins; search without changing the active bot.
- **Skills** · `skills` · Needs plugin work
  Browse skills for the current bot and create one.
- **MCP servers** · `mcp` · Needs plugin work
  Browse connections and add a custom remote server.
- **Hermes plugins** · `plugins` · Needs plugin work
  Browse host extensions separately from bot-scoped capabilities.
- **Spotlight installed** · `installed` · Needs plugin work
  Installed, disabled and needs-setup states are distinct; manage by type and destination.
- **Skill details** · `skill-detail` · Needs plugin work
  Review the skill, example uses and selected bot before installing.
- **Connect a server** · `mcp-setup` · Needs plugin work
  Inspect requested access and enter a masked sample token; no real authentication.
- **Install a Hermes plugin** · `plugin-detail` · Needs plugin work
  Show host scope and code execution implications before installation.
- **Custom MCP server** · `custom` · Needs plugin work
  Specify a name, HTTPS endpoint and optional masked token.
- **Search extensions** · `search` · Needs plugin work
  Search by name, purpose, category and kind independently of catalogue source.
- **Nothing installed yet** · `empty` · Needs plugin work
  Invite discovery, without fabricating installed entries.
- **Create a skill** · `create` · Needs plugin work
  Write a skill's name and instructions locally in the preview.

- **Lineup discover** · `lineup-discover` · Needs plugin work
  Show all catalogue entries that are not installed on any bot or host.
- **Lineup installed** · `lineup-installed` · Needs plugin work
  Show each installed entry once, including bot coins and installation states.
- **Choose bots to install** · `lineup-install` · Needs plugin work
  Select one or multiple bots only when installing.
- **Choose hosts to install** · `lineup-plugin-install` · Needs plugin work
  Deduplicate hosts and show which bots a host extension affects.
- **Lineup connect servers** · `lineup-mcp-setup` · Needs plugin work
  Review connection and setup separately for each chosen bot.

## Rules

- Use Gots tokens, icon tiles, 44 px controls, SearchField, Segmented and existing bottom sheets.
- Discover and Installed are different views. All/Skills/MCP/Plugins filter either view;
  in Spotlight, the active bot determines scope. In Lineup, any installed entry belongs in Installed
  exactly once; management operates on each bot or deduplicated host. No header bot picker.
  Use bot coins with accessible names and represent each affected bot for shared plugins.
- Use publisher-provided MCP icon metadata (`icons` with `src`, optional MIME type, sizes, theme),
  not an action glyph. The GitHub fixture uses its server's published, licensed theme-aware
  artwork; other services use neutral initials until suitable publisher assets are available.
  Use local fixtures only. A future host-backed implementation must validate icon sources,
  redirect rules, MIME, size and SVG safety without transmitting credentials.
- Every marketplace row, including featured entries, is a single tap target with only a title and
  one-line ellipsized subtitle. Show installation states inline and Lineup bot coins non-interactively;
  expose the full purpose and scoped statuses to assistive technology. All install, connect, manage
  and setup actions live inside the opened detail sheet, not on the row. On larger displays, allow
  featured rows in three columns and grouped sections in two, while keeping details in
  the app's standard card overlay. No extra navigation layer is proposed.
- Skills teach a bot how to work: show instructions/examples first, then Install. MCP servers
  connect tools: show authentication/setup requirements, with Connect as the action.
  Hermes plugins can execute host code: disclose the proposed host scope and prerequisites before
  installation. Actual scope, registry, provenance, permission review, secrets storage,
  compatibility, trust checks, updates, restart behavior and failure recovery must be confirmed
  against real Hermes contracts before implementation. This story does not implement any of them.
- Use fixture-only text for example products; no fake ratings, catalog totals, popularity rankings
  or verified-publisher claims. Preview state is in-memory; no network calls, real installs,
  profile edits, credential persistence or app routing changes.
