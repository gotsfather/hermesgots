/**
 * A project's board, "Where the chat sits": one story per moment, the screen started at that moment, filling
 * the canvas and laid out for the width the Viewport toolbar sets. Each story is named and tagged as
 * its moment in `docs/specs/project-board.md`, which holds what the moment shows; the tests hold the
 * two together.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ProjectBoardScreen } from "./project-board-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Project board/0 Where the chat sits",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Foot: Story = {
  name: "Chat at the foot",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="foot" />
    </Screen>
  ),
}

export const Beside: Story = {
  name: "Chat beside the board",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="beside" />
    </Screen>
  ),
}

export const First: Story = {
  name: "Chat first",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="first" />
    </Screen>
  ),
}

export const Split: Story = {
  name: "List and task side by side",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="split" />
    </Screen>
  ),
}
