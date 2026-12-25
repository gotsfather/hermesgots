/**
 * A project's board, "Merging": one story per moment, the screen started at that moment, filling
 * the canvas and laid out for the width the Viewport toolbar sets. Each story is named and tagged as
 * its moment in `docs/specs/project-board.md`, which holds what the moment shows; the tests hold the
 * two together.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ProjectBoardScreen } from "./project-board-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Project board/4 Merging",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Level: Story = {
  name: "How far tasks go alone",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="level" />
    </Screen>
  ),
}

export const Ready: Story = {
  name: "Waits for your yes",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="ready" />
    </Screen>
  ),
}

export const Merge: Story = {
  name: "When it may merge itself",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="merge" />
    </Screen>
  ),
}

export const Practice: Story = {
  name: "Practice first",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="practice" />
    </Screen>
  ),
}

export const Merged: Story = {
  name: "Merged by itself",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="merged" />
    </Screen>
  ),
}
