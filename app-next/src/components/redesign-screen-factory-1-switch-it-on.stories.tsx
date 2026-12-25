/**
 * Factory, phase 1 of 6, "Switch it on": one story per moment, the screen started at that moment, filling
 * the canvas and laid out for the width the Viewport toolbar sets. Each story is named and tagged as
 * its moment in `docs/specs/factory.md`, which holds what the moment shows; the tests hold the two
 * together.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { FactoryScreen } from "./factory-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Factory/1 Switch it on",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Off: Story = {
  name: "Switched off",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <FactoryScreen start="off" />
    </Screen>
  ),
}

export const Setup: Story = {
  name: "Pick projects and limits",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <FactoryScreen start="setup" />
    </Screen>
  ),
}

export const Line: Story = {
  name: "The line",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <FactoryScreen start="line" />
    </Screen>
  ),
}

export const Item: Story = {
  name: "One item",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="item" />
    </Screen>
  ),
}

export const Stalled: Story = {
  name: "It has a question",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <FactoryScreen start="stalled" />
    </Screen>
  ),
}

export const Quiet: Story = {
  name: "Nothing waiting",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <FactoryScreen start="quiet" />
    </Screen>
  ),
}

export const Blocked: Story = {
  name: "GitHub refused",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <FactoryScreen start="blocked" />
    </Screen>
  ),
}

export const Paused: Story = {
  name: "Paused",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="paused" />
    </Screen>
  ),
}

export const Limit: Story = {
  name: "Usage limit reached",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <FactoryScreen start="limit" />
    </Screen>
  ),
}

export const Loading: Story = {
  name: "While it reads",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <FactoryScreen start="loading" />
    </Screen>
  ),
}

export const Project: Story = {
  name: "In a project",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <FactoryScreen start="project" />
    </Screen>
  ),
}
