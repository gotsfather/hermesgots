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

export const Skills = at("Skills", "needs-plugin-work", "skills")
export const Skill = at("A skill", "needs-plugin-work", "skill")
export const Search = at("Searching skills", "needs-plugin-work", "search")
export const Scan = at("Hermes's scan warns", "needs-plugin-work", "scan")
export const Refused = at("Hermes's scan refuses", "needs-plugin-work", "refused")
export const Added = at("Added", "needs-plugin-work", "added")
export const Mcp = at("MCP servers", "needs-plugin-work", "mcp")
export const Server = at("An MCP server", "needs-plugin-work", "server")
export const Needs = at("What it asks for", "needs-plugin-work", "needs")
export const Custom = at("Your own server", "needs-plugin-work", "custom")
export const Nomatch = at("No server matches", "needs-plugin-work", "nomatch")
export const Plugins = at("Plugins", "needs-plugin-work", "plugins")
export const Plugin = at("A plugin", "needs-plugin-work", "plugin")
export const Shelves = at("Shelves", "needs-plugin-work", "shelves")
export const Loading = at("Reading the marketplace", "needs-plugin-work", "loading")
export const Nohost = at("Host can't add yet", "new-in-the-app", "nohost")
