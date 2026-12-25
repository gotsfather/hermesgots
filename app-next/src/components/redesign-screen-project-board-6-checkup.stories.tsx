/**
 * A project's board, "Checkup": one story per moment, the screen started at that moment, filling
 * the canvas and laid out for the width the Viewport toolbar sets. Each story is named and tagged as
 * its moment in `docs/specs/project-board.md`, which holds what the moment shows; the tests hold the
 * two together.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ProjectBoardScreen } from "./project-board-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Project board/6 Checkup",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Checkup: Story = {
  name: "A checkup running",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="checkup" />
    </Screen>
  ),
}

export const Report: Story = {
  name: "The checkup’s report",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="report" />
    </Screen>
  ),
}

export const Fix: Story = {
  name: "One fix",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="fix" />
    </Screen>
  ),
}
