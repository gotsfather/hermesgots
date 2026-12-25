/**
 * A project's board, "More sources": one story per moment, the screen started at that moment, filling
 * the canvas and laid out for the width the Viewport toolbar sets. Each story is named and tagged as
 * its moment in `docs/specs/project-board.md`, which holds what the moment shows; the tests hold the
 * two together.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ProjectBoardScreen } from "./project-board-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Project board/5 More sources",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Sources: Story = {
  name: "Where tasks come from",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="sources" />
    </Screen>
  ),
}

export const Linear: Story = {
  name: "Match lanes to Linear",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="linear" />
    </Screen>
  ),
}

export const Mixed: Story = {
  name: "Tasks from everywhere",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="mixed" />
    </Screen>
  ),
}

export const Stranger: Story = {
  name: "From outside your team",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="stranger" />
    </Screen>
  ),
}
