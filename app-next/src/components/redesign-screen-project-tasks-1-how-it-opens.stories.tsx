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

export const Tasks: Story = {
  name: "Its tasks",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="tasks" />
    </Screen>
  ),
}

export const Backlog: Story = {
  name: "Backlog, opened",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="backlog" />
    </Screen>
  ),
}

export const All: Story = {
  name: "All your projects",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="all" />
    </Screen>
  ),
}

export const Sprint: Story = {
  name: "In a sprint",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="sprint" />
    </Screen>
  ),
}
