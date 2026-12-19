# Hosts and agents, in full

Where one linked Hermes host is managed under Settings › Hosts › <Host>: the bots running on it,
the Hermes peers configured on that host (scoped to that instance only, with no global mesh), and
the external agents (Claude, ChatGPT, Antigravity, MCP, A2A) that talk to or from it.

- **Screen:** `HostsScreen` in `src/components/hosts-screen.tsx`
- **Stories:** `Redesign/Screens/Hosts and agents` in `src/components/redesign-screen-hosts.stories.tsx`

The rules every screen shares are in [DESIGN.md](../../DESIGN.md). This file holds what is
particular to this screen.

## Moments

Each moment is one Screens story. A line reads: the story's name in bold, the screen's `start`, the
moment's tag, then the bots it draws and the device it was drawn on where they matter (no device
means a phone). The note under it is what the moment shows.
`scripts/test-redesign-screens.tsx` reads this list, so a story named, tagged or started unlike its
line here fails the tests.

### One host

- **A host** · `host` · New in the app
  The host detail page: bots on this host with their coins and Show in Gots switches, its Hermes
  peers with an in-place enable/disable toggle (on by default when reachable) and tap-to-edit, and
  its external agents wearing their vendor marks.
- **No peers or agents yet** · `empty` · New in the app
  Just the Add Hermes peer and Add external agent rows — no extra empty-state copy.

### Hermes peers

- **Add a Hermes peer** · `peer-add` · New in the app
  Full-page screen with Name, URL and API key fields, scoped to this host, and the neutral
  Cancel | Save bar on the page floor.
- **Edit a Hermes peer** · `peer-edit` · New in the app
  Same full-page screen for an existing peer, with header Remove (AskOnce) and Cancel | Save on the
  page floor.

### External agents

- **External agent, outbound** · `agent-outbound` · New in the app
  Full-page editor with Outbound and Inbound segmented tabs, filled 48 px fields and Kind dropdown,
  Test connection row, and the neutral Cancel | Save bar on the page floor.
- **Connection tested** · `agent-tested` · New in the app
  Outbound tab showing the Test connection row updated in place with its pass status.
- **External agent, inbound** · `agent-inbound` · New in the app
  Inbound tab with copyable MCP URL (`gots/peers/mcp`) and bare Generate token button under the
  Bearer token heading (no outer card).
- **Token generated** · `agent-token` · New in the app
  Generated token as its own single card (no outer card) with copy button and a centred warning
  line beneath; Regenerate stays hidden until the screen is reopened.
- **Regenerate token** · `agent-regenerate` · New in the app
  Returning to edit an agent with an existing token: Regenerate token asks once before rotating.
- **Delete external agent** · `agent-delete` · New in the app
  Header Delete button opens AskOnce before removing the agent and revoking its inbound token.

## Rules

### Host scope

- Hermes peers belong to one Hermes host at a time; there is no "Connect all hosts" button.
- Already-synced Hermes peers appear as two-column toggle rows: the switch enables or disables the
  peer in place (enabled by default when the two hosts can reach each other), and tapping the row
  opens the full-page edit screen.
- External agents live under Settings › Hosts › <Host>. On a single-profile host this works today;
  sharing one host's external agents across every profile on a multi-profile host needs a small
  plugin fallback in `external_agents.py` and `mcp_bridge.py`.

### Edit screens and action bar

- Adding and editing are consistent: both Hermes peers and External agents use full-page screens,
  never a bottom sheet.
- Edit actions follow Samsung One UI (ADR 0105, ADR 0266): one neutral muted pill on the page
  floor holding Cancel (regular) and Save (medium), with no primary accent fill and clear spacing on
  both sides of the hairline divider.
- Outbound and Inbound switch via `Segmented` at the top, with no extra navigation buttons between
  tabs.
- Kind dropdown matches the 48 px height and filled pill shape of the text inputs.
- The Bearer token heading stays visible in every state (before generation, just generated, and when
  returning to regenerate).
- Delete/Remove sits in the top bar on edit and asks once.

### Mention menu (`@`)

- Same-host bots render their `CoinFace` beside their name.
- Known external agents (Anthropic/Claude, OpenAI/ChatGPT, Gemini, etc.) render their `ProviderMark`
  and unknown agents fall back to the neutral mark.
