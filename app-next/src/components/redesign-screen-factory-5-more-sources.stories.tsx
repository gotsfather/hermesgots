/**
 * Factory, phase 5 of 6, "More sources": one story per moment, the screen started at that moment, filling
 * the canvas and laid out for the width the Viewport toolbar sets. Each story is named and tagged as
 * its moment in `docs/specs/factory.md`, which holds what the moment shows; the tests hold the two
 * together.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { FactoryScreen } from "./factory-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Factory/5 More sources",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const SourcesLine: Story = {
  name: "Work from everywhere",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="sources-line" />
    </Screen>
  ),
}

export const Triage: Story = {
  name: "Inbox",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="triage" />
    </Screen>
  ),
}

export const Stranger: Story = {
  name: "From outside your team",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="stranger" />
    </Screen>
  ),
}

export const Sources: Story = {
  name: "Sources",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="sources" />
    </Screen>
  ),
}

export const SourceConnect: Story = {
  name: "Connect Jira",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="source-connect" />
    </Screen>
  ),
}

export const SourceBroken: Story = {
  name: "A source signed out",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="source-broken" />
    </Screen>
  ),
}
