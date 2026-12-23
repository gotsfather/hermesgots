/**
 * The Marketplace, one story per moment, in the order a reader meets them. Each story is named and
 * tagged as its moment in `docs/specs/marketplace.md`, which holds what the moment shows; the tests
 * hold the two together.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { MarketScreen, type MarketStart } from "./market-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Marketplace",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

const at = (name: string, tag: string, start: MarketStart): Story => ({
  name,
  tags: [tag],
  render: () => (
    <Screen>
      <MarketScreen start={start} />
    </Screen>
  ),
})

export const Discover = at("Discover", "needs-plugin-work", "discover")
export const Skills = at("Skills", "needs-plugin-work", "skills")
export const Mcp = at("MCP servers", "needs-plugin-work", "mcp")
export const Plugins = at("Plugins", "needs-plugin-work", "plugins")
export const Shelf = at("A shelf", "needs-plugin-work", "shelf")
export const Search = at("Searching", "needs-plugin-work", "search")
export const Nomatch = at("Nothing matches", "needs-plugin-work", "nomatch")
export const Loading = at("Reading the marketplace", "needs-plugin-work", "loading")
export const Nohost = at("Host can't add yet", "new-in-the-app", "nohost")
export const Skill = at("A skill", "needs-plugin-work", "skill")
export const Server = at("An MCP server", "needs-plugin-work", "server")
export const Plugin = at("A plugin", "needs-plugin-work", "plugin")
export const Adding = at("Adding", "needs-plugin-work", "adding")
export const Added = at("Added", "needs-plugin-work", "added")
export const Key = at("What it asks for", "needs-plugin-work", "key")
export const Signin = at("Signing in", "needs-plugin-work", "signin")
export const Scan = at("Hermes's scan warns", "needs-plugin-work", "scan")
export const Refused = at("Hermes's scan refuses", "needs-plugin-work", "refused")
export const Custom = at("Your own server", "needs-plugin-work", "custom")
export const Command = at("Your own command", "needs-plugin-work", "command")
export const Yours = at("What's added", "needs-plugin-work", "yours")
export const Empty = at("Nothing added", "needs-plugin-work", "empty")
