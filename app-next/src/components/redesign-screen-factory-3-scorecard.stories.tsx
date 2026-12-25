/**
 * Factory, phase 3 of 6, "Scorecard": one story per moment, the screen started at that moment, filling
 * the canvas and laid out for the width the Viewport toolbar sets. Each story is named and tagged as
 * its moment in `docs/specs/factory.md`, which holds what the moment shows; the tests hold the two
 * together.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { FactoryScreen } from "./factory-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Factory/3 Scorecard",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Score: Story = {
  name: "How well it works",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="score" />
    </Screen>
  ),
}

export const ScoreEarly: Story = {
  name: "Too early to say",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="score-early" />
    </Screen>
  ),
}

export const ScoreLacks: Story = {
  name: "Where it gets stuck",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="score-lacks" />
    </Screen>
  ),
}

export const ScoreBudget: Story = {
  name: "Budget used",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <FactoryScreen start="score-budget" />
    </Screen>
  ),
}
