/** Source-agnostic Marketplace proposal; all flows are simulated, never connected to a host. */
import type { Meta, StoryObj } from "@storybook/react-vite"
import { MarketplaceScreen } from "./marketplace-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = { title: "Redesign/Screens/Marketplace", parameters: SCREEN_PARAMETERS } satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const Discover: Story = {
  name: "Spotlight discover",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <MarketplaceScreen start="discover" />
    </Screen>
  ),
}
export const Skills: Story = {
  name: "Skills",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <MarketplaceScreen start="skills" />
    </Screen>
  ),
}
export const Mcp: Story = {
  name: "MCP servers",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <MarketplaceScreen start="mcp" />
    </Screen>
  ),
}
export const Plugins: Story = {
  name: "Hermes plugins",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <MarketplaceScreen start="plugins" />
    </Screen>
  ),
}
export const Installed: Story = {
  name: "Spotlight installed",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <MarketplaceScreen start="installed" />
    </Screen>
  ),
}
export const SkillDetail: Story = {
  name: "Skill details",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <MarketplaceScreen start="skill-detail" />
    </Screen>
  ),
}
export const McpSetup: Story = {
  name: "Connect a server",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <MarketplaceScreen start="mcp-setup" />
    </Screen>
  ),
}
export const PluginDetail: Story = {
  name: "Install a Hermes plugin",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <MarketplaceScreen start="plugin-detail" />
    </Screen>
  ),
}
export const Custom: Story = {
  name: "Custom MCP server",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <MarketplaceScreen start="custom" />
    </Screen>
  ),
}
export const Search: Story = {
  name: "Search extensions",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <MarketplaceScreen start="search" />
    </Screen>
  ),
}
export const Empty: Story = {
  name: "Nothing installed yet",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <MarketplaceScreen start="empty" />
    </Screen>
  ),
}
export const Create: Story = {
  name: "Create a skill",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <MarketplaceScreen start="create" />
    </Screen>
  ),
}

export const LineupDiscover: Story = {
  name: "Lineup discover",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <MarketplaceScreen start="lineup-discover" />
    </Screen>
  ),
}

export const LineupInstalled: Story = {
  name: "Lineup installed",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <MarketplaceScreen start="lineup-installed" />
    </Screen>
  ),
}

export const LineupInstall: Story = {
  name: "Choose bots to install",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <MarketplaceScreen start="lineup-install" />
    </Screen>
  ),
}

export const LineupPluginInstall: Story = {
  name: "Choose hosts to install",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <MarketplaceScreen start="lineup-plugin-install" />
    </Screen>
  ),
}

export const LineupMcpSetup: Story = {
  name: "Lineup connect servers",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <MarketplaceScreen start="lineup-mcp-setup" />
    </Screen>
  ),
}
