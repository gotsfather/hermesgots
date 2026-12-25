/**
 * Factory, phase 2 of 6, "Carry it to green": one story per moment, the screen started at that moment, filling
 * the canvas and laid out for the width the Viewport toolbar sets. Each story is named and tagged as
 * its moment in `docs/specs/factory.md`, which holds what the moment shows; the tests hold the two
 * together.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { FactoryScreen } from "./factory-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Factory/2 Carry it to green",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const CareLine: Story = {
  name: "Looking after pull requests",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="care-line" />
    </Screen>
  ),
}

export const Care: Story = {
  name: "Fixing a failed check",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="care" />
    </Screen>
  ),
}

export const Comments: Story = {
  name: "Answering review comments",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="comments" />
    </Screen>
  ),
}

export const Stuck: Story = {
  name: "Stuck after two tries",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="stuck" />
    </Screen>
  ),
}

export const Events: Story = {
  name: "Live",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="events" />
    </Screen>
  ),
}

export const EventsSetup: Story = {
  name: "How it hears",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="events-setup" />
    </Screen>
  ),
}

export const EventsDown: Story = {
  name: "Webhook stopped",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="events-down" />
    </Screen>
  ),
}
