/**
 * A project's board, "Lane checks": one story per moment, the screen started at that moment, filling
 * the canvas and laid out for the width the Viewport toolbar sets. Each story is named and tagged as
 * its moment in `docs/specs/project-board.md`, which holds what the moment shows; the tests hold the
 * two together.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ProjectBoardScreen } from "./project-board-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Project board/2 Lane checks",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Checks: Story = {
  name: "A board that moves its own cards",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="checks" />
    </Screen>
  ),
}

export const Lane: Story = {
  name: "What a lane checks",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="lane" />
    </Screen>
  ),
}

export const AddCheck: Story = {
  name: "Add a check",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="add-check" />
    </Screen>
  ),
}

export const Working: Story = {
  name: "What’s left before review",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="working" />
    </Screen>
  ),
}

export const Fixing: Story = {
  name: "Fixing a failed check",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="fixing" />
    </Screen>
  ),
}

export const Stuck: Story = {
  name: "Stuck after two tries",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="stuck" />
    </Screen>
  ),
}

export const Gate: Story = {
  name: "Moved by hand too early",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="gate" />
    </Screen>
  ),
}

export const Live: Story = {
  name: "Live from GitHub",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="live" />
    </Screen>
  ),
}

export const LiveDown: Story = {
  name: "GitHub can’t reach it",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="live-down" />
    </Screen>
  ),
}

export const Sprint: Story = {
  name: "As a sprint",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="sprint" />
    </Screen>
  ),
}
