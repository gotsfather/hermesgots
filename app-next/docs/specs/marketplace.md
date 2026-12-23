# Marketplace

A source-agnostic design proposal, not a live place. The catalogue, credentials, installed entries
and actions are illustrative Storybook fixtures. No registry, install endpoints or external services
are selected by this board.

## Moments

- **Discover** · `discover` · Needs plugin work
  Start here, then grouped skills, MCP servers and Hermes plugins; search and switch the target bot.
- **Skills** · `skills` · Needs plugin work
  Browse skills for the current bot and create one.
- **MCP servers** · `mcp` · Needs plugin work
  Browse connections and add a custom remote server.
- **Hermes plugins** · `plugins` · Needs plugin work
  Browse host extensions separately from bot-scoped capabilities.
- **Installed** · `installed` · Needs plugin work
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

## Rules

- Use Gots tokens, icon tiles, 44 px controls, SearchField, Segmented and existing bottom sheets.
- Discover and Installed are different views. All/Skills/MCP/Plugins filter either view;
  visible state and search results belong to the selected bot or prospective host scope.
- On phones, keep compact grouped rows, clear verbs and full-width view tabs. On larger displays,
  allow featured cards in three columns and grouped sections in two, while keeping details in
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
