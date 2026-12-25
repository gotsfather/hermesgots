/**
 * A project's board, "Health": one story per moment, the screen started at that moment, filling
 * the canvas and laid out for the width the Viewport toolbar sets. Each story is named and tagged as
 * its moment in `docs/specs/project-board.md`, which holds what the moment shows; the tests hold the
 * two together.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ProjectBoardScreen } from "./project-board-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Project board/3 Health",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Health: Story = {
  name: "How good it is",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="health" />
    </Screen>
  ),
}

export const HealthEarly: Story = {
  name: "Too early to grade",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="health-early" />
    </Screen>
  ),
}
