/**
 * Factory, phase 6 of 6, "Improve itself": one story per moment, the screen started at that moment, filling
 * the canvas and laid out for the width the Viewport toolbar sets. Each story is named and tagged as
 * its moment in `docs/specs/factory.md`, which holds what the moment shows; the tests hold the two
 * together.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { FactoryScreen } from "./factory-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Factory/6 Improve itself",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Improve: Story = {
  name: "Ideas",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="improve" />
    </Screen>
  ),
}

export const Proposal: Story = {
  name: "One idea",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="proposal" />
    </Screen>
  ),
}

export const ImproveTried: Story = {
  name: "What it tried",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="improve-tried" />
    </Screen>
  ),
}

export const ImproveEmpty: Story = {
  name: "Nothing to change",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="improve-empty" />
    </Screen>
  ),
}
