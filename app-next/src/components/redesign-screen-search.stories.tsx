/**
 * Search, one story per moment, the live screen started at that moment: type in it, narrow it, walk
 * it with the arrow keys and open what it finds. Each story is named and tagged as its moment in
 * `docs/specs/search.md`, which holds what the moment shows; the tests hold the two together.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { SCREEN_PARAMETERS, Screen } from "./screen-story"
import { SearchScreen } from "./search-screen"

const meta = {
  title: "Redesign/Screens/Search",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Closed: Story = {
  name: "Before it opens",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <SearchScreen start="closed" />
    </Screen>
  ),
}

export const Before: Story = {
  name: "Before typing",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <SearchScreen start="before" />
    </Screen>
  ),
}

export const Found: Story = {
  name: "Names, then inside",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <SearchScreen start="found" />
    </Screen>
  ),
}

export const Go: Story = {
  name: "Going somewhere",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <SearchScreen start="go" />
    </Screen>
  ),
}

export const Keys: Story = {
  name: "With the keyboard",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <SearchScreen start="keys" />
    </Screen>
  ),
}

export const Opened: Story = {
  name: "Opened from search",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <SearchScreen start="opened" />
    </Screen>
  ),
}

export const Bot: Story = {
  name: "One bot’s",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <SearchScreen start="bot" />
    </Screen>
  ),
}

export const Kind: Story = {
  name: "One kind",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <SearchScreen start="kind" />
    </Screen>
  ),
}

export const OneBot: Story = {
  name: "A single bot",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <SearchScreen start="one-bot" />
    </Screen>
  ),
}

export const ManyBots: Story = {
  name: "Twenty bots",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <SearchScreen start="many-bots" />
    </Screen>
  ),
}

export const Names: Story = {
  name: "Hosts still looking",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <SearchScreen start="names" />
    </Screen>
  ),
}

export const Partial: Story = {
  name: "One host answered",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <SearchScreen start="partial" />
    </Screen>
  ),
}

export const None: Story = {
  name: "Nothing found",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <SearchScreen start="none" />
    </Screen>
  ),
}

export const NoneNarrowed: Story = {
  name: "Nothing in what’s picked",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <SearchScreen start="none-narrowed" />
    </Screen>
  ),
}

export const HostAway: Story = {
  name: "A host is offline",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <SearchScreen start="host-away" />
    </Screen>
  ),
}

export const AllAway: Story = {
  name: "You’re offline",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <SearchScreen start="all-away" />
    </Screen>
  ),
}

export const OldPlugin: Story = {
  name: "A host on an older plugin",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <SearchScreen start="old-plugin" />
    </Screen>
  ),
}

export const ByDay: Story = {
  name: "Take B, by day",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <SearchScreen start="by-day" />
    </Screen>
  ),
}

export const AtAGlance: Story = {
  name: "Take C, at a glance",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <SearchScreen start="at-a-glance" />
    </Screen>
  ),
}
