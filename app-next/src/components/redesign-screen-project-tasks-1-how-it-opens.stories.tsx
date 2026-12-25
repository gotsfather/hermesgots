/**
 * A project's tasks, "How it opens": one story per moment, the screen started at that moment, filling the
 * canvas and laid out for the width the Viewport toolbar sets. Each story is named and tagged as its
 * moment in `docs/specs/project-tasks.md`, which holds what the moment shows; the tests hold the two
 * together.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ProjectTasksScreen } from "./project-tasks-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Project tasks/1 How it opens",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const List: Story = {
  name: "By state",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="list" />
    </Screen>
  ),
}

export const Board: Story = {
  name: "As a board",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="board" />
    </Screen>
  ),
}

export const You: Story = {
  name: "What needs you first",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="you" />
    </Screen>
  ),
}
