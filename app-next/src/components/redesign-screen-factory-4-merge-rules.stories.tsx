/**
 * Factory, phase 4 of 6, "Merge rules": one story per moment, the screen started at that moment, filling
 * the canvas and laid out for the width the Viewport toolbar sets. Each story is named and tagged as
 * its moment in `docs/specs/factory.md`, which holds what the moment shows; the tests hold the two
 * together.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { FactoryScreen } from "./factory-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Factory/4 Merge rules",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Rules: Story = {
  name: "Who merges",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="rules" />
    </Screen>
  ),
}

export const Shadow: Story = {
  name: "Practice calls",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="shadow" />
    </Screen>
  ),
}

export const Ready: Story = {
  name: "Ready, with proof",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="ready" />
    </Screen>
  ),
}

export const MergedItself: Story = {
  name: "Merged by itself",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="merged-itself" />
    </Screen>
  ),
}

export const Held: Story = {
  name: "Held by a rule",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="held" />
    </Screen>
  ),
}

export const Reverted: Story = {
  name: "Undone",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="reverted" />
    </Screen>
  ),
}
